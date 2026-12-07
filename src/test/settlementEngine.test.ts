import { describe, expect, it } from "vitest";
import { computeBalances, defaultExpenseDate, equalSplit, exactAllocation, exclusionBadge, membersPresentAt, selectParticipants, settle, toPaise, type Member } from "@/lib/settlementEngine";

const member = (id: string, joined_at = "2026-12-01T00:00:00Z", left_at: string | null = null): Member => ({ id, name: id, joined_at, left_at, role: "member", is_active: left_at === null });
const members = [member("a"), member("b"), member("late", "2026-12-04T12:00:00Z"), member("left", "2026-12-01T00:00:00Z", "2026-12-03T12:00:00Z")];
describe("deterministic settlement engine", () => {
  it("splits ₹1000 into ₹333.34, ₹333.33 and ₹333.33 exactly", () => {
    const total = toPaise("1000");
    const shares = equalSplit(total, ["a", "b", "c"]);
    expect(shares.map((s) => s.share_paise)).toEqual([33334, 33333, 33333]);
    expect(shares.reduce((sum, s) => sum + s.share_paise, 0)).toBe(100000);
  });
  it("parses decimals without floating-point rounding and rejects overprecision", () => {
    expect(toPaise("1.01")).toBe(101);
    expect(toPaise("0.29")).toBe(29);
    expect(toPaise("1.005")).toBeNaN();
    expect(toPaise("-1")).toBeNaN();
    expect(toPaise("90071992547410")).toBeNaN();
  });
  it("includes members exactly at their join and leave instants", () => {
    expect(membersPresentAt(members, "2026-12-03T12:00:00Z").map((m) => m.id)).toEqual(["a", "b", "left"]);
    expect(membersPresentAt(members, "2026-12-04T12:00:00Z").map((m) => m.id)).toEqual(["a", "b", "late"]);
    expect(membersPresentAt(members, "2026-12-03T12:00:01Z").map((m) => m.id)).toEqual(["a", "b"]);
  });
  it("preselects only date-active members", () => {
    expect(selectParticipants(members, "2026-12-02T12:00:00Z", {}, true).map((m) => m.id)).toEqual(["a", "b", "left"]);
  });
  it("permits excluded-member overrides only in admin presentation mode", () => {
    expect(selectParticipants(members, "2026-12-02T12:00:00Z", { late: true, b: false }, true).map((m) => m.id)).toEqual(["a", "late", "left"]);
    expect(selectParticipants(members, "2026-12-02T12:00:00Z", { late: true, b: false }, false).map((m) => m.id)).toEqual(["a", "left"]);
  });
  it("identifies joined day 4 and left day 3 exclusions", () => {
    const late = members.find((m) => m.id === "late"), left = members.find((m) => m.id === "left");
    if (!late || !left) throw new Error("Missing test members");
    expect(exclusionBadge(late, "2026-12-02T12:00:00Z", "2026-12-01")).toBe("Joined Day 4");
    expect(exclusionBadge(left, "2026-12-05T12:00:00Z", "2026-12-01")).toBe("Left Day 3");
  });
  it("defaults to today clamped within trip dates", () => {
    expect(defaultExpenseDate("2026-12-01", "2026-12-06", "2026-12-03T15:20")).toBe("2026-12-03T15:20");
    expect(defaultExpenseDate("2026-12-01", "2026-12-06", "2026-11-30T15:20")).toBe("2026-12-01T15:20");
    expect(defaultExpenseDate("2026-12-01", "2026-12-06", "2026-12-07T15:20")).toBe("2026-12-06T15:20");
  });
  it("blocks exact amounts until allocation equals the total", () => {
    expect(exactAllocation(100000, ["a", "b"], { a: "300", b: "600" })).toMatchObject({ valid: false, remaining: 10000 });
    expect(exactAllocation(100000, ["a", "b"], { a: "300", b: "800" })).toMatchObject({ valid: false, remaining: -10000 });
    expect(exactAllocation(100000, ["a", "b"], { a: "300", b: "700" })).toMatchObject({ valid: true, remaining: 0 });
    expect(exactAllocation(100000, ["a", "b"], { a: "-1", b: "1001" }).valid).toBe(false);
  });
  it("preserves zero-share participants and odd paise", () => {
    expect(equalSplit(1, ["a", "b", "c"]).map((s) => s.share_paise)).toEqual([1, 0, 0]);
    expect(exactAllocation(101, ["a", "b"], { a: "1.01", b: "0" }).valid).toBe(true);
  });
  it("shows paid, consumed and positive, negative and zero net for every member", () => {
    const rows = computeBalances([member("a"), member("b"), member("c"), member("d")], [{ id: "e", title: "Dinner", amount_paise: 100000, category: "food", expense_date: "2026-12-02", paid_by_member_id: "a", split_type: "equal", is_upfront_fixed: false, splits: equalSplit(100000, ["a", "b", "c"]) }]);
    expect(rows.map(({ paid, share, net }) => ({ paid, share, net }))).toEqual([{ paid: 100000, share: 33334, net: 66666 }, { paid: 0, share: 33333, net: -33333 }, { paid: 0, share: 33333, net: -33333 }, { paid: 0, share: 0, net: 0 }]);
  });
  it("eliminates circular debt and settles largest remaining balances first", () => {
    expect(settle([{ id: "a", net: 0 }, { id: "b", net: 0 }, { id: "c", net: 0 }])).toEqual([]);
    const nets = [{ id: "a", net: 600 }, { id: "b", net: 400 }, { id: "c", net: -700 }, { id: "d", net: -300 }];
    const transfers = settle(nets);
    expect(transfers).toEqual([{ from: "c", to: "a", amount: 600 }, { from: "d", to: "b", amount: 300 }, { from: "c", to: "b", amount: 100 }]);
    for (const transfer of transfers) {
      const debtor = nets.find((n) => n.id === transfer.from), creditor = nets.find((n) => n.id === transfer.to);
      if (!debtor || !creditor) throw new Error("Missing transfer member");
      debtor.net += transfer.amount; creditor.net -= transfer.amount;
    }
    expect(nets.map((n) => n.net)).toEqual([0, 0, 0, 0]);
  });
});