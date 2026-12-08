import { formatMoney } from "./money";
import type { tripAnalytics } from "./settlementEngine";
import type { TripData } from "./trip-api";

type Report = ReturnType<typeof tripAnalytics>;
const nameOf = (data: TripData, id: string) => data.members.find((m) => m.id === id)?.name ?? "Former member";

export function whatsappSummary(data: TripData, r: Report): string {
  const cur = data.trip.base_currency;
  const lines = [`*${data.trip.name}* — settlement`, `Total spent: ${formatMoney(r.total, cur)} · ${r.transactions} expenses`, ""];
  if (!r.transfers.length) lines.push("Everyone is settled ✅");
  else r.transfers.forEach((t, i) => lines.push(`${i + 1}. ${nameOf(data, t.from)} pays ${nameOf(data, t.to)} ${formatMoney(t.amount, cur)}`));
  lines.push("", "Split with TripSplit");
  return lines.join("\n");
}

const cell = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s; };
const amt = (p: number) => (p / 100).toFixed(2);

export function csvReport(data: TripData, r: Report): string {
  const rows: (string | number)[][] = [
    ["Trip", data.trip.name], ["Currency", data.trip.base_currency], ["Total", amt(r.total)], [],
    ["Member", "Paid", "Consumed", "Net"], ...r.balances.map((b) => [b.member.name, amt(b.paid), amt(b.share), amt(b.net)]), [],
    ["From", "To", "Amount"], ...r.transfers.map((t) => [nameOf(data, t.from), nameOf(data, t.to), amt(t.amount)]), [],
    ["Date", "Title", "Category", "Paid by", "Amount", "Split among"],
    ...data.expenses.map((e) => [e.expense_date.slice(0, 10), e.title, e.category, nameOf(data, e.paid_by_member_id), amt(e.amount_paise), e.splits.map((s) => `${nameOf(data, s.member_id)} ${amt(s.share_paise)}`).join("; ")]),
  ];
  return rows.map((row) => row.map(cell).join(",")).join("\n");
}
