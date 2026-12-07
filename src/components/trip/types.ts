import type { Member } from "@/lib/money";
import type { TripData } from "@/lib/trip-api";
export type TabProps = { data: TripData; me: Member | null; refresh: () => void };
export const fmtDate = (s: string | null) => (s ? new Date(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—");
export const fmtDateTime = (s: string | null) => (s ? new Date(s).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "—");
/** ISO -> value for <input type="datetime-local"> in local time */
export const toLocalInput = (s: string | null) => { if (!s) return ""; const d = new Date(s); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export async function attempt(fn: () => Promise<unknown>, ok: string, refresh: () => void) {
  const { toast } = await import("sonner");
  try { await fn(); toast.success(ok); refresh(); } catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong"); }
}
