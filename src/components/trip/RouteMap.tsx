import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { MapPinOff } from "lucide-react";
import { geocode, type LatLng } from "@/lib/geocode";
import type { Stop } from "@/lib/trip-api";

export function RouteMap({ stops }: { stops: Stop[] }) {
  const el = useRef<HTMLDivElement>(null);
  const [points, setPoints] = useState<{ stop: Stop; ll: LatLng | null }[] | null>(null);
  const names = stops.map((s) => s.city_name).join("|");

  useEffect(() => {
    let alive = true;
    void Promise.all(stops.map(async (stop) => ({ stop, ll: await geocode(stop.city_name) }))).then((p) => { if (alive) setPoints(p); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names]);

  const found = points?.filter((p): p is { stop: Stop; ll: LatLng } => p.ll !== null) ?? [];
  useEffect(() => {
    if (!el.current || !found.length) return;
    let map: import("leaflet").Map | null = null;
    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !el.current) return;
      const color = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim() || "#059669";
      map = L.map(el.current, { scrollWheelZoom: false, attributionControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors" }).addTo(map);
      L.polyline(found.map((p) => p.ll), { color, weight: 3, dashArray: "6 6" }).addTo(map);
      found.forEach((p, i) => L.circleMarker(p.ll, { radius: 8, color: "#fff", weight: 2, fillColor: color, fillOpacity: 1 }).bindTooltip(`${i + 1}. ${p.stop.city_name}`, { permanent: found.length <= 6, direction: "top", offset: [0, -8] }).addTo(map!));
      if (found.length === 1 && found[0]) map.setView(found[0].ll, 9); else map.fitBounds(L.latLngBounds(found.map((p) => p.ll)), { padding: [30, 30] });
    });
    return () => { cancelled = true; map?.remove(); };
  }, [points]);

  const missing = points?.filter((p) => !p.ll).map((p) => p.stop.city_name) ?? [];
  return <div className="mb-6 overflow-hidden rounded-lg border bg-muted">
    {points && !found.length
      ? <div className="grid h-48 place-items-center p-4 text-center text-sm text-muted-foreground"><div><MapPinOff className="mx-auto mb-2 size-6" />Map preview unavailable right now. Your route list below is unaffected.</div></div>
      : <div ref={el} role="img" aria-label="Map of trip stops" className="relative z-0 h-56 sm:h-72">{!points && <p className="grid h-full place-items-center text-sm text-muted-foreground">Loading map…</p>}</div>}
    {missing.length > 0 && found.length > 0 && <p className="border-t bg-background px-3 py-2 text-xs text-muted-foreground">Couldn't place on map: {missing.join(", ")}</p>}
  </div>;
}
