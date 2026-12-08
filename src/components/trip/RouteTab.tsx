import { useState } from "react";
import { Car, Bus, TrainFront, Plane, Bike, Footprints, Plus, Trash2, Pencil, ChevronDown, MapPin, Flag, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { deleteStop, setTravelMode, type Stop } from "@/lib/trip-api";
import { orderedStops, TRAVEL_MODES, type TravelMode } from "@/lib/route-stops";
import { useRouteRealtime } from "@/hooks/use-route-realtime";
import { StopForm } from "./StopForm";
import { RouteMap } from "./RouteMap";
import { StopGuideButton } from "./StopGuide";
import { fmtDateTime, type TabProps } from "./types";

const ICONS = { car: Car, bus: Bus, train: TrainFront, flight: Plane, bike: Bike, walk: Footprints } as const;
type Editor = { stop: Stop | null; beforeId: string | null };

export function RouteTab({ data, refresh }: TabProps) {
  const [editing, setEditing] = useState<Editor | null>(null);
  const [deleting, setDeleting] = useState<Stop | null>(null);
  const [busy, setBusy] = useState(false);
  const live = useRouteRealtime(data.trip.id);
  const stops = orderedStops(data.stops);
  const last = stops.at(-1);
  const add = () => setEditing({ stop: null, beforeId: last?.city_name === data.trip.destination ? last.id : null });
  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    try { await deleteStop(data.trip.id, deleting.id); setDeleting(null); refresh(); toast.success("Stop removed"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not remove the stop"); }
    finally { setBusy(false); }
  }
  return (
    <section className="mx-auto max-w-3xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-bold">Route <span className="font-normal text-muted-foreground">· {stops.length} stops</span></h2>
          <p role="status" className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><span className={`size-1.5 rounded-full ${live ? "bg-success" : "bg-warning"}`} />{live ? "Live" : "Connecting…"}</p>
        </div>
        <Button size="sm" onClick={add}><Plus />Add Stop</Button>
      </div>
      {stops.length > 0 && <RouteMap stops={stops} />}
      <ol aria-label="Trip stops" className="relative">
        {stops.map((s, i) => {
          const next = stops[i + 1];
          const endpoint = i === 0 ? "Origin" : !next ? "Destination" : `Stop ${i}`;
          const Marker = i === 0 ? MapPin : !next ? Flag : null;
          return (
            <li key={s.id} className="relative pl-9 sm:pl-12">
              {next && <span aria-hidden className="absolute left-3.5 top-8 bottom-0 w-px bg-border sm:left-4" />}
              <span className={`absolute left-0 top-4 grid size-7 place-items-center rounded-full text-xs font-bold sm:size-8 ${Marker ? "bg-primary text-primary-foreground" : "border border-primary bg-background text-primary"}`}>{Marker ? <Marker className="size-4" /> : i}</span>
              <Card className="gap-0 rounded-lg p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0"><p className="mb-1 text-xs font-semibold text-primary">{endpoint}</p><h3 className="break-words text-base font-bold sm:text-lg">{s.city_name}</h3></div>
                  <div className="flex shrink-0 gap-0.5">
                    <Button size="icon" variant="ghost" title={`Edit ${s.city_name}`} aria-label={`Edit ${s.city_name}`} onClick={() => setEditing({ stop: s, beforeId: null })}><Pencil className="size-4" /></Button>
                    <Button size="icon" variant="ghost" title={`Delete ${s.city_name}`} aria-label={`Delete ${s.city_name}`} onClick={() => setDeleting(s)}><Trash2 className="size-4" /></Button>
                  </div>
                </div>
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-xs text-muted-foreground">Planned arrival</dt><dd className="mt-1 break-words font-medium">{fmtDateTime(s.arrival_datetime)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Planned departure</dt><dd className="mt-1 break-words font-medium">{fmtDateTime(s.departure_datetime)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Stay duration</dt><dd className="mt-1 break-words font-medium">{s.stay_duration || "—"}</dd></div>
                </dl>
                <div className="mt-4 border-t pt-3"><p className="text-xs text-muted-foreground">Notes</p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{s.notes || "—"}</p><StopGuideButton stop={s} /></div>
              </Card>
              {next && <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-5">
                <TravelConnector stop={s} next={next} tripId={data.trip.id} refresh={refresh} />
                <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground" onClick={() => setEditing({ stop: null, beforeId: next.id })}><Plus className="size-3.5" />Insert Stop Here</Button>
              </div>}
            </li>
          );
        })}
      </ol>
      <div className="mt-5 pl-9 sm:pl-12"><Button variant="outline" className="w-full border-dashed" onClick={add}><Plus />Add Stop</Button></div>
      {editing && <StopForm key={editing.stop?.id ?? editing.beforeId ?? "new"} stop={editing.stop} beforeId={editing.beforeId} tripId={data.trip.id} close={() => setEditing(null)} done={() => { setEditing(null); refresh(); }} />}
      <AlertDialog open={deleting !== null} onOpenChange={(open) => { if (!open && !busy) setDeleting(null); }}>
        <AlertDialogContent className="w-[calc(100%-2rem)] rounded-lg">
          <AlertDialogTitle>Delete {deleting?.city_name}?</AlertDialogTitle>
          <AlertDialogDescription>This stop will be removed from the shared route.</AlertDialogDescription>
          <AlertDialogFooter><AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel><Button variant="destructive" disabled={busy} onClick={remove}>{busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Trash2 />}Delete stop</Button></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function TravelConnector({ stop, next, tripId, refresh }: { stop: Stop; next: Stop; tripId: string; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const mode = TRAVEL_MODES.find(m => m.value === stop.travel_mode_to_next);
  const Icon = mode ? ICONS[mode.value] : MapPin;
  async function change(value: string) {
    const selected = TRAVEL_MODES.find(m => m.value === value);
    if (!selected || selected.value === stop.travel_mode_to_next || busy) return;
    setBusy(true);
    try { await setTravelMode(tripId, stop.id, selected.value as TravelMode); refresh(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not save travel mode"); }
    finally { setBusy(false); }
  }
  return <DropdownMenu>
    <DropdownMenuTrigger asChild><Button variant="outline" size="sm" disabled={busy} aria-label={`Travel mode from ${stop.city_name} to ${next.city_name}`} className="h-8 max-w-full rounded-full border-primary/20 bg-accent text-xs text-accent-foreground">{busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Icon className="size-3.5" />}<span className="truncate">{mode?.label ?? "Select travel mode"}</span><ChevronDown className="size-3" /></Button></DropdownMenuTrigger>
    <DropdownMenuContent align="start"><DropdownMenuRadioGroup value={mode?.value ?? ""} onValueChange={change}>{TRAVEL_MODES.map(m => { const ModeIcon = ICONS[m.value]; return <DropdownMenuRadioItem key={m.value} value={m.value}><ModeIcon />{m.label}</DropdownMenuRadioItem>; })}</DropdownMenuRadioGroup></DropdownMenuContent>
  </DropdownMenu>;
}
