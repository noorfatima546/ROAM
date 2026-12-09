import Link from "next/link";
import TripCard from "@/components/TripCard";
import { TRIPS, REMINDERS } from "@/lib/data";

export default function Overview() {
  const rome = TRIPS[0];
  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">ROAM · A plan, not a reservation</p>
        <h1 className="page-title mt-1">Good morning, Noor</h1>
        <p className="text-roam-muted mt-1">Rome is 5 weeks away — your day-by-day plan is nearly ready.</p>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card p-5"><p className="eyebrow">Rome budget</p><p className="text-2xl font-semibold text-roam-navy mt-2">€312 <span className="text-base font-normal text-roam-muted">of €800</span></p><div className="h-2 bg-slate-100 rounded-full mt-3"><div className="h-2 bg-roam-accent rounded-full" style={{ width: "39%" }} /></div><Link href="/budget" className="text-sm text-roam-accent font-medium inline-block mt-3">View budget →</Link></div>
        <div className="card p-5"><p className="eyebrow">Next reminder</p><p className="font-semibold mt-2">Book Pantheon entry tickets</p><p className="text-sm text-roam-muted">Rome with Sara · overdue</p><Link href="/reminders" className="text-sm text-roam-accent font-medium inline-block mt-3">See reminders →</Link></div>
        <div className="card p-5"><p className="eyebrow">AI draft</p><p className="font-semibold mt-2">Kyoto, 7 days — ready to review</p><p className="text-sm text-roam-muted">ROAM AI asked your preferences first, then drafted the plan.</p><Link href="/trips/new" className="text-sm text-roam-accent font-medium inline-block mt-3">Review the draft →</Link></div>
      </div>
      <div className="flex items-center justify-between"><h2 className="section-title">Your trips</h2><Link href="/trips" className="text-sm text-roam-accent font-medium">View all →</Link></div>
      <div className="grid md:grid-cols-3 gap-4">{TRIPS.slice(0, 3).map((t) => <TripCard key={t.id} trip={t} />)}</div>
      <div className="card p-5 flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="font-semibold">Plan a new trip with ROAM AI</h3><p className="text-sm text-roam-muted">Tell ROAM where &amp; when — it asks your preferences first, then suggests places and a day-by-day plan.</p></div>
        <Link href="/trips/new" className="btn-primary">Create trip</Link>
      </div>
      <p className="text-xs text-roam-muted">Showing saved data — connect the ROAM API (NEXT_PUBLIC_API_URL) for live trips.</p>
    </div>
  );
}
