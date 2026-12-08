import { formatMoney } from "./money";
import { formatSettlementCsv, formatSettlementSummary, type TripAnalyticsReport } from "./settlementEngine";
import type { TripData } from "./trip-api";

const memberNamesOf = (data: TripData): Record<string, string> =>
  Object.fromEntries(data.members.map((m) => [m.id, m.name]));

export function whatsappSummary(data: TripData, r: TripAnalyticsReport): string {
  return formatSettlementSummary({
    tripName: data.trip.name,
    currency: data.trip.base_currency,
    report: r,
    memberNames: memberNamesOf(data),
    formatAmount: formatMoney,
  });
}

export function csvReport(data: TripData, r: TripAnalyticsReport): string {
  return formatSettlementCsv({
    tripName: data.trip.name,
    currency: data.trip.base_currency,
    report: r,
    expenses: data.expenses,
    memberNames: memberNamesOf(data),
  });
}
