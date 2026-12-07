CREATE OR REPLACE FUNCTION public.can_listen_trip_route(_topic text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM public.trips WHERE 'trip-route:' || id::text = _topic)
$$;
REVOKE ALL ON FUNCTION public.can_listen_trip_route(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_listen_trip_route(text) TO anon, authenticated;
CREATE POLICY "Trip link holders receive route doorbells" ON realtime.messages FOR SELECT TO anon, authenticated USING (extension = 'broadcast' AND public.can_listen_trip_route(realtime.topic()));

CREATE OR REPLACE FUNCTION public.route_stop_doorbell()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE tid uuid;
BEGIN
 IF current_setting('app.route_batch', true) = 'on' THEN RETURN NULL; END IF;
 IF TG_OP = 'UPDATE' THEN
  FOR tid IN SELECT trip_id FROM new_rows UNION SELECT trip_id FROM old_rows LOOP
   PERFORM realtime.send('{}'::jsonb, 'route_changed', 'trip-route:' || tid::text, true);
  END LOOP;
 ELSIF TG_OP = 'DELETE' THEN
  FOR tid IN SELECT DISTINCT trip_id FROM old_rows LOOP
   PERFORM realtime.send('{}'::jsonb, 'route_changed', 'trip-route:' || tid::text, true);
  END LOOP;
 ELSE
  FOR tid IN SELECT DISTINCT trip_id FROM new_rows LOOP
   PERFORM realtime.send('{}'::jsonb, 'route_changed', 'trip-route:' || tid::text, true);
  END LOOP;
 END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.route_stop_doorbell() FROM PUBLIC;
CREATE TRIGGER route_stops_insert AFTER INSERT ON public.stops REFERENCING NEW TABLE AS new_rows FOR EACH STATEMENT EXECUTE FUNCTION public.route_stop_doorbell();
CREATE TRIGGER route_stops_update AFTER UPDATE ON public.stops REFERENCING NEW TABLE AS new_rows OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.route_stop_doorbell();
CREATE TRIGGER route_stops_delete AFTER DELETE ON public.stops REFERENCING OLD TABLE AS old_rows FOR EACH STATEMENT EXECUTE FUNCTION public.route_stop_doorbell();

CREATE OR REPLACE FUNCTION public.save_route_stop(_trip_id uuid, _stop jsonb, _before_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE sid uuid; position integer; mode text; arrival timestamptz; departure timestamptz;
BEGIN
 PERFORM 1 FROM public.trips WHERE id = _trip_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Trip not found or access denied'; END IF;
 IF trim(coalesce(_stop->>'city_name', '')) = '' THEN RAISE EXCEPTION 'Stop name is required'; END IF;
 mode := nullif(_stop->>'travel_mode_to_next', '');
 IF mode IS NOT NULL AND mode NOT IN ('car','bus','train','flight','bike','walk') THEN RAISE EXCEPTION 'Invalid travel mode'; END IF;
 arrival := nullif(_stop->>'arrival_datetime','')::timestamptz;
 departure := nullif(_stop->>'departure_datetime','')::timestamptz;
 IF arrival > departure THEN RAISE EXCEPTION 'Departure must be on or after arrival'; END IF;
 PERFORM set_config('app.route_batch', 'on', true);
 sid := nullif(_stop->>'id','')::uuid;
 IF sid IS NOT NULL THEN
  UPDATE public.stops SET city_name = trim(_stop->>'city_name'), arrival_datetime = arrival, departure_datetime = departure, stay_duration = nullif(trim(_stop->>'stay_duration'),''), notes = nullif(trim(_stop->>'notes'),'')
  WHERE id = sid AND trip_id = _trip_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This stop was removed by another member'; END IF;
 ELSE
  IF _before_id IS NOT NULL THEN
   SELECT order_index INTO position FROM public.stops WHERE id = _before_id AND trip_id = _trip_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'The next stop was removed; choose an insertion point again'; END IF;
  ELSE
   SELECT coalesce(max(order_index) + 1, 0) INTO position FROM public.stops WHERE trip_id = _trip_id;
  END IF;
  UPDATE public.stops SET order_index = order_index + 1 WHERE trip_id = _trip_id AND order_index >= position;
  INSERT INTO public.stops (trip_id, order_index, city_name, arrival_datetime, departure_datetime, stay_duration, notes, travel_mode_to_next)
  VALUES (_trip_id, position, trim(_stop->>'city_name'), arrival, departure, nullif(trim(_stop->>'stay_duration'),''), nullif(trim(_stop->>'notes'),''), mode) RETURNING id INTO sid;
 END IF;
 PERFORM set_config('app.route_batch', 'off', true);
 -- Invoker cannot write realtime.messages directly; a guarded helper sends only this trip's doorbell.
 PERFORM public.ring_route_trip(_trip_id);
 RETURN sid;
END $$;

CREATE OR REPLACE FUNCTION public.ring_route_trip(_trip_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF _trip_id IS DISTINCT FROM public.current_trip_id() THEN RAISE EXCEPTION 'Trip access denied'; END IF;
 IF EXISTS (SELECT 1 FROM public.trips WHERE id = _trip_id) THEN
  PERFORM realtime.send('{}'::jsonb, 'route_changed', 'trip-route:' || _trip_id::text, true);
 END IF;
END $$;
REVOKE ALL ON FUNCTION public.ring_route_trip(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ring_route_trip(uuid) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.save_route_stop(uuid,jsonb,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_route_stop(uuid,jsonb,uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.delete_route_stop(_trip_id uuid, _stop_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE position integer;
BEGIN
 PERFORM 1 FROM public.trips WHERE id = _trip_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Trip not found or access denied'; END IF;
 SELECT order_index INTO position FROM public.stops WHERE id = _stop_id AND trip_id = _trip_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'This stop was already removed'; END IF;
 PERFORM set_config('app.route_batch', 'on', true);
 DELETE FROM public.stops WHERE id = _stop_id AND trip_id = _trip_id;
 UPDATE public.stops SET order_index = order_index - 1 WHERE trip_id = _trip_id AND order_index > position;
 PERFORM set_config('app.route_batch', 'off', true);
 PERFORM public.ring_route_trip(_trip_id);
END $$;
REVOKE ALL ON FUNCTION public.delete_route_stop(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_route_stop(uuid,uuid) TO anon, authenticated;