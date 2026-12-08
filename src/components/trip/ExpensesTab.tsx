import { useState } from "react";
import { Plus, Trash2, BedDouble, Utensils, Car, Ticket, ShoppingBag, CircleDot, Receipt, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { deleteExpense } from "@/lib/trip-api";
import { formatMoney } from "@/lib/money";
import { ExpenseForm, ExpenseChoice } from "./ExpenseForm";
import { fmtDate, type TabProps } from "./types";

export const CATEGORIES = { stay: BedDouble, food: Utensils, transport: Car, activities: Ticket, shopping: ShoppingBag, other: CircleDot } as const;

export function ExpensesTab(props: TabProps & { live?: boolean }) {
  const { data, refresh, live } = props;
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("all");
  const [member, setMember] = useState("all");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const currency = data.trip.base_currency;
  const name = (id: string) => data.members.find((m) => m.id === id)?.name ?? "Former member";
  const expenses = data.expenses.filter((expense) => (category === "all" || expense.category === category) && (member === "all" || expense.paid_by_member_id === member || expense.splits.some((split) => split.member_id === member)));
  const total = expenses.reduce((sum, expense) => sum + expense.amount_paise, 0);
  const isClosed = data.trip.status === "closed";
  async function remove() {
    if (!deleting || busy) return;
    if (isClosed) {
      toast.error("Trip is closed. Reopen the trip to delete expenses.");
      setDeleting(null);
      return;
    }
    setBusy(true);
    try { await deleteExpense(data.trip.id, deleting); refresh(); setDeleting(null); toast.success("Expense deleted"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not delete expense"); }
    finally { setBusy(false); }
  }
  return <section>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><h2 className="text-lg font-bold">Expenses</h2><Badge variant="outline" className={live ? "text-success" : "text-muted-foreground"}>{live ? "Live" : "Syncing"}</Badge></div><p className="mt-1 text-sm text-muted-foreground">{expenses.length} items · {formatMoney(total, currency)}{category !== "all" || member !== "all" ? " filtered" : " total"}</p></div>
      <Button size="sm" onClick={() => { if (!isClosed) setOpen(true); }} disabled={isClosed}><Plus /> Add Expense</Button>
    </div>
    {isClosed && (
      <p className="mb-4 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-muted-foreground">
        This trip is closed. Adding, editing, and deleting expenses are disabled until the admin reopens the trip.
      </p>
    )}
    <div className="mb-5 grid gap-3 sm:grid-cols-2">
      <ExpenseChoice id="filter-category" label="Category" value={category} onChange={setCategory} options={[{ value: "all", label: "All categories" }, ...Object.keys(CATEGORIES).map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))]} />
      <ExpenseChoice id="filter-member" label="Member" value={member} onChange={setMember} options={[{ value: "all", label: "All members" }, ...data.members.map((m) => ({ value: m.id, label: m.name }))]} />
    </div>
    <div className="grid gap-3">
      {!expenses.length && <div className="grid justify-items-center gap-2 border-y py-12 text-sm text-muted-foreground"><Receipt className="size-7" /><p>{data.expenses.length ? "No expenses match these filters." : "No expenses yet."}</p></div>}
      {expenses.map((expense) => {
        const Icon = CATEGORIES[expense.category as keyof typeof CATEGORIES] ?? CircleDot;
        return <Card key={expense.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 p-4 max-sm:gap-2">
          <span className="grid size-9 place-items-center rounded-md bg-accent text-accent-foreground"><Icon className="size-4" /></span>
          <div className="min-w-0"><p className="break-words font-semibold">{expense.title}</p><p className="mt-1 break-words text-xs text-muted-foreground">{name(expense.paid_by_member_id)} paid · {fmtDate(expense.expense_date)}</p><p className="mt-1 break-words text-xs text-muted-foreground">Split among {expense.splits.map((split) => name(split.member_id)).join(", ")}</p><div className="mt-2 flex flex-wrap gap-1.5"><Badge variant="secondary" className="capitalize">{expense.category}</Badge>{expense.split_type === "exact" && <Badge variant="outline">Exact amounts</Badge>}{expense.is_upfront_fixed && <Badge variant="outline">Upfront / Fixed Cost</Badge>}</div></div>
          <div className="flex flex-col items-end gap-1"><span className="text-sm font-bold tabular-nums sm:text-base">{formatMoney(expense.amount_paise, currency)}</span><Button size="icon" variant="ghost" aria-label={`Delete ${expense.title}`} title={isClosed ? "Trip closed" : "Delete expense"} disabled={isClosed} onClick={() => { if (!isClosed) setDeleting(expense.id); }}><Trash2 className="size-4" /></Button></div>
        </Card>;
      })}
    </div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-lg p-5"><DialogHeader className="text-left"><DialogTitle className="tracking-normal">Add Expense</DialogTitle><DialogDescription className="sr-only">New shared trip expense</DialogDescription></DialogHeader>{open && <ExpenseForm key={props.me?.id ?? "guest"} {...props} close={() => setOpen(false)} />}</DialogContent></Dialog>
    <AlertDialog open={deleting !== null} onOpenChange={(value) => { if (!value && !busy) setDeleting(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>Delete expense?</AlertDialogTitle><AlertDialogDescription>This removes the expense and its shares from everyone's balances.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={remove}>{busy ? <Loader2 className="animate-spin" /> : <Trash2 />}Delete expense</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </section>;
}
