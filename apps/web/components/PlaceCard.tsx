"use client";
import { useState } from "react";
import Link from "next/link";
import type { Place, Trip } from "@/lib/data";

// onAddToItinerary persists the place into a trip's day plan (POST /places/:id/add-to-itinerary)
// and resolves on success, so the card can show the confirmation + day-plan link.
export function AddToItineraryModal({ place, trips, open, onClose, onAddToItinerary }: {
  place: Place;
  trips: Trip[];
  open: boolean;
  onClose: () => void;
  onAddToItinerary: (place: Place, tripId: string, day: number, time: string) => Promise<void>;
}) {
  const list = trips;
  const [tripId, setTripId] = useState("");
  const [day, setDay] = useState(1);
  const [time, setTime] = useState("10:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!open) return null;
  const trip = list.find((t) => t.id === tripId) || list[0];
  if (!trip) {
    return (
      <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true">
        <div className="bg-white rounded-[20px] shadow-card max-w-md w-full p-6">
          <h3 className="text-lg font-semibold">Add to itinerary</h3>
          <p className="text-sm text-roam-muted mt-1">{place.name} · {place.city}</p>
          <p className="text-sm text-roam-muted mt-4">You don&apos;t have any trips yet — create one first, then add this place to a day plan.</p>
          <div className="flex justify-end gap-2 mt-6"><button className="btn-ghost" onClick={onClose}>Cancel</button><Link href="/trips/new" className="btn-primary">Create a trip</Link></div>
        </div>
      </div>
    );
  }
  // tripId starts empty — the select shows the first trip, so the add call
  // must use the trip actually shown, not the empty state.
  const effectiveTripId = trip.id;
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-[20px] shadow-card max-w-md w-full p-6">
        <h3 className="text-lg font-semibold">Add to itinerary</h3>
        <p className="text-sm text-roam-muted mt-1">{place.name} · {place.city}</p>
        <label className="label mt-4">Trip</label>
        <select className="input" value={effectiveTripId} onChange={(e) => { setTripId(e.target.value); setDay(1); }}>{list.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <div><label className="label">Day</label><select className="input" value={day} onChange={(e) => setDay(Number(e.target.value))}>{Array.from({ length: trip.days }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Day {d}</option>)}</select></div>
          <div><label className="label">Time</label><input type="time" className="input" value={time} onChange={(e) => setTime(e.target.value)} /></div>
        </div>
        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
        <div className="flex justify-end gap-2 mt-6"><button className="btn-ghost" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await onAddToItinerary(place, effectiveTripId, day, time); onClose(); } catch (e) { setError(e instanceof Error ? e.message : "Couldn't add to the itinerary."); } finally { setBusy(false); } }}>{busy ? "Adding…" : `Add to Day ${day} · ${time}`}</button></div>
      </div>
    </div>
  );
}

export default function PlaceCard({ place, trips, onAddToItinerary }: {
  place: Place;
  trips: Trip[];
  onAddToItinerary: (place: Place, tripId: string, day: number, time: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<{ day: number; time: string; tripId: string } | null>(null);
  return (
    <div className="card overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={place.image} alt={place.name} className="w-full h-36 object-cover" />
      <div className="p-4">
        <div className="flex justify-between gap-2"><h3 className="font-semibold min-w-0 truncate">{place.name}</h3>{place.rating > 0 ? <span className="text-sm shrink-0">★ {place.rating}</span> : <span className="text-xs text-roam-muted shrink-0">New</span>}</div>
        <p className="text-sm text-roam-muted">{place.city} · {place.category} · {place.price}</p>
        {place.address && <p className="text-xs text-roam-muted mt-1">{place.address}</p>}
        <div className="flex flex-wrap gap-1.5 mt-2">{place.tags.map((t) => <span key={t} className="pill">{t}</span>)}</div>
        <button className="btn-accent w-full mt-4" onClick={() => setOpen(true)}>Add to itinerary</button>
        {added && <p className="text-xs text-emerald-700 mt-2">✓ Added to Day {added.day} · {added.time} — <Link href={`/trips/${added.tripId}`} className="font-medium underline">Open the day plan →</Link></p>}
      </div>
      <AddToItineraryModal
        place={place}
        trips={trips}
        open={open}
        onClose={() => setOpen(false)}
        onAddToItinerary={async (p, tripId, day, time) => {
          await onAddToItinerary(p, tripId, day, time);
          setAdded({ day, time, tripId });
        }}
      />
    </div>
  );
}
