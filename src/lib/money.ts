export type Member = { id: string; name: string; joined_at: string; left_at: string | null; role: string; is_active: boolean };
export type Split = { member_id: string; share_paise: number };
export type Expense = {
  id: string; title: string; amount_paise: number; category: string; expense_date: string;
  paid_by_member_id: string; split_type: string; is_upfront_fixed: boolean; splits: Split[];
};

export function formatMoney(paise: number, currency = "INR"): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency", currency, minimumFractionDigits: 2,
  }).format(paise / 100);
}

export function toPaise(input: string): number {
  const n = Number(input);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

/** Members present on the given date (joined on/before, not yet left). */
export function membersPresentAt(members: Member[], at: string): Member[] {
  const t = new Date(at).getTime();
  return members.filter((m) => new Date(m.joined_at).getTime() <= t && (!m.left_at || new Date(m.left_at).getTime() > t));
}

/** Split exactly into integer paise; remainder paise go to the first members. */
export function equalSplit(amount: number, memberIds: string[]): Split[] {
  if (memberIds.length === 0) return [];
  const base = Math.floor(amount / memberIds.length);
  let rem = amount - base * memberIds.length;
  return memberIds.map((id) => {
    const extra = rem > 0 ? 1 : 0;
    rem -= extra;
    return { member_id: id, share_paise: base + extra };
  });
}

/** Net balance per member: positive = is owed, negative = owes. */
export function computeBalances(members: Member[], expenses: Expense[]) {
  const map = new Map<string, { paid: number; share: number }>();
  for (const m of members) map.set(m.id, { paid: 0, share: 0 });
  for (const e of expenses) {
    const p = map.get(e.paid_by_member_id);
    if (p) p.paid += e.amount_paise;
    for (const s of e.splits) {
      const r = map.get(s.member_id);
      if (r) r.share += s.share_paise;
    }
  }
  return members.map((m) => {
    const r = map.get(m.id) ?? { paid: 0, share: 0 };
    return { member: m, paid: r.paid, share: r.share, net: r.paid - r.share };
  });
}

export type Transfer = { from: string; to: string; amount: number };

/** Greedy min-transfer settlement: largest debtor pays largest creditor. */
export function settle(nets: { id: string; net: number }[]): Transfer[] {
  const cred = nets.filter((n) => n.net > 0).map((n) => ({ ...n }));
  const debt = nets.filter((n) => n.net < 0).map((n) => ({ id: n.id, net: -n.net }));
  const out: Transfer[] = [];
  cred.sort((a, b) => b.net - a.net);
  debt.sort((a, b) => b.net - a.net);
  let i = 0, j = 0;
  while (i < debt.length && j < cred.length) {
    const d = debt[i]!, c = cred[j]!;
    const amt = Math.min(d.net, c.net);
    if (amt > 0) out.push({ from: d.id, to: c.id, amount: amt });
    d.net -= amt; c.net -= amt;
    if (d.net === 0) i++;
    if (c.net === 0) j++;
  }
  return out;
}

export function genJoinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let k = 0; k < 6; k++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
