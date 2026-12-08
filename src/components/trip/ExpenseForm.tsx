import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select";
import { addExpense } from "@/lib/trip-api";
import { formatMoney } from "@/lib/money";
import { defaultExpenseDate, equalSplit, exactAllocation, exclusionBadge, selectParticipants, toPaise } from "@/lib/settlementEngine";
import { toLocalInput, type TabProps } from "./types";

export function ExpenseChoice({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (value: string) => void; options: { value: string; label: string }[] }) {
  return <div className="grid min-w-0 gap-1.5"><Label htmlFor={id}>{label}</Label><Select value={value} onValueChange={onChange}><SelectTrigger id={id}><SelectValue /></SelectTrigger><SelectContent>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent></Select></div>;
}

export function ExpenseForm({ data, me, refresh, close }: TabProps & { close: () => void }) {
  const currency = data.trip.base_currency;
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("food");
  const [date, setDate] = useState(() => defaultExpenseDate(data.trip.start_date, data.trip.end_date, toLocalInput(new Date().toISOString())));
  const [payer, setPayer] = useState(me?.id ?? data.members[0]?.id ?? "");
  const [splitType, setSplitType] = useState<"equal" | "exact">("equal");
  const [upfront, setUpfront] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [exact, setExact] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const isAdmin = me?.role === "admin";
  const included = selectParticipants(data.members, date, overrides, isAdmin);
  const ids = included.map((member) => member.id);
  const paise = toPaise(amount);
  const allocation = exactAllocation(paise, ids, exact);
  const validAmount = Number.isSafeInteger(paise) && paise > 0;
  const equalShares = validAmount && ids.length ? equalSplit(paise, ids) : [];
  const validDate = Number.isFinite(Date.parse(date)) && date.slice(0, 10) >= data.trip.start_date && date.slice(0, 10) <= data.trip.end_date;
  const canSave = title.trim().length > 0 && validAmount && validDate && data.members.some((member) => member.id === payer) && ids.length > 0 && (splitType === "equal" || allocation.valid) && data.trip.status !== "closed";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (data.trip.status === "closed") {
      toast.error("Trip is closed. Reopen the trip to modify expenses.");
      return;
    }
    if (saving || !canSave) return;
    setSaving(true);
    try {
      await addExpense(data.trip.id, { title: title.trim(), amount_paise: paise, category, expense_date: new Date(date).toISOString(), paid_by_member_id: payer, split_type: splitType, is_upfront_fixed: upfront }, splitType === "equal" ? equalShares : allocation.splits);
      refresh(); close(); toast.success("Expense added");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not save expense"); }
    finally { setSaving(false); }
  }

  return <form onSubmit={submit} className="grid gap-4">
    <div className="grid gap-1.5"><Label htmlFor="expense-title">Title</Label><Input id="expense-title" required maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Dinner at Chokhi Dhani" /></div>
    <div className="grid grid-cols-2 gap-3">
      <div className="grid gap-1.5"><Label htmlFor="expense-amount">Amount ({currency})</Label><Input id="expense-amount" inputMode="decimal" required value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" aria-invalid={amount !== "" && !validAmount} /></div>
      <ExpenseChoice id="expense-category" label="Category" value={category} onChange={setCategory} options={["Stay", "Food", "Transport", "Activities", "Shopping", "Other"].map((label) => ({ value: label.toLowerCase(), label }))} />
    </div>
    {amount !== "" && !validAmount && <p className="text-xs text-destructive">Enter a positive amount with up to two decimal places.</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid min-w-0 gap-1.5"><Label htmlFor="expense-date">Date</Label><Input id="expense-date" className="min-w-0" type="datetime-local" required min={`${data.trip.start_date}T00:00`} max={`${data.trip.end_date}T23:59`} value={date} onChange={(event) => { setDate(event.target.value); setOverrides({}); }} /></div>
      <ExpenseChoice id="expense-payer" label="Paid By" value={payer} onChange={setPayer} options={data.members.map((member) => ({ value: member.id, label: member.name }))} />
    </div>
    <div className="flex items-center justify-between gap-3 border-y py-3"><Label htmlFor="expense-upfront">Upfront / Fixed Cost</Label><Switch id="expense-upfront" checked={upfront} onCheckedChange={setUpfront} /></div>
    <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-medium">Split Type</legend><div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1">{(["equal", "exact"] as const).map((type) => <Button type="button" key={type} variant={splitType === type ? "secondary" : "ghost"} aria-pressed={splitType === type} onClick={() => setSplitType(type)}>{type === "equal" ? "Equal" : "Exact Amounts"}</Button>)}</div></fieldset>
    <fieldset className="grid gap-2"><legend className="mb-2 text-sm font-medium">Participants <span className="text-muted-foreground">· {ids.length} selected</span></legend>
      {data.members.map((member) => {
        const badge = exclusionBadge(member, date, data.trip.start_date);
        const checked = ids.includes(member.id);
        const share = equalShares.find((split) => split.member_id === member.id)?.share_paise;
        return <div key={member.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-b py-2 last:border-0">
          <Checkbox id={`participant-${member.id}`} checked={checked} disabled={Boolean(badge) && !isAdmin} onCheckedChange={(value) => setOverrides((current) => ({ ...current, [member.id]: value === true }))} />
          <div className="min-w-0"><Label className="break-words" htmlFor={`participant-${member.id}`}>{member.name}</Label>{badge && <Badge className="mt-1 block w-fit text-[10px]" variant="outline">{badge}</Badge>}</div>
          {splitType === "exact" ? <Input className="h-9 w-24 tabular-nums" aria-label={`${member.name} share`} inputMode="decimal" disabled={!checked} value={exact[member.id] ?? ""} placeholder="0.00" onChange={(event) => setExact((current) => ({ ...current, [member.id]: event.target.value }))} /> : <span className="text-sm tabular-nums text-muted-foreground">{share === undefined ? "—" : formatMoney(share, currency)}</span>}
        </div>;
      })}
    </fieldset>
    {splitType === "exact" && <div aria-live="polite" role="status" className={`flex flex-wrap justify-between gap-1 rounded-md bg-muted p-3 text-sm ${allocation.valid ? "text-success" : "text-destructive"}`}><span>{Number.isFinite(allocation.remaining) ? allocation.remaining < 0 ? "Overallocated" : "Remaining unallocated" : "Invalid share amount"}</span><strong className="tabular-nums">{Number.isFinite(allocation.remaining) ? formatMoney(Math.abs(allocation.remaining), currency) : "—"}</strong></div>}
    <div className="flex gap-2 border-t bg-background pt-3"><Button className="flex-1" type="submit" disabled={saving || !canSave}>{saving && <Loader2 className="animate-spin" />}{saving ? "Saving…" : "Save expense"}</Button><Button type="button" variant="outline" disabled={saving} onClick={close}>Cancel</Button></div>
  </form>;
}