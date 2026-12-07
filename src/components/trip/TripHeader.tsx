import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, Plane, Users, UserPlus, LogOut, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { addMember, markLeft, setMe, setTripStatus } from "@/lib/trip-api";
import { attempt, fmtDate, fmtDateTime, type TabProps } from "./types";

export function TripHeader({ data, me, refresh, onSwitch }: TabProps & { onSwitch: (id: string) => void }) {
  const { trip, members } = data;
  const isAdmin = me?.role === "admin";
  const copy = async () => {
    const url = `${window.location.origin}/?code=${trip.join_code}`;
    await navigator.clipboard.writeText(`Join "${trip.name}" on TripSplit: ${url} (code ${trip.join_code})`);
    toast.success("Invite link & code copied");
  };
  return (
    <header className="text-secondary-foreground" style={{ background: "var(--gradient-hero)" }}>
      <div className="mx-auto max-w-5xl px-4 pb-6 pt-4">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-2 text-sm font-extrabold"><span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground"><Plane className="size-3.5" /></span>TripSplit</Link>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="me">Viewing as</label>
            <select id="me" value={me?.id ?? ""} onChange={(e) => { setMe(trip.id, e.target.value); onSwitch(e.target.value); }}
              className="h-8 max-w-36 rounded-md border border-secondary-foreground/20 bg-secondary px-2 text-xs">
              {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.role === "admin" ? " (admin)" : ""}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Badge className={trip.status === "active" ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}>{trip.status === "active" ? "Active" : "Closed"}</Badge>
              <span className="text-xs opacity-75">{fmtDate(trip.start_date)} – {fmtDate(trip.end_date)} · {trip.base_currency}</span>
            </div>
            <h1 className="mt-2 truncate text-2xl font-extrabold tracking-tight sm:text-3xl">{trip.name}</h1>
            <p className="text-sm opacity-75">{trip.origin} → {trip.destination}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="sm" onClick={copy}><Copy /> <span className="font-mono">{trip.join_code}</span></Button>
            <MembersSheet data={data} me={me} refresh={refresh} isAdmin={isAdmin} />
          </div>
        </div>
      </div>
    </header>
  );
}

function MembersSheet({ data, refresh, isAdmin }: TabProps & { isAdmin: boolean }) {
  const [name, setName] = useState("");
  const [joined, setJoined] = useState(() => new Date().toISOString().slice(0, 16));
  const [leaving, setLeaving] = useState<string | null>(null);
  const [leftAt, setLeftAt] = useState(() => new Date().toISOString().slice(0, 16));
  return (
    <Sheet>
      <SheetTrigger asChild><Button size="sm" variant="secondary" className="border border-secondary-foreground/20"><Users /> {data.members.length}</Button></SheetTrigger>
      <SheetContent className="overflow-y-auto">
        <SheetHeader><SheetTitle>Members</SheetTitle></SheetHeader>
        <div className="grid gap-2 px-4">
          {data.members.map((m) => (
            <div key={m.id} className="rounded-lg border p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{m.name} {m.role === "admin" && <Badge variant="outline" className="ml-1">Admin</Badge>}</p>
                  <p className="text-xs text-muted-foreground">Joined {fmtDateTime(m.joined_at)}{m.left_at ? ` · Left ${fmtDateTime(m.left_at)}` : ""}</p>
                </div>
                {isAdmin && m.role !== "admin" && (m.left_at
                  ? <Button size="sm" variant="ghost" onClick={() => attempt(() => markLeft(data.trip.id, m.id, null), `${m.name} is back on the trip`, refresh)}><Undo2 /> Rejoin</Button>
                  : <Button size="sm" variant="outline" onClick={() => setLeaving(leaving === m.id ? null : m.id)}><LogOut /> Left trip</Button>)}
              </div>
              {leaving === m.id && (
                <div className="mt-3 flex items-end gap-2">
                  <div className="grid flex-1 gap-1"><Label className="text-xs">Exit date & time</Label><Input type="datetime-local" value={leftAt} onChange={(e) => setLeftAt(e.target.value)} /></div>
                  <Button size="sm" variant="destructive" onClick={() => { setLeaving(null); attempt(() => markLeft(data.trip.id, m.id, leftAt), `${m.name} marked as left`, refresh); }}>Confirm</Button>
                </div>
              )}
            </div>
          ))}
          {!isAdmin && <p className="text-xs text-muted-foreground">Only the admin can mark members as left.</p>}
          {isAdmin && (
            <form className="mt-4 grid gap-2 rounded-lg bg-muted p-3" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; attempt(() => addMember(data.trip.id, name.trim(), joined), `${name} added`, refresh); setName(""); }}>
              <p className="text-sm font-semibold">Add a member</p>
              <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
              <Input type="datetime-local" value={joined} onChange={(e) => setJoined(e.target.value)} aria-label="Joined at" />
              <Button size="sm" type="submit"><UserPlus /> Add</Button>
            </form>
          )}
          {isAdmin && (
            <Button className="mt-4" variant="outline" onClick={() => attempt(() => setTripStatus(data.trip.id, data.trip.status === "active" ? "closed" : "active"), "Trip status updated", refresh)}>
              {data.trip.status === "active" ? "Close trip" : "Reopen trip"}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
