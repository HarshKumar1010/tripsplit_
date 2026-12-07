import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { addExpense } from "@/lib/trip-api";
const expense = { title: "Dinner", amount_paise: 100000, category: "food", expense_date: "2026-12-02T12:00:00Z", paid_by_member_id: "a", split_type: "exact", is_upfront_fixed: true };
beforeEach(() => { mocks.rpc.mockReset(); mocks.rpc.mockResolvedValue({ data: "new-expense", error: null }); });
describe("atomic expense writes", () => {
  it("saves the expense and every share including zeros in one request", async () => {
    const splits = [{ member_id: "a", share_paise: 100000 }, { member_id: "b", share_paise: 0 }];
    await addExpense("trip-a", expense, splits);
    expect(mocks.rpc.mock.calls).toEqual([["save_trip_expense", { _trip_id: "trip-a", _expense: expense, _splits: splits }]]);
  });
  it("reports failed saves rather than closing as success", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: "Shares must equal the exact expense total" } });
    await expect(addExpense("trip-a", expense, [])).rejects.toThrow("Shares must equal the exact expense total");
  });
});