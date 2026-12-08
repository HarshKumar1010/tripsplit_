import { useState } from "react";
import { ArrowRight, CheckCircle2, Copy, Download, Lock, Unlock, Loader2, Receipt, Users, Wallet, ArrowLeftRight } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney } from "@/lib/money";
import { computeBalances, tripAnalytics } from "@/lib/settlementEngine";
import { setTripStatus } from "@/lib/trip-api";
import { csvReport, whatsappSummary } from "@/lib/trip-report";
import { fmtDate, type TabProps } from "./types";

export function BalancesTab({ data, live }: TabProps & { live?: boolean }) {
  const cur = data.trip.base_currency;
  const rows = computeBalances(data.members, data.expenses);
  return (
    <div>
      <div className="mb-5 flex items-center gap-2"><h2 className="text-lg font-bold">Balances</h2><Badge variant="outline" className={live ? "text-success" : "text-muted-foreground"}>{live ? "Live" : "Syncing"}</Badge></div>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((r) => (
          <Card key={r.member.id} className="p-4">
            <p className="break-words font-bold">{r.member.name}{r.member.left_at && <span className="ml-2 text-xs font-normal text-muted-foreground">left trip</span>}</p>
            <p className="mt-4 text-xs text-muted-foreground">Net Balance</p>
            <p className={`mt-1 break-words font-extrabold tabular-nums ${r.net > 0 ? "text-success" : r.net < 0 ? "text-destructive" : "text-muted-foreground"}`}>{r.net > 0 ? "+" : ""}{formatMoney(r.net, cur)} <span className="text-sm font-medium">{r.net > 0 ? "owed to you" : r.net < 0 ? "you owe" : "settled"}</span></p>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-xs"><div><dt className="text-muted-foreground">Total Paid</dt><dd className="mt-1 break-words text-sm font-semibold tabular-nums">{formatMoney(r.paid, cur)}</dd></div><div><dt className="text-muted-foreground">Total Share Consumed</dt><dd className="mt-1 break-words text-sm font-semibold tabular-nums">{formatMoney(r.share, cur)}</dd></div></dl>
          </Card>
        ))}
      </div>
    </div>
  );
}

const CHART = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];

