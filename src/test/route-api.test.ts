import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { deleteStop, saveStop } from "@/lib/trip-api";

beforeEach(() => { mocks.rpc.mockReset(); mocks.rpc.mockResolvedValue({ data: "inserted-stop", error: null }); });
describe("atomic route writes", () => {
  it("inserts relative to the next stop using one atomic request, not a stale client index", async () => {
    const stop = { trip_id: "trip-a", city_name: "Jaipur", arrival_datetime: null, departure_datetime: null, stay_duration: null, notes: null, travel_mode_to_next: null };
    await saveStop(stop, "destination-stop");
    expect(mocks.rpc.mock.calls).toEqual([["save_route_stop", { _trip_id: "trip-a", _stop: stop, _before_id: "destination-stop" }]]);
  });
  it("deletes and compacts the sequence using one trip-scoped atomic request", async () => {
    await deleteStop("trip-a", "middle-stop");
    expect(mocks.rpc.mock.calls).toEqual([["delete_route_stop", { _trip_id: "trip-a", _stop_id: "middle-stop" }]]);
  });
  it("keeps the editor's failed save detectable instead of reporting success", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "This stop was removed by another member" } });
    await expect(deleteStop("trip-a", "missing-stop")).rejects.toThrow("This stop was removed by another member");
  });
});