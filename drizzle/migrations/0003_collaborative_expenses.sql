CREATE OR REPLACE FUNCTION public.can_listen_trip_expenses(_topic text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM public.trips WHERE 'trip-expenses:' || id::text = _topic)
$$;
REVOKE ALL ON FUNCTION public.can_listen_trip_expenses(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_listen_trip_expenses(text) TO anon, authenticated;
CREATE POLICY "Trip link holders receive expense doorbells" ON realtime.messages FOR SELECT TO anon, authenticated USING (extension = 'broadcast' AND public.can_listen_trip_expenses(realtime.topic()));

CREATE OR REPLACE FUNCTION public.ring_expense_trip(_trip_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF _trip_id IS DISTINCT FROM public.current_trip_id() THEN RAISE EXCEPTION 'Trip access denied'; END IF;
 IF EXISTS (SELECT 1 FROM public.trips WHERE id = _trip_id) THEN
  PERFORM realtime.send('{}'::jsonb, 'expenses_changed', 'trip-expenses:' || _trip_id::text, true);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.ring_expense_trip(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ring_expense_trip(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.expense_doorbell()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE tid uuid;
BEGIN
 IF current_setting('app.expense_batch', true) = 'on' THEN RETURN NULL; END IF;
 IF TG_TABLE_NAME = 'expense_splits' THEN
  IF TG_OP = 'UPDATE' THEN
   FOR tid IN SELECT e.trip_id FROM public.expenses e JOIN (SELECT expense_id FROM new_rows UNION SELECT expense_id FROM old_rows) r ON r.expense_id = e.id LOOP
    PERFORM realtime.send('{}'::jsonb, 'expenses_changed', 'trip-expenses:' || tid::text, true);
   END LOOP;
  ELSIF TG_OP = 'DELETE' THEN
   FOR tid IN SELECT DISTINCT e.trip_id FROM public.expenses e JOIN old_rows r ON r.expense_id = e.id LOOP
    PERFORM realtime.send('{}'::jsonb, 'expenses_changed', 'trip-expenses:' || tid::text, true);
   END LOOP;
  ELSE
   FOR tid IN SELECT DISTINCT e.trip_id FROM public.expenses e JOIN new_rows r ON r.expense_id = e.id LOOP
    PERFORM realtime.send('{}'::jsonb, 'expenses_changed', 'trip-expenses:' || tid::text, true);
   END LOOP;
  END IF;
 ELSE
  IF TG_OP = 'UPDATE' THEN
   FOR tid IN SELECT trip_id FROM new_rows UNION SELECT trip_id FROM old_rows LOOP
    PERFORM realtime.send('{}'::jsonb, 'expenses_changed', 'trip-expenses:' || tid::text, true);
   END LOOP;
  ELSIF TG_OP = 'DELETE' THEN
   FOR tid IN SELECT DISTINCT trip_id FROM old_rows LOOP
    PERFORM realtime.send('{}'::jsonb, 'expenses_changed', 'trip-expenses:' || tid::text, true);
   END LOOP;
  ELSE
   FOR tid IN SELECT DISTINCT trip_id FROM new_rows LOOP
    PERFORM realtime.send('{}'::jsonb, 'expenses_changed', 'trip-expenses:' || tid::text, true);
   END LOOP;
  END IF;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.expense_doorbell() FROM PUBLIC;
CREATE TRIGGER expenses_insert AFTER INSERT ON public.expenses REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER expenses_update AFTER UPDATE ON public.expenses REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER expenses_delete AFTER DELETE ON public.expenses REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER splits_insert AFTER INSERT ON public.expense_splits REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER splits_update AFTER UPDATE ON public.expense_splits REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER splits_delete AFTER DELETE ON public.expense_splits REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER members_expenses_insert AFTER INSERT ON public.trip_members REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER members_expenses_update AFTER UPDATE ON public.trip_members REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();
CREATE TRIGGER members_expenses_delete AFTER DELETE ON public.trip_members REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.expense_doorbell();

CREATE OR REPLACE FUNCTION public.save_trip_expense(_trip_id uuid, _expense jsonb, _splits jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE eid uuid; amount bigint; total numeric; count_shares integer; unique_members integer;
BEGIN
 PERFORM 1 FROM public.trips WHERE id = _trip_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Trip not found or access denied'; END IF;
 IF trim(coalesce(_expense->>'title','')) = '' THEN RAISE EXCEPTION 'Expense title is required'; END IF;
 amount := (_expense->>'amount_paise')::bigint;
 IF amount IS NULL OR amount <= 0 OR amount > 9007199254740991 THEN RAISE EXCEPTION 'Enter a positive amount in integer subunits'; END IF;
 IF _expense->>'category' NOT IN ('stay','food','transport','activities','shopping','other') OR _expense->>'split_type' NOT IN ('equal','exact') THEN RAISE EXCEPTION 'Invalid category or split type'; END IF;
 IF jsonb_typeof(_splits) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Participant shares are required'; END IF;
 SELECT sum((s->>'share_paise')::numeric), count(*), count(DISTINCT s->>'member_id') INTO total, count_shares, unique_members FROM jsonb_array_elements(_splits) s;
 IF count_shares = 0 OR unique_members <> count_shares OR total IS DISTINCT FROM amount::numeric THEN RAISE EXCEPTION 'Shares must equal the exact expense total with unique participants'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(_splits) s WHERE (s->>'share_paise') IS NULL OR (s->>'share_paise')::numeric < 0 OR (s->>'share_paise')::numeric <> trunc((s->>'share_paise')::numeric) OR NOT EXISTS (SELECT 1 FROM public.trip_members m WHERE m.id = (s->>'member_id')::uuid AND m.trip_id = _trip_id)) THEN RAISE EXCEPTION 'Invalid participant share'; END IF;
 PERFORM set_config('app.expense_batch', 'on', true);
 INSERT INTO public.expenses (trip_id,title,amount_paise,category,expense_date,paid_by_member_id,split_type,is_upfront_fixed)
 VALUES (_trip_id,trim(_expense->>'title'),amount,_expense->>'category',(_expense->>'expense_date')::timestamptz,(_expense->>'paid_by_member_id')::uuid,_expense->>'split_type',coalesce((_expense->>'is_upfront_fixed')::boolean,false)) RETURNING id INTO eid;
 INSERT INTO public.expense_splits (expense_id,member_id,share_paise) SELECT eid,(s->>'member_id')::uuid,(s->>'share_paise')::bigint FROM jsonb_array_elements(_splits) s;
 PERFORM set_config('app.expense_batch', 'off', true);
 PERFORM public.ring_expense_trip(_trip_id);
 RETURN eid;
END $$;
REVOKE ALL ON FUNCTION public.save_trip_expense(uuid,jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_trip_expense(uuid,jsonb,jsonb) TO anon, authenticated;