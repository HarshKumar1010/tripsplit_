import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { equalSplit, genJoinCode, type Expense, type Member, type Split } from "./money";
import type { TravelMode } from "./route-stops";

export type Trip = { id: string; name: string; origin: string; destination: string; start_date: string; end_date: string; base_currency: string; join_code: string; status: string };
export type Stop = { id: string; trip_id: string; order_index: number; city_name: string; arrival_datetime: string | null; departure_datetime: string | null; stay_duration: string | null; notes: string | null; travel_mode_to_next: string | null };
export type TripData = { trip: Trip; members: Member[]; stops: Stop[]; expenses: Expense[] };

const DEFAULT_SUPABASE_URL = "https://c--9935fb5f-4173-4c8a-9b54-5ad51fdb023f-prod.lovable.cloud";
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_A-lBewznU7UAr2tiqykShw_0rqbYJlT";

const clients = new Map<string, SupabaseClient<Database>>();
const tripStatusCache = new Map<string, string>();

/** Client scoped to one trip: the database only returns rows for the trip id sent in x-trip-id. */
function db(tripId: string) {
  let c = clients.get(tripId);
  if (!c) {
    const supabaseUrl = (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) || DEFAULT_SUPABASE_URL;
    const supabaseKey = (import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined) || DEFAULT_SUPABASE_PUBLISHABLE_KEY;
    c = createClient<Database>(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, storageKey: `tripsplit-${tripId}` },
      global: { headers: { "x-trip-id": tripId } },
    });
    clients.set(tripId, c);
  }
  return c;
}

const sessionKey = (tripId: string) => `tripsplit:me:${tripId}`;
export const getMe = (tripId: string) => (typeof window === "undefined" ? null : localStorage.getItem(sessionKey(tripId)));
export const setMe = (tripId: string, memberId: string) => localStorage.setItem(sessionKey(tripId), memberId);

function must<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  if (r.data == null) throw new Error("Not found");
  return r.data as NonNullable<T>;
}

export async function loadTrip(tripId: string): Promise<TripData> {
  const [t, m, s, e] = await Promise.all([
    db(tripId).from("trips").select("*").eq("id", tripId).single(),
    db(tripId).from("trip_members").select("*").eq("trip_id", tripId).order("joined_at"),
    db(tripId).from("stops").select("*").eq("trip_id", tripId).order("order_index"),
    db(tripId).from("expenses").select("*, expense_splits(member_id, share_paise)").eq("trip_id", tripId).order("expense_date", { ascending: false }),
  ]);
  const expenses = must(e).map((x) => {
    const { expense_splits, ...rest } = x;
    return { ...rest, amount_paise: Number(rest.amount_paise), splits: expense_splits.map((sp) => ({ member_id: sp.member_id, share_paise: Number(sp.share_paise) })) };
  });
  const trip = must(t);
  tripStatusCache.set(trip.id, trip.status);
  return { trip, members: must(m), stops: must(s), expenses };
}

export async function createTrip(input: { name: string; origin: string; destination: string; start_date: string; end_date: string; base_currency: string; your_name: string }) {
  const newId = crypto.randomUUID();
  const c = db(newId);
  const trip = must(await c.from("trips").insert({ id: newId, name: input.name, origin: input.origin, destination: input.destination, start_date: input.start_date, end_date: input.end_date, base_currency: input.base_currency, join_code: genJoinCode() }).select().single());
  tripStatusCache.set(trip.id, trip.status);
  const me = must(await c.from("trip_members").insert({ trip_id: trip.id, name: input.your_name, role: "admin", joined_at: new Date(input.start_date).toISOString() }).select().single());
  check(await c.from("stops").insert([
    { trip_id: trip.id, order_index: 0, city_name: input.origin, departure_datetime: new Date(input.start_date).toISOString() },
    { trip_id: trip.id, order_index: 1, city_name: input.destination, arrival_datetime: new Date(input.end_date).toISOString() },
  ]));
  setMe(trip.id, me.id);
  return trip.id;
}

