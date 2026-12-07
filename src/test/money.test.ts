import { describe, it, expect } from "vitest";
import { equalSplit, settle, membersPresentAt, computeBalances, type Member } from "@/lib/money";

const m = (id: string, joined: string, left: string | null = null): Member => ({ id, name: id, joined_at: joined, left_at: left, role: "member", is_active: !left });

describe("money", () => {
  it("equal split sums exactly to the amount", () => {
    const s = equalSplit(1000, ["a", "b", "c"]);
    expect(s.map((x) => x.share_paise)).toEqual([334, 333, 333]);
  });
  it("late joiners and leavers are excluded by date", () => {
    const ms = [m("a", "2026-01-01"), m("n", "2026-01-04"), m("k", "2026-01-01", "2026-01-03")];
    expect(membersPresentAt(ms, "2026-01-02T12:00:00").map((x) => x.id)).toEqual(["a", "k"]);
    expect(membersPresentAt(ms, "2026-01-05T12:00:00").map((x) => x.id)).toEqual(["a", "n"]);
  });
  it("settlement clears all balances", () => {
    const ms = [m("a", "2026-01-01"), m("b", "2026-01-01"), m("c", "2026-01-01")];
    const bal = computeBalances(ms, [{ id: "e", title: "x", amount_paise: 900, category: "food", expense_date: "2026-01-01", paid_by_member_id: "a", split_type: "equal", is_upfront_fixed: false, splits: equalSplit(900, ["a", "b", "c"]) }]);
    const t = settle(bal.map((b) => ({ id: b.member.id, net: b.net })));
    expect(t).toEqual([{ from: "b", to: "a", amount: 300 }, { from: "c", to: "a", amount: 300 }]);
  });
});
