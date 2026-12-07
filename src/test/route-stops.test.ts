import { describe, expect, it } from "vitest";
import { orderedStops, TRAVEL_MODES } from "@/lib/route-stops";
import type { Stop } from "@/lib/trip-api";

const stop = (id: string, order_index: number): Stop => ({ id, order_index, trip_id: "trip", city_name: id, arrival_datetime: null, departure_datetime: null, stay_duration: null, notes: null, travel_mode_to_next: null });
describe("route sequence", () => {
  it("renders origin, intermediate stops and destination in order_index order without changing the source", () => {
    const source = [stop("destination", 3), stop("inserted", 1), stop("origin", 0), stop("intermediate", 2)];
    expect(orderedStops(source).map(s => s.id)).toEqual(["origin", "inserted", "intermediate", "destination"]);
    expect(source.map(s => s.order_index)).toEqual([3, 1, 0, 2]);
  });
  it("supports exactly the six requested stored travel modes", () => {
    expect(TRAVEL_MODES.map(m => m.value)).toEqual(["car", "bus", "train", "flight", "bike", "walk"]);
  });
});