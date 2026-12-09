"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import TripCard from "@/components/TripCard";
import { TRIPS, coverFor, safeCover, type Trip } from "@/lib/data";
import { getTrips, deleteTrip, ensureDemoSession, ApiError } from "@/lib/api";

// Backend trips use { id, title, city, country, startDate, endDate, coverUrl, budgetTotalEur, members[] }.
// Map them onto the TripCard shape; fall back to seed data when the API is down.
function mapLiveTrip(t: any): Trip {
  const days = Math.max(1, Math.round((new Date(t.endDate).getTime() - new Date(t.startDate).getTime()) / 86400000) + 1);
  return {
    id: t.id, title: t.title, city: t.city, country: t.country || "",
    startDate: t.startDate, endDate: t.endDate, days,
    budgetTotal: t.budgetTotalEur ?? 0, budgetSpent: 0, budgetEstimated: 0,
    cover: safeCover(t.coverUrl, t.city),
    travellers: (t.members || []).map((m: any) => m.name || "Noor"),
    status: "Planning",
  };
}

export default function MyTrips() {
  // Start EMPTY, not with the seed trips: starting with TRIPS flashed the
  // 5 seed trips (Rome first) on every load, then flipped to the live list
  // (6 trips incl. Marrakech) — the "alternating trips" Noor saw live.
  // Seed data is only shown after the API is confirmed unreachable.
  const [trips, setTrips] = useState<Trip[]>([]);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) throw new Error("ROAM API is unreachable.");
        const list = await getTrips();
        if (list?.length) { setTrips(list.map(mapLiveTrip)); setLive(true); }
        else { setTrips(TRIPS); }
      } catch { setTrips(TRIPS); }
      setLoading(false);
    })();
  }, []);
  async function onDelete(id: string) {
    setTrips(trips.filter((x) => x.id !== id));
    setNotice("Trip deleted.");
    if (live) {
      try { await deleteTrip(id); } catch (e) { setNotice(e instanceof ApiError ? `Delete failed on the server: ${e.message}` : "Delete failed on the server."); }
    }
  }
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3"><div><h1 className="page-title">My Trips</h1><p className="text-roam-muted mt-1">{loading ? "Loading your trips…" : `${trips.length} trips · day-by-day plans, shared budgets, people & access.${live ? "" : " (Showing saved data — start the API for live trips.)"}`}</p></div><Link href="/trips/new" className="btn-primary">+ Create trip</Link></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      {loading ? (
        <div className="card p-8 text-center text-roam-muted">Loading your trips…</div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trips.map((t) => <TripCard key={t.id} trip={t} onDelete={onDelete} />)}
        </div>
      )}
      {!loading && !trips.length && <div className="card p-8 text-center text-roam-muted">No trips yet. <Link href="/trips/new" className="text-sm text-roam-accent font-medium">Create your first trip →</Link></div>}
    </div>
  );
}
