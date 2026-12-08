import { createFileRoute, Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Route as RouteIcon, Receipt, Scale, PieChart, Lock } from "lucide-react";
import { getMe, loadTrip } from "@/lib/trip-api";
import { TripHeader } from "@/components/trip/TripHeader";
import { RouteTab } from "@/components/trip/RouteTab";
import { ExpensesTab } from "@/components/trip/ExpensesTab";
import { BalancesTab, SettlementTab } from "@/components/trip/BalancesTab";
import { Button } from "@/components/ui/button";
import { useExpensesRealtime } from "@/hooks/use-expenses-realtime";

export const tripQuery = (tripId: string) => queryOptions({ queryKey: ["trip", tripId], queryFn: () => loadTrip(tripId), refetchInterval: 5000 });

type Tab = "route" | "expenses" | "balances" | "settle";
const TABS: { id: Tab; label: string; icon: typeof RouteIcon }[] = [
  { id: "route", label: "Route", icon: RouteIcon },
  { id: "expenses", label: "Expenses", icon: Receipt },
  { id: "balances", label: "Balances", icon: Scale },
  { id: "settle", label: "Settlement & Analytics", icon: PieChart },
];

export const Route = createFileRoute("/trip/$tripId")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => (TABS.some((t) => t.id === s["tab"]) ? { tab: s["tab"] as Tab } : {}),
  ssr: false,
  loader: ({ context, params }) => context.queryClient.ensureQueryData(tripQuery(params.tripId)),
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `${loaderData.trip.name} · TripSplit` : "Trip · TripSplit" },
      { name: "description", content: "Shared trip route, expenses and settlement on TripSplit." },
      { property: "og:title", content: loaderData ? `${loaderData.trip.name} · TripSplit` : "TripSplit trip" },
      { property: "og:description", content: "Join this trip on TripSplit to plan and split expenses." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: TripPage,
  errorComponent: TripError,
  notFoundComponent: () => <div className="p-10 text-center">Trip not found. <Link to="/" className="text-primary underline">Go home</Link></div>,
});

function TripError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      <div><h1 className="text-xl font-bold">We couldn't open this trip</h1><p className="mt-2 text-sm text-muted-foreground">The link may be wrong, or the connection dropped.</p>
        <div className="mt-4 flex justify-center gap-2"><Button onClick={() => { router.invalidate(); reset(); }}>Try again</Button><Button variant="outline" asChild><Link to="/">Go home</Link></Button></div></div>
    </div>
  );
}

function TripPage() {
  const { tripId } = Route.useParams();
  const { tab = "route" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(tripQuery(tripId));
  const expensesLive = useExpensesRealtime(tripId);
  const [meId, setMeId] = useState<string | null>(null);

  useEffect(() => { setMeId(getMe(tripId)); }, [tripId]);

  const me = data.members.find((m) => m.id === meId) ?? data.members.find((m) => m.role === "admin") ?? null;
  const ctx = { data, me, refresh: () => qc.invalidateQueries({ queryKey: ["trip", tripId] }) };

  return (
    <div className="min-h-screen pb-24 sm:pb-10">
      <TripHeader {...ctx} onSwitch={setMeId} />
      {data.trip.status === "closed" && (
        <div role="status" className="border-b border-warning/40 bg-warning/15 text-foreground">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
            <div className="flex items-center gap-2 font-medium">
              <Lock className="size-4 shrink-0 text-warning" />
              <span>
                <strong>Trip Closed</strong> — Expenses are locked and cannot be added, edited, or deleted.
              </span>
            </div>
            {tab !== "settle" && (
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => navigate({ search: { tab: "settle" }, replace: true })}>
                View Settlement
              </Button>
            )}
          </div>
        </div>
      )}
      <nav className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:top-auto max-sm:border-t max-sm:border-b-0">
        <div className="mx-auto grid max-w-5xl grid-cols-4">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => navigate({ search: { tab: t.id }, replace: true })}
              className={`flex flex-col items-center gap-1 px-2 py-2.5 text-xs font-semibold sm:flex-row sm:justify-center sm:gap-2 sm:text-sm ${tab === t.id ? "text-primary sm:border-b-2 sm:border-primary" : "text-muted-foreground"}`}>
              <t.icon className="size-4" /><span className="truncate max-sm:max-w-full">{t.id === "settle" ? <><span className="sm:hidden">Settle</span><span className="max-sm:hidden">{t.label}</span></> : t.label}</span>
            </button>
          ))}
        </div>
      </nav>
      <main className="mx-auto max-w-5xl px-4 py-6">
        {tab === "route" && <RouteTab {...ctx} />}
        {tab === "expenses" && <ExpensesTab {...ctx} live={expensesLive} />}
        {tab === "balances" && <BalancesTab {...ctx} live={expensesLive} />}
        {tab === "settle" && <SettlementTab {...ctx} />}
      </main>
    </div>
  );
}
