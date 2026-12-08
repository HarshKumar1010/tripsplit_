import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Sparkles, Loader2, Clock, Landmark, Soup } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { getStopGuide } from "@/lib/stop-guide.functions";
import type { Stop } from "@/lib/trip-api";

export function StopGuideButton({ stop }: { stop: Stop }) {
  const [open, setOpen] = useState(false);
  const fetchGuide = useServerFn(getStopGuide);
  const guide = useMutation({ mutationFn: () => fetchGuide({ data: { tripId: stop.trip_id, stopId: stop.id } }) });
  const show = () => { setOpen(true); if (!guide.data?.guide && !guide.isPending) guide.mutate(); };
  const result = guide.data;
  return <>
    <Button size="sm" variant="outline" className="mt-3 h-8 text-xs" onClick={show}><Sparkles className="size-3.5" />AI Stop Guide</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-lg">
        <DialogHeader className="text-left"><DialogTitle>{stop.city_name} guide</DialogTitle><DialogDescription>AI suggestions — check timings before you go.</DialogDescription></DialogHeader>
        {guide.isPending && <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin motion-reduce:animate-none" />Planning your stop…</p>}
        {(guide.isError || result?.error) && <div className="grid gap-3 py-2 text-sm"><p className="text-destructive">{result?.error ?? "Couldn't reach the guide. Check your connection."}</p><Button size="sm" variant="outline" onClick={() => guide.mutate()}>Try again</Button></div>}
        {result?.guide && <div className="grid gap-5 text-sm">
          <section><h3 className="mb-1 flex items-center gap-2 font-semibold"><Clock className="size-4 text-primary" />Estimated travel time</h3><p>{result.guide.travel_time}</p></section>
          <section><h3 className="mb-2 flex items-center gap-2 font-semibold"><Landmark className="size-4 text-primary" />Top 3 places</h3><ol className="grid gap-2">{result.guide.places.map((p, i) => <li key={p.name}><span className="font-medium">{i + 1}. {p.name}</span><p className="text-muted-foreground">{p.why}</p></li>)}</ol></section>
          <section><h3 className="mb-2 flex items-center gap-2 font-semibold"><Soup className="size-4 text-primary" />Local food</h3><ul className="grid gap-2">{result.guide.foods.map((f) => <li key={f.name}><span className="font-medium">{f.name}</span><p className="text-muted-foreground">{f.why}</p></li>)}</ul></section>
        </div>}
      </DialogContent>
    </Dialog>
  </>;
}
