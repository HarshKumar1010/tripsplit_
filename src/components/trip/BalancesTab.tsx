import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { computeBalances, formatMoney, settle } from "@/lib/money";
import { CATEGORIES } from "./ExpensesTab";
import type { TabProps } from "./types";

export function BalancesTab({ data }: TabProps) {
  const cur = data.trip.base_currency;
  const rows = computeBalances(data.members, data.expenses);
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  return (
    <div>
      <h2 className="mb-1 text-lg font-bold">Balances</h2>
      <p className="mb-4 text-sm text-muted-foreground">Green is owed money, red owes money.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <Card key={r.member.id} className="p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
              <p className="truncate font-bold">{r.member.name}{r.member.left_at && <span className="ml-2 text-xs font-normal text-muted-foreground">left trip</span>}</p>
              <p className={`font-extrabold tabular-nums ${r.net > 0 ? "text-success" : r.net < 0 ? "text-destructive" : "text-muted-foreground"}`}>{r.net > 0 ? "+" : ""}{formatMoney(r.net, cur)}</p>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${r.net >= 0 ? "bg-success" : "bg-destructive"}`} style={{ width: `${(Math.abs(r.net) / max) * 100}%` }} /></div>
            <p className="mt-2 text-xs text-muted-foreground">Paid {formatMoney(r.paid, cur)} · Share {formatMoney(r.share, cur)}</p>
          </Card>
        ))}
      </div>
    </div>
  );
}

const CHART = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];

export function SettlementTab({ data }: TabProps) {
  const cur = data.trip.base_currency;
  const rows = computeBalances(data.members, data.expenses);
  const transfers = settle(rows.map((r) => ({ id: r.member.id, net: r.net })));
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? "?";
  const total = data.expenses.reduce((a, e) => a + e.amount_paise, 0);
  const byCat = Object.keys(CATEGORIES).map((c, i) => ({ c, color: CHART[i]!, v: data.expenses.filter((e) => e.category === c).reduce((a, e) => a + e.amount_paise, 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const maxShare = Math.max(1, ...rows.map((r) => r.share));
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section>
        <h2 className="mb-1 text-lg font-bold">Settle up</h2>
        <p className="mb-4 text-sm text-muted-foreground">{transfers.length} payment{transfers.length === 1 ? "" : "s"} clears every balance.</p>
        {transfers.length === 0 ? <Card className="flex items-center gap-2 p-6 text-sm"><CheckCircle2 className="text-success" /> Everyone is settled.</Card> : (
          <div className="grid gap-2">{transfers.map((t, i) => (
            <Card key={i} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2 p-4">
              <span className="truncate font-semibold">{name(t.from)}</span><ArrowRight className="size-4 text-primary" /><span className="truncate font-semibold">{name(t.to)}</span>
              <span className="font-extrabold tabular-nums">{formatMoney(t.amount, cur)}</span>
            </Card>))}</div>
        )}
      </section>
      <section className="grid gap-4">
        <Card className="p-4">
          <p className="text-sm text-muted-foreground">Total trip spend</p>
          <p className="text-3xl font-extrabold tabular-nums">{formatMoney(total, cur)}</p>
          <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-muted">{byCat.map((x) => <div key={x.c} style={{ width: `${(x.v / Math.max(1, total)) * 100}%`, background: x.color }} />)}</div>
          <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">{byCat.map((x) => (
            <li key={x.c} className="flex items-center gap-2 capitalize"><span className="size-2.5 shrink-0 rounded-full" style={{ background: x.color }} /><span className="min-w-0 flex-1 truncate">{x.c}</span><span className="tabular-nums text-muted-foreground">{Math.round((x.v / Math.max(1, total)) * 100)}%</span></li>))}</ul>
        </Card>
        <Card className="p-4">
          <p className="mb-3 font-bold">Each person's share</p>
          <div className="grid gap-2">{rows.map((r) => (
            <div key={r.member.id} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-2 text-sm">
              <span className="truncate">{r.member.name}</span>
              <div className="h-2 rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(r.share / maxShare) * 100}%` }} /></div>
              <span className="tabular-nums">{formatMoney(r.share, cur)}</span>
            </div>))}</div>
        </Card>
      </section>
    </div>
  );
}
