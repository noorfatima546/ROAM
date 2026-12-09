"use client";
import { useEffect, useState } from "react";
import PlaceCard from "@/components/PlaceCard";
import { PLACES, TRIPS, coverFor, type Place, type Trip } from "@/lib/data";
import { getPlaces, createPlace, addPlaceToItinerary, getTrips, ensureDemoSession, ApiError } from "@/lib/api";

// Live places use { id, name, city, category, address, cost, photoUrl } — no rating
// or tags on the backend, so those fall back to "New" / the category tag.
function cap(s?: string | null) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}
function mapLivePlace(p: any): Place {
  return {
    id: p.id, name: p.name, city: p.city, category: cap(p.category) || "Place",
    price: p.cost || "—", rating: 0, image: p.photoUrl || coverFor(p.city),
    address: p.address || undefined, cost: undefined, tags: [cap(p.category) || "Place"],
  };
}
function mapLiveTrip(t: any): Trip {
  const days = Math.max(1, Math.round((new Date(t.endDate).getTime() - new Date(t.startDate).getTime()) / 86400000) + 1);
  return {
    id: t.id, title: t.title, city: t.city, country: t.country || "",
    startDate: t.startDate, endDate: t.endDate, days,
    budgetTotal: t.budgetTotalEur ?? 0, budgetSpent: 0, budgetEstimated: 0,
    cover: t.coverUrl || coverFor(t.city),
    travellers: (t.members || []).map((m: any) => m.name || "Noor"),
    status: "Planning",
  };
}
function dateForDay(startDate: string, day: number) {
  const d = new Date(startDate);
  d.setDate(d.getDate() + day - 1);
  return d.toISOString().slice(0, 10);
}

const CATEGORIES = ["Sight", "Food", "Coffee", "Activity", "Transport", "Other"];

export default function SavedPlaces() {
  const [places, setPlaces] = useState<Place[]>(PLACES);
  const [trips, setTrips] = useState<Trip[]>(TRIPS);
  const [live, setLive] = useState(false);
  const [filter, setFilter] = useState("All");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", city: "", category: "Sight", address: "", cost: "", photoUrl: "" });

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) return;
        const [livePlaces, liveTrips] = await Promise.all([getPlaces(), getTrips()]);
        setPlaces(livePlaces.map(mapLivePlace));
        if (liveTrips?.length) setTrips(liveTrips.map(mapLiveTrip));
        setLive(true);
      } catch { /* API down — keep seed data */ }
    })();
  }, []);

  const cities = ["All", ...Array.from(new Set(places.map((p) => p.city)))];
  const shown = filter === "All" ? places : places.filter((p) => p.city === filter);

  async function onAddPlace() {
    if (!form.name.trim() || !form.city.trim()) {
      setNotice("Name and city are required.");
      return;
    }
    const body = {
      name: form.name.trim(), city: form.city.trim(),
      category: form.category.toLowerCase(),
      address: form.address.trim() || undefined,
      cost: form.cost.trim() || undefined,
      photoUrl: form.photoUrl.trim() || undefined,
    };
    if (!live) {
      setPlaces([{ id: `p${Date.now()}`, name: body.name, city: body.city, category: form.category, price: body.cost || "—", rating: 0, image: body.photoUrl || coverFor(body.city), address: body.address, tags: [form.category] }, ...places]);
      setForm({ name: "", city: "", category: "Sight", address: "", cost: "", photoUrl: "" });
      setShowForm(false);
      setNotice("Saved locally — start the API to save it to Saved Places.");
      return;
    }
    try {
      const saved = await createPlace(body);
      setPlaces([mapLivePlace(saved), ...places]);
      setForm({ name: "", city: "", category: "Sight", address: "", cost: "", photoUrl: "" });
      setShowForm(false);
      setNotice(`“${saved.name}” saved to Saved Places.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't save: ${e.message}` : "Couldn't save.");
    }
  }

  async function onAddToItinerary(place: Place, tripId: string, day: number, time: string) {
    const trip = trips.find((t) => t.id === tripId) || trips[0];
    if (!live) {
      setNotice(`Added “${place.name}” to Day ${day} of ${trip.title} locally — start the API to save it.`);
      return;
    }
    try {
      await addPlaceToItinerary(place.id, { tripId, date: dateForDay(trip.startDate, day), time });
      setNotice(`Added “${place.name}” to Day ${day} · ${time} of ${trip.title}.`);
    } catch (e) {
      throw new Error(e instanceof ApiError ? e.message : "Couldn't add to the itinerary.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="text-3xl font-bold">Saved Places</h1><p className="text-roam-muted mt-1">Every place you saved — with a photo, and one tap to add it to an itinerary.{live ? "" : " (Showing saved data — start the API for live places.)"}</p></div>
        <button className="btn-primary" onClick={() => setShowForm(!showForm)}>{showForm ? "Close" : "+ Add a place"}</button>
      </div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      {showForm && (
        <div className="card p-5 space-y-3">
          <h2 className="font-semibold">Add a saved place</h2>
          <div className="grid md:grid-cols-2 gap-3">
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Place name" />
            <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="City" />
            <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
            <input className="input" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="Cost, e.g. €5" />
            <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address" />
            <input className="input" value={form.photoUrl} onChange={(e) => setForm({ ...form, photoUrl: e.target.value })} placeholder="Photo URL (optional)" />
          </div>
          <button className="btn-primary" onClick={onAddPlace}>Save place</button>
        </div>
      )}
      <div className="flex gap-2 flex-wrap">{cities.map((c) => <button key={c} onClick={() => setFilter(c)} className={filter === c ? "btn-primary !py-2" : "btn-ghost"}>{c}</button>)}</div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">{shown.map((p) => <PlaceCard key={p.id} place={p} trips={trips} onAddToItinerary={onAddToItinerary} />)}</div>
      {!shown.length && <div className="card p-8 text-center text-roam-muted">No saved places here yet — save some from your Travel Inbox.</div>}
    </div>
  );
}
