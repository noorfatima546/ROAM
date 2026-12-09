"use client";
import Link from "next/link";
import { useState } from "react";
import type { Trip } from "@/lib/data";
import ConfirmDialog from "./ConfirmDialog";

export default function TripCard({ trip, onDelete }: { trip: Trip; onDelete?: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [menu, setMenu] = useState(false);
  const pct = trip.budgetTotal ? Math.round((trip.budgetSpent / trip.budgetTotal) * 100) : 0;
  return (
    <div className="card overflow-hidden">
      <Link href={`/trips/${trip.id}`} className="block relative h-40">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={trip.cover} alt={`${trip.city} — ${trip.title}`} className="w-full h-full object-cover" />
        <span className="absolute top-3 left-3 pill !bg-white/90">{trip.status}</span>
      </Link>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/trips/${trip.id}`} className="min-w-0">
            <h3 className="font-semibold text-roam-navy">{trip.title}</h3>
            <p className="text-sm text-roam-muted">{trip.city}, {trip.country} · {trip.days} days · {trip.startDate} – {trip.endDate}</p>
          </Link>
          <div className="relative shrink-0">
            <button aria-label="Trip options" onClick={() => setMenu(!menu)} className="btn-ghost !px-3 !py-1">…</button>
            {menu && (
              <div className="absolute right-0 mt-2 w-44 bg-white rounded-2xl shadow-card border border-slate-100 p-1 z-20">
                <Link href={`/trips/${trip.id}`} className="block px-3 py-2 text-sm rounded-xl hover:bg-slate-50" onClick={() => setMenu(false)}>Open trip</Link>
                <Link href="/bookings" className="block px-3 py-2 text-sm rounded-xl hover:bg-slate-50" onClick={() => setMenu(false)}>Find stays &amp; flights</Link>
                <button className="block w-full text-left px-3 py-2 text-sm text-red-600 rounded-xl hover:bg-red-50" onClick={() => { setMenu(false); setConfirm(true); }}>Delete trip</button>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 mt-3">
          {trip.travellers.map((t) => (<span key={t} className="w-7 h-7 rounded-full bg-[#EEF2F7] text-roam-navy text-xs font-semibold flex items-center justify-center">{t[0]}</span>))}
          <span className="text-xs text-roam-muted ml-1">{trip.travellers.join(" & ")}</span>
        </div>
        <div className="mt-3">
          <div className="flex justify-between text-xs text-roam-muted"><span>€{trip.budgetSpent} of €{trip.budgetTotal} spent</span><span>{pct}%</span></div>
          <div className="h-2 bg-slate-100 rounded-full mt-1"><div className="h-2 bg-roam-accent rounded-full" style={{ width: `${Math.min(100, pct)}%` }} /></div>
        </div>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={() => { setConfirm(false); onDelete?.(trip.id); }} title="Delete this trip?" body="This will remove its itinerary, saved places, budget, reminders and workspace — this can't be undone." confirmLabel="Delete trip" />
    </div>
  );
}