export function SettlementTab({ data, me, refresh }: TabProps) {
  const [toggling, setToggling] = useState(false);
  const cur = data.trip.base_currency;
  const isAdmin = me?.role === "admin";
  const isClosed = data.trip.status === "closed";
  const report = tripAnalytics(data.members, data.expenses);
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? "Former member";

  const categoryChartData = report.categories.map((c, i) => ({
    name: c.category.charAt(0).toUpperCase() + c.category.slice(1),
    amountPaise: c.amount,
    value: c.amount / 100,
    percentage: c.percentage,
    color: CHART[i % CHART.length] ?? "var(--chart-1)",
  }));

  const dayChartData = report.days.map((d) => ({
    day: d.day,
    label: fmtDate(d.day),
    amountPaise: d.amount,
    amount: d.amount / 100,
  }));

  async function toggleTripStatus() {
    if (toggling || !isAdmin) return;
    setToggling(true);
    const next = isClosed ? "active" : "closed";
    try {
      await setTripStatus(data.trip.id, next);
      toast.success(next === "closed" ? "Trip closed & final settlement generated" : "Trip reopened");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update trip status");
    } finally {
      setToggling(false);
    }
  }

  async function copyWhatsApp() {
    try {
      await navigator.clipboard.writeText(whatsappSummary(data, report));
      toast.success("Settlement summary copied for WhatsApp");
    } catch {
      toast.error("Could not copy to clipboard");
    }
  }

  function downloadCsv() {
    const csv = csvReport(data, report);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tripsplit-report.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success("Downloaded tripsplit-report.csv");
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold">Settlement &amp; Analytics</h2>
            <Badge variant={isClosed ? "secondary" : "outline"} className={isClosed ? "bg-warning/20 text-foreground" : "text-success"}>
              {isClosed ? "Closed" : "Active"}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Deterministic integer-subunit report across {data.members.length} member{data.members.length === 1 ? "" : "s"}.
          </p>
        </div>
        {isAdmin && (
          <Button
            size="sm"
            variant={isClosed ? "outline" : "default"}
            disabled={toggling}
            onClick={toggleTripStatus}
          >
            {toggling ? <Loader2 className="animate-spin" /> : isClosed ? <Unlock /> : <Lock />}
            {isClosed ? "Reopen Trip" : "Close Trip & Generate Settlement"}
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard icon={Wallet} label="Total Trip Cost" value={formatMoney(report.total, cur)} />
        <KpiCard icon={Users} label="Avg Spend / Person" value={formatMoney(report.averagePerPerson, cur)} />
        <KpiCard icon={Receipt} label="Total Expenses" value={String(report.transactions)} />
        <KpiCard icon={ArrowLeftRight} label="Simplified Transfers" value={String(report.transfers.length)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-4 sm:p-5">
          <h3 className="font-bold">Category Breakdown</h3>
          <p className="text-xs text-muted-foreground">Share of total spending by category (100.0%)</p>
          {categoryChartData.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">No expenses logged yet.</p>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="h-56 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="amountPaise"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {categoryChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} stroke="transparent" />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(_value: unknown, _name: unknown, item: { payload?: { amountPaise: number; percentage: number; name: string } }) => {
                        const p = item.payload;
                        return p ? [`${formatMoney(p.amountPaise, cur)} (${p.percentage.toFixed(1)}%)`, p.name] : ["", ""];
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="grid gap-2 text-xs sm:w-44">
                {categoryChartData.map((c) => (
                  <li key={c.name} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                      <span className="truncate font-medium">{c.name}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted-foreground">
                      {c.percentage.toFixed(1)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>

        <Card className="p-4 sm:p-5">
          <h3 className="font-bold">Day-by-Day Spending</h3>
          <p className="text-xs text-muted-foreground">Total expenses grouped by date</p>
          {dayChartData.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">No daily spending data yet.</p>
          ) : (
            <div className="mt-4 h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dayChartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} width={52} />
                  <Tooltip
                    formatter={(_value: unknown, _name: unknown, item: { payload?: { amountPaise: number } }) => {
                      const p = item.payload;
                      return p ? [formatMoney(p.amountPaise, cur), "Spent"] : ["", ""];
                    }}
                  />
                  <Bar dataKey="amount" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <section className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold">Minimized Settlement Transfers</h3>
            <p className="text-xs text-muted-foreground">
              {report.transfers.length} payment{report.transfers.length === 1 ? "" : "s"} clears every balance without circular debt.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={copyWhatsApp}>
              <Copy /> Copy for WhatsApp
            </Button>
            <Button size="sm" variant="outline" onClick={downloadCsv}>
              <Download /> Download CSV
            </Button>
          </div>
        </div>
        {report.transfers.length === 0 ? (
          <Card className="flex items-center gap-2 p-6 text-sm">
            <CheckCircle2 className="text-success" /> Everyone is settled.
          </Card>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {report.transfers.map((t, i) => (
              <Card key={`${t.from}-${t.to}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2 p-4">
                <span className="truncate font-semibold">{name(t.from)}</span>
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  pays <ArrowRight className="size-3.5 text-primary" />
                </span>
                <span className="truncate font-semibold">{name(t.to)}</span>
                <span className="font-extrabold tabular-nums">{formatMoney(t.amount, cur)}</span>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Card className="p-4 sm:p-5">
        <h3 className="font-bold">Paid vs. Consumed Breakdown</h3>
        <p className="mb-3 text-xs text-muted-foreground">Exact per-member totals across all trip expenses</p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">Consumed</TableHead>
              <TableHead className="text-right">Net Balance</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {report.balances.map((r) => (
              <TableRow key={r.member.id}>
                <TableCell className="font-medium">
                  {r.member.name}
                  {r.member.left_at && <span className="ml-2 text-xs text-muted-foreground">(left)</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.paid, cur)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.share, cur)}</TableCell>
                <TableCell
                  className={`text-right font-semibold tabular-nums ${
                    r.net > 0 ? "text-success" : r.net < 0 ? "text-destructive" : "text-muted-foreground"
                  }`}
                >
                  {r.net > 0 ? `+${formatMoney(r.net, cur)}` : r.net < 0 ? formatMoney(r.net, cur) : "Settled"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}

function KpiCard({ icon: Icon, label, value }: { icon: typeof Wallet; label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{label}</span>
        <Icon className="size-4 text-primary" />
      </div>
      <p className="mt-2 truncate text-xl font-extrabold tabular-nums sm:text-2xl">{value}</p>
    </Card>
  );
}