export async function findTripByCode(code: string) {
  const r = await supabase.rpc("find_trip_by_code", { _code: code });
  if (r.error) throw new Error(r.error.message);
  return r.data ?? null;
}

export async function joinTrip(code: string, name: string, joinDate: string) {
  const tripId = await findTripByCode(code);
  if (!tripId) throw new Error("No trip found with that code");
  const me = must(await db(tripId).from("trip_members").insert({ trip_id: tripId, name, role: "member", joined_at: new Date(joinDate).toISOString() }).select().single());
  setMe(tripId, me.id);
  return tripId;
}

export async function addMember(tripId: string, name: string, joinedAt: string) {
  const r = await db(tripId).from("trip_members").insert({ trip_id: tripId, name, role: "member", joined_at: new Date(joinedAt).toISOString() });
  if (r.error) throw new Error(r.error.message);
}
export async function markLeft(tripId: string, memberId: string, leftAt: string | null) {
  check(await db(tripId).from("trip_members").update({ left_at: leftAt ? new Date(leftAt).toISOString() : null, is_active: !leftAt }).eq("id", memberId));
}
export async function setTripStatus(tripId: string, status: "active" | "closed") {
  check(await db(tripId).from("trips").update({ status }).eq("id", tripId));
  tripStatusCache.set(tripId, status);
}

export async function saveStop(stop: Omit<Stop, "id" | "order_index"> & { id?: string }, beforeId: string | null = null) {
  check(await db(stop.trip_id).rpc("save_route_stop", { _trip_id: stop.trip_id, _stop: stop, ... (beforeId ? { _before_id: beforeId } : {}) }));
}
export async function deleteStop(tripId: string, id: string) {
  check(await db(tripId).rpc("delete_route_stop", { _trip_id: tripId, _stop_id: id }));
}
export async function setTravelMode(tripId: string, id: string, mode: TravelMode) {
  must(await db(tripId).from("stops").update({ travel_mode_to_next: mode }).eq("id", id).select("id").single());
}

/** Private topic is the same unguessable trip-link capability as the data API. No row payloads are broadcast. */
export function subscribeRoute(tripId: string, onChange: () => void, onStatus: (status: string) => void) {
  const client = db(tripId);
  const channel = client.channel(`trip-route:${tripId}`, { config: { private: true } })
    .on("broadcast", { event: "route_changed" }, onChange)
    .subscribe(onStatus);
  return () => { void client.removeChannel(channel); };
}

async function assertTripOpen(tripId: string) {
  if (tripStatusCache.get(tripId) === "closed") {
    throw new Error("Trip is closed. Reopen the trip to modify expenses.");
  }
  const client = db(tripId);
  if (typeof client.from === "function") {
    const { data, error } = await client.from("trips").select("status").eq("id", tripId).single();
    if (error) throw new Error(error.message);
    if (data?.status) {
      tripStatusCache.set(tripId, data.status);
      if (data.status === "closed") {
        throw new Error("Trip is closed. Reopen the trip to modify expenses.");
      }
    }
  }
}

export async function addExpense(tripId: string, e: Omit<Expense, "id" | "splits">, splits: Split[]) {
  await assertTripOpen(tripId);
  must(await db(tripId).rpc("save_trip_expense", { _trip_id: tripId, _expense: e, _splits: splits }));
}
export async function deleteExpense(tripId: string, id: string) {
  await assertTripOpen(tripId);
  check(await db(tripId).from("expenses").delete().eq("id", id));
}

export function subscribeExpenses(tripId: string, onChange: () => void, onStatus: (status: string) => void) {
  const client = db(tripId);
  const channel = client.channel(`trip-expenses:${tripId}`, { config: { private: true } })
    .on("broadcast", { event: "expenses_changed" }, onChange)
    .subscribe(onStatus);
  return () => { void client.removeChannel(channel); };
}

