export type Member = { id: string; name: string; joined_at: string; left_at: string | null; role: string; is_active: boolean };
export type Split = { member_id: string; share_paise: number };
export type Expense = {
  id: string; title: string; amount_paise: number; category: string; expense_date: string;
  paid_by_member_id: string; split_type: string; is_upfront_fixed: boolean; splits: Split[];
};
export type Transfer = { from: string; to: string; amount: number };

/** Decimal parsing without binary floating-point multiplication or silent rounding. */
export function toPaise(input: string): number {
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(input.trim());
  if (!match) return NaN;
  const value = BigInt(match[1] ?? "0") * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
  return value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : NaN;
}

function assertPaise(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("Invalid integer money amount");
}

export function membersPresentAt(members: Member[], at: string): Member[] {
  const time = new Date(at).getTime();
  return members.filter((m) => new Date(m.joined_at).getTime() <= time && (m.left_at === null || new Date(m.left_at).getTime() >= time));
}

/** Manual overrides are a presentation preference, not an access-control boundary. */
export function selectParticipants(members: Member[], at: string, overrides: Record<string, boolean>, isAdmin: boolean): Member[] {
  const eligible = new Set(membersPresentAt(members, at).map((m) => m.id));
  return members.filter((m) => eligible.has(m.id) ? overrides[m.id] !== false : isAdmin && overrides[m.id] === true);
}

export function defaultExpenseDate(start: string, end: string, localNow: string): string {
  const day = localNow.slice(0, 10);
  return `${day < start ? start : day > end ? end : day}T${localNow.slice(11, 16)}`;
}

export function exclusionBadge(member: Member, at: string, start: string): string | null {
  if (membersPresentAt([member], at).length) return null;
  const joining = new Date(member.joined_at).getTime() > new Date(at).getTime();
  const instant = new Date(joining ? member.joined_at : member.left_at ?? at);
  const localDay = `${instant.getFullYear()}-${String(instant.getMonth() + 1).padStart(2, "0")}-${String(instant.getDate()).padStart(2, "0")}`;
  const day = Math.floor((Date.parse(localDay) - Date.parse(start)) / 86400000) + 1;
  return `${joining ? "Joined" : "Left"} Day ${day}`;
}

/** First N participants receive one extra paise; ordering is stable. */
export function equalSplit(amount: number, memberIds: string[]): Split[] {
  assertPaise(amount);
  if (new Set(memberIds).size !== memberIds.length) throw new Error("Duplicate participants");
  if (!memberIds.length) {
    if (amount > 0) throw new Error("Pick at least one participant");
    return [];
  }
  const base = Math.floor(amount / memberIds.length);
  const remainder = amount % memberIds.length;
  return memberIds.map((id, i) => ({ member_id: id, share_paise: base + (i < remainder ? 1 : 0) }));
}

export function exactAllocation(amount: number, memberIds: string[], inputs: Record<string, string>) {
  const splits = memberIds.map((id) => ({ member_id: id, share_paise: toPaise(inputs[id] || "0") }));
  const total = splits.reduce((sum, s) => sum + s.share_paise, 0);
  const remaining = amount - total;
  const valid = Number.isSafeInteger(amount) && amount > 0 && memberIds.length > 0 && new Set(memberIds).size === memberIds.length && splits.every((s) => Number.isSafeInteger(s.share_paise) && s.share_paise >= 0) && Number.isSafeInteger(total) && remaining === 0;
  return { splits, total, remaining, valid };
}

export function computeBalances(members: Member[], expenses: Expense[]) {
  const map = new Map(members.map((m) => [m.id, { paid: 0, share: 0 }]));
  for (const e of expenses) {
    assertPaise(e.amount_paise);
    const payer = map.get(e.paid_by_member_id);
    if (payer) payer.paid += e.amount_paise;
    for (const split of e.splits) {
      assertPaise(split.share_paise);
      const member = map.get(split.member_id);
      if (member) member.share += split.share_paise;
    }
  }
  return members.map((member) => {
    const row = map.get(member.id) ?? { paid: 0, share: 0 };
    assertPaise(row.paid); assertPaise(row.share);
    return { member, ...row, net: row.paid - row.share };
  });
}

