CREATE OR REPLACE FUNCTION public.current_trip_id() RETURNS uuid
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE WHEN h ~* '^[0-9a-f-]{36}$' THEN h::uuid END
  FROM (SELECT current_setting('request.headers', true)::json->>'x-trip-id' AS h) s
$$;
GRANT EXECUTE ON FUNCTION public.current_trip_id() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.find_trip_by_code(_code text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.trips WHERE join_code = upper(trim(_code)) LIMIT 1
$$;
REVOKE EXECUTE ON FUNCTION public.find_trip_by_code(text) FROM public;
GRANT EXECUTE ON FUNCTION public.find_trip_by_code(text) TO anon, authenticated;

DROP POLICY "link access" ON public.trips;
DROP POLICY "link access" ON public.trip_members;
DROP POLICY "link access" ON public.stops;
DROP POLICY "link access" ON public.expenses;
DROP POLICY "link access" ON public.expense_splits;

CREATE POLICY "trip link holder" ON public.trips FOR ALL TO anon, authenticated
  USING (id = public.current_trip_id()) WITH CHECK (id = public.current_trip_id());
CREATE POLICY "trip link holder" ON public.trip_members FOR ALL TO anon, authenticated
  USING (trip_id = public.current_trip_id()) WITH CHECK (trip_id = public.current_trip_id());
CREATE POLICY "trip link holder" ON public.stops FOR ALL TO anon, authenticated
  USING (trip_id = public.current_trip_id()) WITH CHECK (trip_id = public.current_trip_id());
CREATE POLICY "trip link holder" ON public.expenses FOR ALL TO anon, authenticated
  USING (trip_id = public.current_trip_id())
  WITH CHECK (trip_id = public.current_trip_id() AND EXISTS (SELECT 1 FROM public.trip_members m WHERE m.id = paid_by_member_id AND m.trip_id = public.current_trip_id()));
CREATE POLICY "trip link holder" ON public.expense_splits FOR ALL TO anon, authenticated
  USING (EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_id AND e.trip_id = public.current_trip_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.expenses e WHERE e.id = expense_id AND e.trip_id = public.current_trip_id())
    AND EXISTS (SELECT 1 FROM public.trip_members m WHERE m.id = member_id AND m.trip_id = public.current_trip_id()));