/** Browser-only geocoding: localStorage cache → known-city table → Nominatim (1 req/s). Failures return null, never throw. */
export type LatLng = [number, number];
const KNOWN: Record<string, LatLng> = {
  delhi: [28.6139, 77.209], "new delhi": [28.6139, 77.209], jaipur: [26.9124, 75.7873], pushkar: [26.4897, 74.5511], udaipur: [24.5854, 73.7125],
  jodhpur: [26.2389, 73.0243], jaisalmer: [26.9157, 70.9083], ajmer: [26.4499, 74.6399], agra: [27.1767, 78.0081], mumbai: [19.076, 72.8777],
  goa: [15.2993, 74.124], bangalore: [12.9716, 77.5946], bengaluru: [12.9716, 77.5946], chennai: [13.0827, 80.2707], kolkata: [22.5726, 88.3639],
  hyderabad: [17.385, 78.4867], pune: [18.5204, 73.8567], manali: [32.2432, 77.1892], shimla: [31.1048, 77.1734], rishikesh: [30.0869, 78.2676],
  varanasi: [25.3176, 82.9739], amritsar: [31.634, 74.8723], kochi: [9.9312, 76.2673], mysore: [12.2958, 76.6394], leh: [34.1526, 77.5771],
};
const key = (city: string) => `tripsplit:geo:${city.trim().toLowerCase()}`;
let queue: Promise<unknown> = Promise.resolve();

export async function geocode(city: string): Promise<LatLng | null> {
  const norm = city.trim().toLowerCase();
  try { const c = localStorage.getItem(key(city)); if (c) return JSON.parse(c) as LatLng; } catch { /* storage unavailable */ }
  const known = KNOWN[norm];
  if (known) return known;
  const run = queue.then(async () => {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(city)}`, { headers: { Accept: "application/json" } });
      if (!r.ok) return null;
      const j = (await r.json()) as { lat: string; lon: string }[];
      const hit = j[0];
      if (!hit) return null;
      const ll: LatLng = [Number(hit.lat), Number(hit.lon)];
      try { localStorage.setItem(key(city), JSON.stringify(ll)); } catch { /* ignore */ }
      return ll;
    } catch { return null; }
    finally { await new Promise((res) => setTimeout(res, 1100)); }
  });
  queue = run;
  return run;
}
