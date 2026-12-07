import type { Stop } from "./trip-api";

export const TRAVEL_MODES = [
  { value: "car", label: "Car/Cab" },
  { value: "bus", label: "Bus" },
  { value: "train", label: "Train" },
  { value: "flight", label: "Flight" },
  { value: "bike", label: "Bike/Two-Wheeler" },
  { value: "walk", label: "Walking" },
] as const;

export type TravelMode = typeof TRAVEL_MODES[number]["value"];
export function orderedStops(stops: Stop[]) {
  return [...stops].sort((a, b) => a.order_index - b.order_index || a.id.localeCompare(b.id));
}