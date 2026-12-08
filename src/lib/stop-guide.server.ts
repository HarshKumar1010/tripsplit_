import { createClient } from "@supabase/supabase-js";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";

export type StopGuide = { travel_time: string; places: { name: string; why: string }[]; foods: { name: string; why: string }[] };
export type GuideResult = { guide: StopGuide; error?: never } | { guide?: never; error: string };

const item = { type: "object", additionalProperties: false, required: ["name", "why"], properties: { name: { type: "string" }, why: { type: "string" } } } as const;
const schema = {
  type: "object", additionalProperties: false, required: ["travel_time", "places", "foods"],
  properties: { travel_time: { type: "string" }, places: { type: "array", items: item }, foods: { type: "array", items: item } },
} as const;

/** Reads the stop through the trip-link scope, so only holders of a valid trip link can request a guide. */
export async function buildStopGuide(tripId: string, stopId: string): Promise<GuideResult> {
  const url = process.env["SUPABASE_URL"], key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return { error: "Guide is unavailable right now." };
  const db = createClient(url, key, { auth: { persistSession: false }, global: { headers: { "x-trip-id": tripId } } });
  const { data: stops } = await db.from("stops").select("id, city_name, travel_mode_to_next, order_index").eq("trip_id", tripId).order("order_index");
  const i = stops?.findIndex((s) => s.id === stopId) ?? -1;
  const stop = stops?.[i];
  if (!stop) return { error: "Stop not found." };
  const prev = stops?.[i - 1];
  const leg = prev ? `The traveller arrives from ${prev.city_name} by ${prev.travel_mode_to_next ?? "road"}.` : "This is the trip's starting point; estimate travel time to the next stop instead.";
  const next = stops?.[i + 1];
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6-astra",
      instructions: "You are a concise travel guide. Give realistic estimates. Keep each 'why' under 18 words.",
      input: `City: ${stop.city_name}. ${leg}${next && !prev ? ` Next stop: ${next.city_name} by ${stop.travel_mode_to_next ?? "road"}.` : ""} Return the estimated travel time for that leg (e.g. "≈ 4–5 h by car, 280 km"), exactly 3 top places to visit, and exactly 3 local food specialties.`,
      text: { format: { type: "json_schema", name: "stop_guide", schema, strict: true } },
    });
    let text = "";
    for await (const ev of stream) if (ev.type === "response.output_text.delta") text += ev.delta;
    const guide = JSON.parse(text) as StopGuide;
    return { guide: { travel_time: guide.travel_time, places: guide.places.slice(0, 3), foods: guide.foods.slice(0, 3) } };
  } catch (e) {
    if (e instanceof GatewayError) {
      console.error("stop guide gateway error", e.code, e.httpStatus);
      if (e.httpStatus === 429) return { error: "The guide is busy. Try again in a minute." };
      if (e.httpStatus === 402) return { error: "AI credits have run out for this app." };
    } else console.error("stop guide error", e);
    return { error: "Couldn't load the guide. Please try again." };
  }
}