/** Greedy largest-debtor/largest-creditor matching, removing circular debts. */
export function settle(nets: { id: string; net: number }[]): Transfer[] {
  if (nets.some((n) => !Number.isSafeInteger(n.net)) || nets.reduce((sum, n) => sum + n.net, 0) !== 0) throw new Error("Balances must sum to zero");
  const creditors = nets.filter((n) => n.net > 0).map((n) => ({ ...n }));
  const debtors = nets.filter((n) => n.net < 0).map((n) => ({ id: n.id, net: -n.net }));
  const transfers: Transfer[] = [];
  const largestFirst = (a: { id: string; net: number }, b: { id: string; net: number }) => b.net - a.net || a.id.localeCompare(b.id);
  while (creditors.length && debtors.length) {
    creditors.sort(largestFirst); debtors.sort(largestFirst);
    const creditor = creditors[0], debtor = debtors[0];
    if (!creditor || !debtor) break;
    const amount = Math.min(creditor.net, debtor.net);
    transfers.push({ from: debtor.id, to: creditor.id, amount });
    creditor.net -= amount; debtor.net -= amount;
    if (!creditor.net) creditors.shift();
    if (!debtor.net) debtors.shift();
  }
  return transfers;
}
export function localDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** End-of-trip analytics in integer subunits. Percentages are basis points (1/100 %) via largest remainder so they total 10000. */
export function tripAnalytics(members: Member[], expenses: Expense[]) {
  const total = expenses.reduce((sum, e) => { assertPaise(e.amount_paise); return sum + e.amount_paise; }, 0);
  const cats = new Map<string, number>();
  const days = new Map<string, number>();
  for (const e of expenses) {
    cats.set(e.category, (cats.get(e.category) ?? 0) + e.amount_paise);
    const day = localDay(e.expense_date);
    days.set(day, (days.get(day) ?? 0) + e.amount_paise);
  }
  const catList = [...cats.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
  const raw = catList.map((c) => (total ? (c.amount * 10000) / total : 0));
  const bps = raw.map(Math.floor);
  let left = total ? 10000 - bps.reduce((a, b) => a + b, 0) : 0;
  raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i).forEach(({ i }) => { if (left > 0) { bps[i] = (bps[i] ?? 0) + 1; left--; } });
  const rawTenths = catList.map((c) => (total ? (c.amount * 1000) / total : 0));
  const tenths = rawTenths.map(Math.floor);
  let leftTenths = total ? 1000 - tenths.reduce((a, b) => a + b, 0) : 0;
  rawTenths.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i).forEach(({ i }) => { if (leftTenths > 0) { tenths[i] = (tenths[i] ?? 0) + 1; leftTenths--; } });
  const balances = computeBalances(members, expenses);
  const transfers = settle(balances.map((b) => ({ id: b.member.id, net: b.net })));
  return {
    total,
    averagePerPerson: members.length ? Math.round(total / members.length) : 0,
    transactions: expenses.length,
    categories: catList.map((c, i) => ({ ...c, basisPoints: bps[i] ?? 0, percentage: (tenths[i] ?? 0) / 10 })),
    days: [...days.entries()].map(([day, amount]) => ({ day, amount })).sort((a, b) => a.day.localeCompare(b.day)),
    balances,
    transfers,
  };
}

export type TripAnalyticsReport = ReturnType<typeof tripAnalytics>;

const defaultMoney = (paise: number, currency: string) => `${currency} ${(paise / 100).toFixed(2)}`;

/** Format a WhatsApp-ready settlement summary from deterministic analytics. */
export function formatSettlementSummary(opts: {
  tripName: string;
  currency: string;
  report: TripAnalyticsReport;
  memberNames: Record<string, string>;
  formatAmount?: (paise: number, currency: string) => string;
}): string {
  const { tripName, currency, report, memberNames, formatAmount = defaultMoney } = opts;
  const nameOf = (id: string) => memberNames[id] ?? "Former member";
  const lines = [
    `*${tripName}* — settlement`,
    `Total spent: ${formatAmount(report.total, currency)} · ${report.transactions} expenses · Avg/person: ${formatAmount(report.averagePerPerson, currency)}`,
    "",
  ];
  if (!report.transfers.length) lines.push("Everyone is settled ✅");
  else report.transfers.forEach((t, i) => lines.push(`${i + 1}. ${nameOf(t.from)} pays ${nameOf(t.to)} ${formatAmount(t.amount, currency)}`));
  lines.push("", "Split with TripSplit");
  return lines.join("\n");
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const csvAmt = (paise: number) => (paise / 100).toFixed(2);

/** Format a complete deterministic CSV report from trip analytics and expenses. */
export function formatSettlementCsv(opts: {
  tripName: string;
  currency: string;
  report: TripAnalyticsReport;
  expenses: Expense[];
  memberNames: Record<string, string>;
}): string {
  const { tripName, currency, report, expenses, memberNames } = opts;
  const nameOf = (id: string) => memberNames[id] ?? "Former member";
  const rows: (string | number)[][] = [
    ["Trip", tripName],
    ["Currency", currency],
    ["Total Trip Cost", csvAmt(report.total)],
    ["Average Spend Per Person", csvAmt(report.averagePerPerson)],
    ["Total Expenses", report.transactions],
    ["Simplified Transfers", report.transfers.length],
    [],
    ["Category", "Amount", "Percentage (%)"],
    ...report.categories.map((c) => [c.category, csvAmt(c.amount), c.percentage.toFixed(1)]),
    [],
    ["Day", "Amount"],
    ...report.days.map((d) => [d.day, csvAmt(d.amount)]),
    [],
    ["Member", "Paid", "Consumed", "Net"],
    ...report.balances.map((b) => [b.member.name, csvAmt(b.paid), csvAmt(b.share), csvAmt(b.net)]),
    [],
    ["From", "To", "Amount"],
    ...report.transfers.map((t) => [nameOf(t.from), nameOf(t.to), csvAmt(t.amount)]),
    [],
    ["Date", "Title", "Category", "Paid by", "Amount", "Split among"],
    ...expenses.map((e) => [
      e.expense_date.slice(0, 10),
      e.title,
      e.category,
      nameOf(e.paid_by_member_id),
      csvAmt(e.amount_paise),
      e.splits.map((s) => `${nameOf(s.member_id)} ${csvAmt(s.share_paise)}`).join("; "),
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}
