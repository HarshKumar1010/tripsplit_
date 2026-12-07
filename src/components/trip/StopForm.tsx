import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { saveStop, type Stop } from "@/lib/trip-api";
import { toLocalInput } from "./types";

export function StopForm({ stop, tripId, beforeId, done, close }: { stop: Stop | null; tripId: string; beforeId: string | null; done: () => void; close: () => void }) {
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "").trim();
    const dt = (k: string) => g(k) ? new Date(g(k)).toISOString() : null;
    setBusy(true);
    try {
      await saveStop({ ...(stop ? { id: stop.id } : {}), trip_id: tripId, city_name: g("city"), arrival_datetime: dt("arr"), departure_datetime: dt("dep"), stay_duration: g("stay") || null, notes: g("notes") || null, travel_mode_to_next: stop?.travel_mode_to_next ?? null }, beforeId);
      toast.success("Route saved");
      done();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the stop");
    } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) close(); }}>
      <DialogContent aria-describedby={undefined} className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg p-5 sm:p-6">
        <DialogTitle>{stop ? "Edit stop" : "New stop"}</DialogTitle>
        <form className="grid min-w-0 gap-4" onSubmit={submit}>
          <div className="grid gap-1.5"><Label htmlFor="city">Stop name</Label><Input id="city" name="city" required autoFocus defaultValue={stop?.city_name ?? ""} /></div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="grid min-w-0 gap-1.5"><Label htmlFor="arr">Planned arrival</Label><Input className="min-w-0 w-full" id="arr" name="arr" type="datetime-local" defaultValue={toLocalInput(stop?.arrival_datetime ?? null)} /></div>
            <div className="grid min-w-0 gap-1.5"><Label htmlFor="dep">Planned departure</Label><Input className="min-w-0 w-full" id="dep" name="dep" type="datetime-local" defaultValue={toLocalInput(stop?.departure_datetime ?? null)} /></div>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="stay">Stay duration</Label><Input id="stay" name="stay" placeholder="2 nights" defaultValue={stop?.stay_duration ?? ""} /></div>
          <div className="grid gap-1.5"><Label htmlFor="notes">Notes</Label><textarea id="notes" name="notes" rows={3} className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" defaultValue={stop?.notes ?? ""} /></div>
          <div className="flex justify-end gap-2"><Button type="button" variant="ghost" disabled={busy} onClick={close}>Cancel</Button><Button type="submit" disabled={busy}>{busy && <Loader2 className="animate-spin motion-reduce:animate-none" />}Save stop</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}