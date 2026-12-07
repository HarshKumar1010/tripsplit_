import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Plane, Users, Sparkles, MapPin, Wallet, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createDemoTrip, createTrip, joinTrip } from "@/lib/trip-api";

export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): { code?: string } => (typeof s["code"] === "string" ? { code: s["code"] } : {}),
  head: () => ({
    meta: [
      { title: "TripSplit — Plan group trips & split expenses fairly" },
      { name: "description", content: "Plan your route together, log shared expenses and settle up with the fewest payments. No sign-up needed." },
      { property: "og:title", content: "TripSplit — Plan group trips & split expenses fairly" },
      { property: "og:description", content: "Plan your route together, log shared expenses and settle up with the fewest payments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const today = () => new Date().toISOString().slice(0, 10);

function Landing() {
  const { code } = Route.useSearch();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<string | null>(null);
  const go = (tripId: string) => navigate({ to: "/trip/$tripId", params: { tripId } });

  async function run(key: string, fn: () => Promise<string>) {
    setBusy(key);
    try { go(await fn()); } catch (e) { toast.error(e instanceof Error ? e.message : "Something went wrong"); setBusy(null); }
  }

  function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? "").trim();
    if (g("end_date") < g("start_date")) { toast.error("End date must be after start date"); return; }
    run("create", () => createTrip({ name: g("name"), origin: g("origin"), destination: g("destination"), start_date: g("start_date"), end_date: g("end_date"), base_currency: g("base_currency") || "INR", your_name: g("your_name") }));
  }
  function onJoin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run("join", () => joinTrip(String(f.get("code")), String(f.get("name")).trim(), String(f.get("join_date"))));
  }

  return (
    <main className="min-h-screen">
      <section className="relative overflow-hidden text-secondary-foreground" style={{ background: "var(--gradient-hero)" }}>
        <div className="mx-auto max-w-6xl px-5 pb-28 pt-8">
          <div className="flex items-center gap-2 font-extrabold tracking-tight text-lg">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground"><Plane className="size-4" /></span>
            TripSplit
          </div>
          <div className="mt-14 max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-secondary-foreground/20 px-3 py-1 text-xs font-medium">
              <Sparkles className="size-3.5" /> No sign-up. Share a code, start planning.
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-6xl">Plan the road.<br />Split it to the paisa.</h1>
            <p className="mt-5 max-w-xl text-base opacity-80 sm:text-lg">Build your route together, log every shared bill, and settle up with the fewest payments — even when friends join late or leave early.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" onClick={() => run("demo", createDemoTrip)} disabled={busy !== null}>
                {busy === "demo" ? <Loader2 className="animate-spin" /> : <Sparkles />} Try Pre-Filled Demo Trip (Rajasthan)
              </Button>
            </div>
          </div>
          <div className="mt-12 grid max-w-2xl grid-cols-3 gap-4 text-sm opacity-90">
            {[[MapPin, "Shared route"], [Wallet, "Exact splits"], [Users, "Late joiners handled"]].map(([I, t]) => {
              const Icon = I as typeof MapPin;
              return <div key={t as string} className="flex items-center gap-2"><Icon className="size-4 shrink-0 text-primary" />{t as string}</div>;
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto -mt-16 max-w-xl px-5 pb-20">
        <Card className="p-5 sm:p-6" style={{ boxShadow: "var(--shadow-card)" }}>
          <Tabs defaultValue={code ? "join" : "create"}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="create">Create a New Trip</TabsTrigger>
              <TabsTrigger value="join">Join Existing Trip</TabsTrigger>
            </TabsList>
            <TabsContent value="create">
              <form onSubmit={onCreate} className="mt-4 grid gap-4">
                <Field label="Trip name" name="name" placeholder="Goa Monsoon Escape" />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Origin" name="origin" placeholder="Mumbai" />
                  <Field label="Destination" name="destination" placeholder="Goa" />
                  <Field label="Start date" name="start_date" type="date" defaultValue={today()} />
                  <Field label="End date" name="end_date" type="date" defaultValue={today()} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor="base_currency">Base currency</Label>
                    <select id="base_currency" name="base_currency" defaultValue="INR" className="h-9 rounded-md border border-input bg-background px-3 text-sm">
                      {["INR", "USD", "EUR", "GBP", "AED", "SGD", "THB"].map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <Field label="Your name" name="your_name" placeholder="Aman" />
                </div>
                <Button type="submit" size="lg" disabled={busy !== null}>{busy === "create" ? <Loader2 className="animate-spin" /> : null} Create trip <ArrowRight /></Button>
              </form>
            </TabsContent>
            <TabsContent value="join">
              <form onSubmit={onJoin} className="mt-4 grid gap-4">
                <Field label="Join code" name="code" placeholder="AB3XK9" defaultValue={code ?? ""} maxLength={6} className="font-mono uppercase tracking-[0.3em]" />
                <Field label="Your name" name="name" placeholder="Neha" />
                <Field label="Joining from" name="join_date" type="date" defaultValue={today()} />
                <p className="-mt-2 text-xs text-muted-foreground">You'll only share costs from this date onward.</p>
                <Button type="submit" size="lg" disabled={busy !== null}>{busy === "join" ? <Loader2 className="animate-spin" /> : null} Join trip <ArrowRight /></Button>
              </form>
            </TabsContent>
          </Tabs>
        </Card>
      </section>
    </main>
  );
}

function Field({ label, name, className, ...rest }: { label: string; name: string } & React.ComponentProps<"input">) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} required className={className} {...rest} />
    </div>
  );
}
