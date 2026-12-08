import { describe, expect, it } from "vitest";
import { formatSettlementCsv, formatSettlementSummary, tripAnalytics, type Expense, type Member } from "@/lib/settlementEngine";

const m = (id: string): Member => ({ id, name: id, joined_at: "2026-12-01T00:00:00Z", left_at: null, role: "member", is_active: true });
const e = (id: string, amount: number, category: string, day: string, by: string, splits: [string, number][]): Expense => ({ id, title: id, amount_paise: amount, category, expense_date: `${day}T12:00:00Z`, paid_by_member_id: by, split_type: "exact", is_upfront_fixed: false, splits: splits.map(([member_id, share_paise]) => ({ member_id, share_paise })) });

describe("end-of-trip analytics", () => {
  const members = [m("a"), m("b"), m("c")];
  const expenses = [
    e("1", 100000, "food", "2026-12-02", "a", [["a", 33334], ["b", 33333], ["c", 33333]]),
    e("2", 50000, "stay", "2026-12-02", "b", [["a", 25000], ["b", 25000]]),
    e("3", 50000, "food", "2026-12-03", "c", [["c", 50000]]),
  ];
  const r = tripAnalytics(members, expenses);
  it("totals cost, averages per person and counts transactions", () => {
    expect(r.total).toBe(200000);
    expect(r.averagePerPerson).toBe(66667);
    expect(r.transactions).toBe(3);
  });
  it("category percentages always sum to exactly 100%", () => {
    expect(r.categories.map((c) => [c.category, c.amount, c.basisPoints])).toEqual([["food", 150000, 7500], ["stay", 50000, 2500]]);
    const thirds = tripAnalytics(members, [e("x", 1, "food", "2026-12-02", "a", [["a", 1]]), e("y", 1, "stay", "2026-12-02", "a", [["a", 1]]), e("z", 1, "shopping", "2026-12-02", "a", [["a", 1]])]);
    expect(thirds.categories.reduce((s, c) => s + c.basisPoints, 0)).toBe(10000);
    expect(thirds.categories.reduce((s, c) => s + Math.round(c.percentage * 10), 0)).toBe(1000);
  });
  it("groups spend by expense day", () => {
    expect(r.days).toEqual([{ day: "2026-12-02", amount: 150000 }, { day: "2026-12-03", amount: 50000 }]);
  });
  it("settlement transfers clear every net balance", () => {
    const net = new Map(r.balances.map((b) => [b.member.id, b.net]));
    for (const t of r.transfers) { net.set(t.from, (net.get(t.from) ?? 0) + t.amount); net.set(t.to, (net.get(t.to) ?? 0) - t.amount); }
    expect([...net.values()].every((v) => v === 0)).toBe(true);
    expect(r.transfers.length).toBeLessThanOrEqual(2);
  });
  it("formats WhatsApp settlement summary and CSV report strings", () => {
    const names = { a: "Aman", b: "Riya", c: "Karan" };
    const summary = formatSettlementSummary({ tripName: "Goa", currency: "INR", report: r, memberNames: names });
    expect(summary).toContain("*Goa* — settlement");
    expect(summary).toContain("pays");
    const csv = formatSettlementCsv({ tripName: "Goa", currency: "INR", report: r, expenses, memberNames: names });
    expect(csv).toContain("Trip,Goa");
    expect(csv).toContain("Category,Amount,Percentage (%)");
    expect(csv).toContain("Member,Paid,Consumed,Net");
  });
});
