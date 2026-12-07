CREATE TABLE public.trips (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL, origin text NOT NULL, destination text NOT NULL,
 start_date date NOT NULL, end_date date NOT NULL,
 base_currency text NOT NULL DEFAULT 'INR',
 join_code text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.trip_members (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
 name text NOT NULL, role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin','member')),
 joined_at timestamptz NOT NULL DEFAULT now(), left_at timestamptz,
 is_active boolean NOT NULL DEFAULT true);
CREATE INDEX ON public.trip_members(trip_id);
CREATE TABLE public.stops (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
 order_index int NOT NULL, city_name text NOT NULL,
 arrival_datetime timestamptz, departure_datetime timestamptz,
 stay_duration text, notes text,
 travel_mode_to_next text CHECK (travel_mode_to_next IN ('car','bus','train','flight','bike','walk')));
CREATE INDEX ON public.stops(trip_id);
CREATE TABLE public.expenses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 trip_id uuid NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
 title text NOT NULL, amount_paise bigint NOT NULL CHECK (amount_paise > 0),
 category text NOT NULL DEFAULT 'other' CHECK (category IN ('stay','food','transport','activities','shopping','other')),
 expense_date timestamptz NOT NULL DEFAULT now(),
 paid_by_member_id uuid NOT NULL REFERENCES public.trip_members(id) ON DELETE CASCADE,
 split_type text NOT NULL DEFAULT 'equal' CHECK (split_type IN ('equal','exact')),
 is_upfront_fixed boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON public.expenses(trip_id);
CREATE INDEX ON public.expenses(paid_by_member_id);
CREATE TABLE public.expense_splits (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 expense_id uuid NOT NULL REFERENCES public.expenses(id) ON DELETE CASCADE,
 member_id uuid NOT NULL REFERENCES public.trip_members(id) ON DELETE CASCADE,
 share_paise bigint NOT NULL);
CREATE INDEX ON public.expense_splits(expense_id);
CREATE INDEX ON public.expense_splits(member_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trips, public.trip_members, public.stops, public.expenses, public.expense_splits TO anon, authenticated;
GRANT ALL ON public.trips, public.trip_members, public.stops, public.expenses, public.expense_splits TO service_role;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_splits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "link access" ON public.trips FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "link access" ON public.trip_members FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "link access" ON public.stops FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "link access" ON public.expenses FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
CREATE POLICY "link access" ON public.expense_splits FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
ALTER TABLE public.trips REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trips, public.trip_members, public.stops, public.expenses, public.expense_splits;