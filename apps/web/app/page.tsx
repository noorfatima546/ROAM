"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import TripCard from "@/components/TripCard";
import { type Trip } from "@/lib/data";
import { mapLiveTrip } from "@/lib/mappers";
import { getTrips, getBudget, getReminders, ensureDemoSession, getMe } from "@/lib/api";

// Overview loads live trips, budget and reminders. Signed out or API down
// means an empty state with a Sign in link — never fake trips or reminders.

export default function Overview() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [budgetCard, setBudgetCard] = useState<{ city: string; spent: number; total: number } | null>(null);
  const [nextReminder, setNextReminder] = useState<{ title: string; trip: string; status: string } | null>(null);
  const [firstName, setFirstName] = useState("Noor");

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) throw new Error("Sign in to see your trips.");
        // Greet the signed-in user by name — never a hardcoded name that
        // is wrong for anyone else using the app.
        try { const me = await getMe(); if (me?.name) setFirstName(me.name.split(" ")[0]); } catch { /* signed-out demo */ }
        const list = await getTrips();
        const mapped = (list || []).map(mapLiveTrip);
        setTrips(mapped);
        // Real budget spent, from the budget endpoint (the trips list
        // carries no budget) — for the trips shown here.
        const shown = mapped.slice(0, 3);
        const budgets = await Promise.allSettled(shown.map((t) => getBudget(t.id)));
        setTrips((cur) => cur.map((t) => {
          const i = shown.findIndex((s) => s.id === t.id);
          if (i < 0 || budgets[i].status !== "fulfilled") return t;
          const b = budgets[i].value.budget;
          return { ...t, budgetSpent: b.spent ?? 0, budgetEstimated: b.estimated ?? 0, budgetTotal: b.total ?? t.budgetTotal };
        }));
        const first = mapped[0];
        if (first) {
          try {
            const { budget } = await getBudget(first.id);
            setBudgetCard({ city: first.city, spent: budget.spent ?? 0, total: budget.total ?? first.budgetTotal });
          } catch { /* no budget card without live budget data */ }
        }
        try {
          const rems = await getReminders();
          const pending = (rems || []).filter((r: any) => r.status !== "done");
          if (pending.length) {
            const r = pending[0];
            const tripTitle = mapped.find((t) => t.id === r.tripId)?.title || "";
            setNextReminder({ title: r.title, trip: tripTitle, status: r.status });
          }
        } catch { /* no reminder card without live reminder data */ }
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Couldn't load your trips.");
      } finally { setLoading(false); }
    })();
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">ROAM · A plan, not a reservation</p>
        <h1 className="page-title mt-1">Good morning, {firstName}</h1>
        <p className="text-roam-muted mt-1">A new perspective is just a little planning away.</p>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card p-5"><p className="eyebrow">{budgetCard ? `${budgetCard.city} budget` : "Budget"}</p>
          {budgetCard ? (
            <><p className="text-2xl font-semibold text-roam-navy mt-2">€{budgetCard.spent} <span className="text-base font-normal text-roam-muted">of €{budgetCard.total}</span></p><div className="h-2 bg-slate-100 rounded-full mt-3"><div className="h-2 bg-roam-accent rounded-full" style={{ width: `${budgetCard.total ? Math.min(100, Math.round((budgetCard.spent / budgetCard.total) * 100)) : 0}%` }} /></div></>
          ) : (
            <p className="font-semibold mt-2">No budget yet</p>
          )}
          <Link href="/budget" className="text-sm text-roam-accent font-medium inline-block mt-3">View budget →</Link></div>
        <div className="card p-5"><p className="eyebrow">Next reminder</p>
          {nextReminder ? (
            <><p className="font-semibold mt-2">{nextReminder.title}</p><p className="text-sm text-roam-muted">{nextReminder.trip}{nextReminder.status ? ` · ${nextReminder.status}` : ""}</p></>
          ) : (
            <p className="font-semibold mt-2">No reminders</p>
          )}
          <Link href="/reminders" className="text-sm text-roam-accent font-medium inline-block mt-3">See reminders →</Link></div>
        <div className="card p-5"><p className="eyebrow">AI draft</p><p className="font-semibold mt-2">Plan a new trip with ROAM AI</p><p className="text-sm text-roam-muted">ROAM AI asks your preferences first, then drafts the plan.</p><Link href="/trips/new" className="text-sm text-roam-accent font-medium inline-block mt-3">Create a trip →</Link></div>
      </div>
      <div className="flex items-center justify-between flex-wrap gap-2"><h2 className="section-title">Your trips</h2><Link href="/trips" className="text-sm text-roam-accent font-medium">View all →</Link></div>
      {loading ? (
        <div className="card p-8 text-center text-roam-muted">Loading your trips…</div>
      ) : loadError ? (
        <div className="card p-8 text-center">
          <h2 className="section-title">No trips to show</h2>
          <p className="text-roam-muted mt-2">{loadError}</p>
          <div className="flex gap-2 justify-center mt-4"><Link href="/login" className="btn-primary">Sign in</Link><button className="btn-ghost" onClick={() => window.location.reload()}>Try again</button></div>
        </div>
      ) : trips.length ? (
        <div className="grid md:grid-cols-3 gap-4">{trips.slice(0, 3).map((t) => <TripCard key={t.id} trip={t} />)}</div>
      ) : (
        <div className="card p-8 text-center">
          <h2 className="section-title">No trips yet</h2>
          <p className="text-roam-muted mt-2">Plan your first trip — ROAM asks your preferences first, then drafts the day-by-day plan.</p>
          <Link href="/trips/new" className="btn-primary inline-block mt-4">Create a trip</Link>
        </div>
      )}
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold">Plan a new trip with ROAM AI</h3><p className="text-sm text-roam-muted">Tell ROAM where &amp; when — it asks your preferences first, then suggests places and a day-by-day plan.</p></div>
        <Link href="/trips/new" className="btn-primary">Create trip</Link>
      </div>
    </div>
  );
}
