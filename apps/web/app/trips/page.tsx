"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import TripCard from "@/components/TripCard";
import { type Trip } from "@/lib/data";
import { mapLiveTrip } from "@/lib/mappers";
import { getTrips, getBudget, deleteTrip, ensureDemoSession, ApiError } from "@/lib/api";

// Backend trips use { id, title, city, country, startDate, endDate, coverUrl, budgetTotalEur, members[] }.
// Map them onto the TripCard shape. Budget spent comes from the budget
// endpoint (the trips list carries no budget) — never a placeholder 0
// when the API has a real number.

export default function MyTrips() {
  // Start EMPTY and stay empty when signed out or the API is down — never
  // show seed trips that aren't the user's.
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) throw new Error("Sign in to see your trips.");
        const list = await getTrips();
        const mapped = (list || []).map(mapLiveTrip);
        setTrips(mapped);
        // Real budget spent per trip, from the budget endpoint.
        const budgets = await Promise.allSettled(mapped.map((t) => getBudget(t.id)));
        setTrips((cur) => cur.map((t, i) => {
          const b = budgets[i].status === "fulfilled" ? budgets[i].value.budget : null;
          return b ? { ...t, budgetSpent: b.spent ?? 0, budgetEstimated: b.estimated ?? 0, budgetTotal: b.total ?? t.budgetTotal } : t;
        }));
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Couldn't load your trips.");
      } finally { setLoading(false); }
    })();
  }, []);
  async function onDelete(id: string) {
    setError("");
    const target = trips.find((x) => x.id === id);
    try {
      await deleteTrip(id);
      // Only remove the card after the API confirms the delete.
      setTrips(trips.filter((x) => x.id !== id));
      setNotice(`“${target?.title ?? "Trip"}” deleted.`);
    } catch (e) {
      setError(e instanceof ApiError ? `Couldn't delete — ${e.message}` : "Couldn't delete — try again.");
    }
  }
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3"><div><h1 className="page-title">My Trips</h1><p className="text-roam-muted mt-1">{loading ? "Loading your trips…" : `${trips.length} trips · day-by-day plans, shared budgets, people & access.`}</p></div><Link href="/trips/new" className="btn-primary">+ Create trip</Link></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      {error && <div className="card p-4 text-sm bg-red-50 border-red-200 text-red-700">{error}</div>}
      {loading ? (
        <div className="card p-8 text-center text-roam-muted">Loading your trips…</div>
      ) : loadError ? (
        <div className="card p-8 text-center">
          <h2 className="section-title">No trips to show</h2>
          <p className="text-roam-muted mt-2">{loadError}</p>
          <div className="flex gap-2 justify-center mt-4"><Link href="/login" className="btn-primary">Sign in</Link><button className="btn-ghost" onClick={() => window.location.reload()}>Try again</button></div>
        </div>
      ) : trips.length ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {trips.map((t) => <TripCard key={t.id} trip={t} onDelete={onDelete} />)}
        </div>
      ) : (
        <div className="card p-8 text-center">
          <h2 className="section-title">No trips yet</h2>
          <p className="text-roam-muted mt-2">Plan your first trip — ROAM asks your preferences first, then drafts the day-by-day plan.</p>
          <Link href="/trips/new" className="btn-primary inline-block mt-4">Create a trip</Link>
        </div>
      )}
    </div>
  );
}
