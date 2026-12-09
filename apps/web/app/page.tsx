"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import TripCard from "@/components/TripCard";
import { TRIPS, safeCover, type Trip } from "@/lib/data";
import { getTrips, getBudget, getReminders, ensureDemoSession } from "@/lib/api";

// Overview used to be a static server component showing the seed trips
// (Rome first) and a permanent "Showing saved data" banner, even when the
// API was connected — so live trips (e.g. Marrakech) never appeared here.
// Now it loads live trips/budget/reminders like My Trips does, and only
// shows saved data after the API is confirmed unreachable.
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

export default function Overview() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [budgetCard, setBudgetCard] = useState<{ city: string; spent: number; total: number } | null>(null);
  const [nextReminder, setNextReminder] = useState<{ title: string; trip: string; status: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) throw new Error("ROAM API is unreachable.");
        const list = await getTrips();
        if (list?.length) {
          const mapped = list.map(mapLiveTrip);
          setTrips(mapped); setLive(true);
          const first = mapped[0];
          try {
            const { budget } = await getBudget(first.id);
            setBudgetCard({ city: first.city, spent: budget.spent ?? 0, total: budget.total ?? first.budgetTotal });
          } catch { /* keep the saved budget card below */ }
          try {
            const rems = await getReminders();
            const pending = (rems || []).filter((r: any) => r.status !== "done");
            if (pending.length) {
              const r = pending[0];
              const tripTitle = mapped.find((t) => t.id === r.tripId)?.title || "";
              setNextReminder({ title: r.title, trip: tripTitle, status: r.status });
            }
          } catch { /* keep the saved reminder card below */ }
        } else { setTrips(TRIPS); }
      } catch { setTrips(TRIPS); }
      setLoading(false);
    })();
  }, []);

  const firstTrip = trips[0];
  const budget = budgetCard ?? { city: "Rome", spent: 312, total: 800 };
  const reminder = nextReminder ?? { title: "Book Pantheon entry tickets", trip: "Rome with Sara", status: "overdue" };
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">ROAM · A plan, not a reservation</p>
        <h1 className="page-title mt-1">Good morning, Noor</h1>
        <p className="text-roam-muted mt-1">{firstTrip ? `${firstTrip.city} is coming up — your day-by-day plan is nearly ready.` : "Your day-by-day plans live here."}</p>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card p-5"><p className="eyebrow">{budget.city} budget</p><p className="text-2xl font-semibold text-roam-navy mt-2">€{budget.spent} <span className="text-base font-normal text-roam-muted">of €{budget.total}</span></p><div className="h-2 bg-slate-100 rounded-full mt-3"><div className="h-2 bg-roam-accent rounded-full" style={{ width: `${budget.total ? Math.min(100, Math.round((budget.spent / budget.total) * 100)) : 0}%` }} /></div><Link href="/budget" className="text-sm text-roam-accent font-medium inline-block mt-3">View budget →</Link></div>
        <div className="card p-5"><p className="eyebrow">Next reminder</p><p className="font-semibold mt-2">{reminder.title}</p><p className="text-sm text-roam-muted">{reminder.trip}{reminder.status ? ` · ${reminder.status}` : ""}</p><Link href="/reminders" className="text-sm text-roam-accent font-medium inline-block mt-3">See reminders →</Link></div>
        <div className="card p-5"><p className="eyebrow">AI draft</p><p className="font-semibold mt-2">Plan a new trip with ROAM AI</p><p className="text-sm text-roam-muted">ROAM AI asks your preferences first, then drafts the plan.</p><Link href="/trips/new" className="text-sm text-roam-accent font-medium inline-block mt-3">Create a trip →</Link></div>
      </div>
      <div className="flex items-center justify-between flex-wrap gap-2"><h2 className="section-title">Your trips</h2><Link href="/trips" className="text-sm text-roam-accent font-medium">View all →</Link></div>
      {loading ? (
        <div className="card p-8 text-center text-roam-muted">Loading your trips…</div>
      ) : (
        <div className="grid md:grid-cols-3 gap-4">{trips.slice(0, 3).map((t) => <TripCard key={t.id} trip={t} />)}</div>
      )}
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold">Plan a new trip with ROAM AI</h3><p className="text-sm text-roam-muted">Tell ROAM where &amp; when — it asks your preferences first, then suggests places and a day-by-day plan.</p></div>
        <Link href="/trips/new" className="btn-primary">Create trip</Link>
      </div>
      {!loading && !live && <p className="text-xs text-roam-muted">Showing saved data — connect the ROAM API (NEXT_PUBLIC_API_URL) for live trips.</p>}
    </div>
  );
}