export async function createDemoTrip(): Promise<string> {
  const year = new Date().getFullYear();
  const d = (day: number, h = 10) => new Date(Date.UTC(year, 1, 9 + day, h - 6, 30)).toISOString();
  const newId = crypto.randomUUID();
  const c = db(newId);
  const trip = must(await c.from("trips").insert({ id: newId, name: "Rajasthan Royal Road Trip", origin: "Delhi", destination: "Udaipur", start_date: d(1).slice(0, 10), end_date: d(6).slice(0, 10), base_currency: "INR", join_code: genJoinCode() }).select().single());
  tripStatusCache.set(trip.id, trip.status);
  const ms = must(await c.from("trip_members").insert([
    { trip_id: trip.id, name: "Aman", role: "admin", joined_at: d(1, 6) },
    { trip_id: trip.id, name: "Riya", role: "member", joined_at: d(1, 6) },
    { trip_id: trip.id, name: "Karan", role: "member", joined_at: d(1, 6) },
    { trip_id: trip.id, name: "Neha", role: "member", joined_at: d(4, 8) },
  ]).select());
  const id = (n: string) => {
    const member = ms.find((x) => x.name === n);
    if (!member) throw new Error("Demo member not found");
    return member.id;
  };
  check(await c.from("stops").insert([
    { trip_id: trip.id, order_index: 0, city_name: "Delhi", departure_datetime: d(1, 6), stay_duration: "Start", notes: "Meet at Connaught Place", travel_mode_to_next: "car" },
    { trip_id: trip.id, order_index: 1, city_name: "Jaipur", arrival_datetime: d(1, 12), departure_datetime: d(3, 9), stay_duration: "2 nights", notes: "Amber Fort, Hawa Mahal", travel_mode_to_next: "car" },
    { trip_id: trip.id, order_index: 2, city_name: "Pushkar", arrival_datetime: d(3, 12), departure_datetime: d(4, 14), stay_duration: "1 night", notes: "Neha joins here · Lake ghats", travel_mode_to_next: "bus" },
    { trip_id: trip.id, order_index: 3, city_name: "Udaipur", arrival_datetime: d(4, 20), departure_datetime: d(6, 18), stay_duration: "2 nights", notes: "City Palace, Lake Pichola boat ride", travel_mode_to_next: null },
  ]));
  const all = ms.map((m) => m.id);
  const core = [id("Aman"), id("Riya"), id("Karan")];
  const exps: { title: string; amt: number; cat: string; day: number; by: string; who: string[]; upfront?: boolean }[] = [
    { title: "Car rental (6 days)", amt: 1800000, cat: "transport", day: 1, by: "Aman", who: all, upfront: true },
    { title: "Highway breakfast", amt: 120000, cat: "food", day: 1, by: "Riya", who: core },
    { title: "Jaipur hotel (2 nights)", amt: 960000, cat: "stay", day: 1, by: "Karan", who: core },
    { title: "Amber Fort tickets", amt: 300000, cat: "activities", day: 2, by: "Aman", who: core },
    { title: "Johari Bazaar dinner", amt: 245000, cat: "food", day: 2, by: "Riya", who: core },
    { title: "Pushkar guesthouse", amt: 420000, cat: "stay", day: 3, by: "Aman", who: core },
    { title: "Bus to Udaipur", amt: 280000, cat: "transport", day: 4, by: "Karan", who: all },
    { title: "Udaipur lake hotel (2 nights)", amt: 1440000, cat: "stay", day: 4, by: "Neha", who: all },
    { title: "Lake Pichola boat ride", amt: 160000, cat: "activities", day: 5, by: "Riya", who: all },
    { title: "Rooftop dinner", amt: 368000, cat: "food", day: 5, by: "Neha", who: all },
    { title: "Block-print souvenirs", amt: 150000, cat: "shopping", day: 6, by: "Karan", who: all },
  ];
  for (const x of exps) {
    await addExpense(trip.id, { title: x.title, amount_paise: x.amt, category: x.cat, expense_date: d(x.day, 19), paid_by_member_id: id(x.by), split_type: "equal", is_upfront_fixed: !!x.upfront }, equalSplit(x.amt, x.who));
  }
  setMe(trip.id, id("Aman"));
  return trip.id;
}

function check(r: { error: { message: string } | null }) {
  if (r.error) throw new Error(r.error.message);
}
