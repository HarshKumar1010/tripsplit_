import { useState } from "react";
import { Car, Bus, TrainFront, Plane, Bike, Footprints, Plus, Trash2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { deleteStop, saveStop, type Stop } from "@/lib/trip-api";
import { attempt, fmtDateTime, toLocalInput, type TabProps } from "./types";

const MODES = { car: Car, bus: Bus, train: TrainFront, flight: Plane, bike: Bike, walk: Footprints } as const;

export function RouteTab({ data, refresh }: TabProps) {
  const [editing, setEditing] = useState<Stop | "new" | null>(null);
  const stops = data.stops;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">Route · {stops.length} stops</h2>
          <Button size="sm" onClick={() => setEditing("new")}><Plus /> Add stop</Button></div>
        <ol className="relative">
          {stops.map((s, i) => {
            const Icon = s.travel_mode_to_next ? MODES[s.travel_mode_to_next as keyof typeof MODES] : null;
            return (
              <li key={s.id} className="relative pl-10 pb-2">
                {i < stops.length - 1 && <span className="absolute left-[15px] top-8 bottom-0 w-0.5 bg-border" />}
                <span className="absolute left-0 top-1 grid size-8 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                <Card className="p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-base font-bold">{s.city_name}</p>
                      <p className="text-xs text-muted-foreground">{s.arrival_datetime ? `Arrive ${fmtDateTime(s.arrival_datetime)}` : "Start"}{s.departure_datetime ? ` · Depart ${fmtDateTime(s.departure_datetime)}` : ""}{s.stay_duration ? ` · ${s.stay_duration}` : ""}</p>
                      {s.notes && <p className="mt-1.5 text-sm">{s.notes}</p>}
                    </div>
                    <div className="flex">
                      <Button size="icon" variant="ghost" aria-label="Edit stop" onClick={() => setEditing(s)}><Pencil /></Button>
                      <Button size="icon" variant="ghost" aria-label="Delete stop" onClick={() => attempt(() => deleteStop(data.trip.id, s.id), "Stop removed", refresh)}><Trash2 /></Button>
                    </div>
                  </div>
                </Card>
                {Icon && <p className="my-2 flex items-center gap-1.5 text-xs font-medium capitalize text-accent-foreground"><Icon className="size-3.5" /> by {s.travel_mode_to_next}</p>}
              </li>
            );
          })}
        </ol>
      </div>
      {editing && <StopForm key={editing === "new" ? "new" : editing.id} stop={editing === "new" ? null : editing} tripId={data.trip.id} nextIndex={stops.length} done={() => { setEditing(null); refresh(); }} />}
    </div>
  );
}

function StopForm({ stop, tripId, nextIndex, done }: { stop: Stop | null; tripId: string; nextIndex: number; done: () => void }) {
  return (
    <Card className="h-fit p-4 lg:sticky lg:top-16">
      <h3 className="mb-3 font-bold">{stop ? "Edit stop" : "New stop"}</h3>
      <form className="grid gap-3" onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? "").trim();
        const dt = (k: string) => (g(k) ? new Date(g(k)).toISOString() : null);
        attempt(() => saveStop({ ...(stop ? { id: stop.id } : {}), trip_id: tripId, order_index: stop ? stop.order_index : nextIndex, city_name: g("city"), arrival_datetime: dt("arr"), departure_datetime: dt("dep"), stay_duration: g("stay") || null, notes: g("notes") || null, travel_mode_to_next: g("mode") || null }), "Route saved", done);
      }}>
        <div className="grid gap-1"><Label htmlFor="city">City</Label><Input id="city" name="city" required defaultValue={stop?.city_name ?? ""} /></div>
        <div className="grid grid-cols-2 gap-2">
          <div className="grid gap-1"><Label htmlFor="arr">Arrival</Label><Input id="arr" name="arr" type="datetime-local" defaultValue={toLocalInput(stop?.arrival_datetime ?? null)} /></div>
          <div className="grid gap-1"><Label htmlFor="dep">Departure</Label><Input id="dep" name="dep" type="datetime-local" defaultValue={toLocalInput(stop?.departure_datetime ?? null)} /></div>
        </div>
        <div className="grid gap-1"><Label htmlFor="stay">Stay</Label><Input id="stay" name="stay" placeholder="2 nights" defaultValue={stop?.stay_duration ?? ""} /></div>
        <div className="grid gap-1"><Label htmlFor="mode">Travel to next stop</Label>
          <select id="mode" name="mode" defaultValue={stop?.travel_mode_to_next ?? ""} className="h-9 rounded-md border border-input bg-background px-3 text-sm">
            <option value="">— none —</option>{Object.keys(MODES).map((m) => <option key={m} value={m}>{m}</option>)}
          </select></div>
        <div className="grid gap-1"><Label htmlFor="notes">Notes</Label><Input id="notes" name="notes" defaultValue={stop?.notes ?? ""} /></div>
        <div className="flex gap-2"><Button type="submit">Save</Button><Button type="button" variant="ghost" onClick={done}>Cancel</Button></div>
      </form>
    </Card>
  );
}
