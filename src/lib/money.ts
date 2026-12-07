export { toPaise, membersPresentAt, equalSplit, computeBalances, settle } from "./settlementEngine";
export type { Member, Split, Expense, Transfer } from "./settlementEngine";

export function formatMoney(paise: number, currency = "INR"): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency", currency, minimumFractionDigits: 2,
  }).format(paise / 100);
}

export function genJoinCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let k = 0; k < 6; k++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
