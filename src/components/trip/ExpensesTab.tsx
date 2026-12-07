import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, BedDouble, Utensils, Car, Ticket, ShoppingBag, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { addExpense, deleteExpense } from "@/lib/trip-api";
import { equalSplit, formatMoney, membersPresentAt, toPaise, type Split } from "@/lib/money";
import { attempt, fmtDate, toLocalInput, type TabProps } from "./types";

export const CATEGORIES = { stay: BedDouble, food: Utensils, transport: Car, activities: Ticket, shopping: ShoppingBag, other: CircleDot } as const;

export function ExpensesTab(props: TabProps) {
  const { data, refresh } = props;
  const [open, setOpen] = useState(false);
  const cur = data.trip.base_currency;
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? "?";
  const total = data.expenses.reduce((a, e) => a + e.amount_paise, 0);
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div>
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <div className="min-w-0"><h2 className="text-lg font-bold">Expenses</h2><p className="text-sm text-muted-foreground">{data.expenses.length} items · {formatMoney(total, cur)} total</p></div>
          <Button size="sm" onClick={() => setOpen(true)} disabled={data.trip.status === "closed"}><Plus /> Add expense</Button>
        </div>
        <div className="grid gap-2">
          {data.expenses.length === 0 && <Card className="p-8 text-center text-sm text-muted-foreground">No expenses yet. Add the first one.</Card>}
          {data.expenses.map((e) => {
            const Icon = CATEGORIES[e.category as keyof typeof CATEGORIES] ?? CircleDot;
            return (
              <Card key={e.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 p-3">
                <span className="grid size-10 place-items-center rounded-lg bg-accent text-accent-foreground"><Icon className="size-4" /></span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{e.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{name(e.paid_by_member_id)} paid · {fmtDate(e.expense_date)} · split {e.splits.length} ways{e.split_type === "exact" ? " (exact)" : ""}</p>
                  {e.is_upfront_fixed && <Badge variant="outline" className="mt-1 text-[10px]">Upfront fixed · all members</Badge>}
                </div>
                <div className="flex items-center gap-1">
                  <span className="font-bold tabular-nums">{formatMoney(e.amount_paise, cur)}</span>
                  <Button size="icon" variant="ghost" aria-label="Delete expense" onClick={() => attempt(() => deleteExpense(data.trip.id, e.id), "Expense deleted", refresh)}><Trash2 /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      </div>
      {open && <ExpenseForm {...props} close={() => setOpen(false)} />}
    </div>
  );
}

function ExpenseForm({ data, me, refresh, close }: TabProps & { close: () => void }) {
  const cur = data.trip.base_currency;
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("food");
  const [date, setDate] = useState(() => toLocalInput(new Date().toISOString()));
  const [payer, setPayer] = useState(me?.id ?? data.members[0]?.id ?? "");
  const [splitType, setSplitType] = useState<"equal" | "exact">("equal");
  const [upfront, setUpfront] = useState(false);
  const eligible = useMemo(() => (upfront ? data.members : membersPresentAt(data.members, date ? new Date(date).toISOString() : new Date().toISOString())), [upfront, data.members, date]);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [exact, setExact] = useState<Record<string, string>>({});
  const amt = toPaise(amount);
  const included = eligible.filter((m) => !excluded.has(m.id));
  const exactSum = included.reduce((a, m) => a + toPaise(exact[m.id] ?? ""), 0);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (amt <= 0) { toast.error("Enter an amount"); return; }
    if (included.length === 0) { toast.error("Pick at least one person to split with"); return; }
    let splits: Split[];
    if (splitType === "equal") splits = equalSplit(amt, included.map((m) => m.id));
    else {
      if (exactSum !== amt) { toast.error(`Shares add up to ${formatMoney(exactSum, cur)}, not ${formatMoney(amt, cur)}`); return; }
      splits = included.map((m) => ({ member_id: m.id, share_paise: toPaise(exact[m.id] ?? "") }));
    }
    attempt(() => addExpense(data.trip.id, { title: title.trim(), amount_paise: amt, category, expense_date: new Date(date).toISOString(), paid_by_member_id: payer, split_type: splitType, is_upfront_fixed: upfront }, splits), "Expense added", () => { refresh(); close(); });
  }

  return (
    <Card className="h-fit p-4 lg:sticky lg:top-16">
      <h3 className="mb-3 font-bold">New expense</h3>
      <form onSubmit={submit} className="grid gap-3">
        <div className="grid gap-1"><Label htmlFor="title">Title</Label><Input id="title" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Dinner at Chokhi Dhani" /></div>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1"><Label htmlFor="amount">Amount ({cur})</Label><Input id="amount" inputMode="decimal" type="number" step="0.01" min="0" required value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <div className="grid gap-1"><Label htmlFor="cat">Category</Label>
            <select id="cat" value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm capitalize">{Object.keys(CATEGORIES).map((c) => <option key={c}>{c}</option>)}</select></div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1"><Label htmlFor="date">When</Label><Input id="date" type="datetime-local" required value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div className="grid gap-1"><Label htmlFor="payer">Paid by</Label>
            <select id="payer" value={payer} onChange={(e) => setPayer(e.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-sm">{data.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg bg-muted p-3 text-sm">
          <span><span className="font-semibold">Upfront fixed cost</span><br /><span className="text-xs text-muted-foreground">Booked for the whole trip — split across all members, regardless of dates.</span></span>
          <Switch checked={upfront} onCheckedChange={setUpfront} />
        </label>
        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {(["equal", "exact"] as const).map((t) => <button type="button" key={t} onClick={() => setSplitType(t)} className={`rounded-md py-1.5 text-sm font-semibold capitalize ${splitType === t ? "bg-card shadow-sm" : "text-muted-foreground"}`}>{t} split</button>)}
        </div>
        <div className="grid gap-1.5">
          <p className="text-xs text-muted-foreground">{upfront ? "All members" : "Members on the trip at this time"}{splitType === "equal" && included.length ? ` · ${formatMoney(Math.floor(amt / included.length), cur)} each` : ""}</p>
          {eligible.map((m) => (
            <div key={m.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
              <Checkbox id={`inc-${m.id}`} checked={!excluded.has(m.id)} onCheckedChange={(c) => setExcluded((s) => { const n = new Set(s); if (c) n.delete(m.id); else n.add(m.id); return n; })} />
              <Label htmlFor={`inc-${m.id}`} className="truncate">{m.name}</Label>
              {splitType === "exact" && <Input aria-label={`${m.name} share`} className="h-8 w-28" type="number" step="0.01" min="0" disabled={excluded.has(m.id)} value={exact[m.id] ?? ""} onChange={(e) => setExact((x) => ({ ...x, [m.id]: e.target.value }))} />}
            </div>
          ))}
          {splitType === "exact" && <p className={`text-xs ${exactSum === amt ? "text-success" : "text-destructive"}`}>Assigned {formatMoney(exactSum, cur)} of {formatMoney(amt, cur)}</p>}
        </div>
        <div className="flex gap-2"><Button type="submit">Save expense</Button><Button type="button" variant="ghost" onClick={close}>Cancel</Button></div>
      </form>
    </Card>
  );
}
