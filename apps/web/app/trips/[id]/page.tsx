"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import DayTimeline from "@/components/DayTimeline";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Donut, Bars } from "@/components/BudgetCharts";
import { TRIPS, ITINERARY, coverFor, type Trip, type ItineraryEntry } from "@/lib/data";
import { getTrip, getItinerary, addItinerary, deleteItineraryEntry, deleteTrip, ensureDemoSession } from "@/lib/api";

// Backend itinerary entries use { date, time, title, place, durationMin, costEur, category }.
// Map them onto the UI shape (day = offset from the trip start date).
function mapLiveEntry(e: any, startDate: string): ItineraryEntry {
  const day = Math.max(1, Math.round((new Date(e.date).getTime() - new Date(startDate).getTime()) / 86400000) + 1);
  return { id: e.id, day, time: e.time, title: e.title, kind: e.category || "Stop", durationMin: e.durationMin, cost: e.costEur, notes: e.notes, place: e.place };
}
function dateForDay(startDate: string, day: number) {
  const d = new Date(startDate); d.setDate(d.getDate() + day - 1);
  return d.toISOString().slice(0, 10);
}

export default function TripWorkspace() {
  const params = useParams();
  const id = String(params.id);
  const seedTrip = TRIPS.find((t) => t.id === id) || TRIPS[0];
  const [trip, setTrip] = useState<Trip>(seedTrip);
  const [entries, setEntries] = useState<ItineraryEntry[]>(ITINERARY[seedTrip.id] || ITINERARY.rome);
  const [live, setLive] = useState(false);
  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) return;
        const t = await getTrip(id);
        const liveEntries = await getItinerary(id);
        const days = Math.max(1, Math.round((new Date(t.endDate).getTime() - new Date(t.startDate).getTime()) / 86400000) + 1);
        setTrip({ id: t.id, title: t.title, city: t.city, country: t.country || "", startDate: t.startDate, endDate: t.endDate, days, budgetTotal: t.budgetTotalEur ?? 0, budgetSpent: 0, budgetEstimated: 0, cover: t.coverUrl || coverFor(t.city), travellers: (t.members || []).map((m: any) => m.name || "Noor"), status: "Planning" });
        setEntries(liveEntries.map((e: any) => mapLiveEntry(e, t.startDate)));
        setLive(true);
      } catch { /* API down or seed id — keep seed data */ }
    })();
  }, [id]);
  const [day, setDay] = useState(1);
  const [view, setView] = useState<"day" | "all">("day");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("10:00");
  const [cover, setCover] = useState(trip.cover);
  const [people, setPeople] = useState([
    { name: "Sara", role: "Partner", access: "Editor" },
    { name: "Noor Fatima", role: "Owner", access: "Editor" },
  ]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Friend");
  const [inviteAccess, setInviteAccess] = useState("Editor");
  const [notice, setNotice] = useState("");
  const [votes, setVotes] = useState<Record<string, number>>({ "Trastevere food walk": 2, "Sunset at Janiculum": 1, "Day trip to Tivoli": 0 });
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState([{ author: "Sara", text: "Pantheon at 10am works — can we do gelato right after?", time: "Yesterday" }]);

  const days = Array.from({ length: trip.days }, (_, i) => i + 1);
  if (deleted) return (<div className="card p-8 text-center"><h1 className="text-2xl font-bold">Trip deleted</h1><p className="text-roam-muted mt-2">“{trip.title}” and its itinerary, saved places, budget, reminders and workspace were removed.</p><Link href="/trips" className="btn-primary inline-block mt-4">Back to My Trips</Link></div>);

  const addEntry = async () => {
    if (!newTitle.trim()) return;
    const entry: ItineraryEntry = { id: `n${Date.now()}`, day, time: newTime, title: newTitle, kind: "Stop", durationMin: 60, cost: 0 };
    setEntries([...entries, entry]);
    setNewTitle(""); setNotice(`Added “${newTitle}” to Day ${day} at ${newTime}.`);
    if (live) {
      try {
        const saved = await addItinerary(trip.id, { date: dateForDay(trip.startDate, day), time: newTime, title: newTitle, durationMin: 60, costEur: 0, category: "sightseeing" });
        setEntries((cur) => cur.map((x) => x.id === entry.id ? mapLiveEntry(saved, trip.startDate) : x));
      } catch { setNotice("Added locally — couldn't save to the API yet."); }
    }
  };
  const removeEntry = async (e: ItineraryEntry) => {
    setEntries(entries.filter((x) => x.id !== e.id));
    if (live && e.id.length > 6) { try { await deleteItineraryEntry(e.id); } catch { /* already removed locally */ } }
  };

  return (
    <div className="space-y-6">
      <div className="card overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={cover} alt={`${trip.city} cover`} className="w-full h-48 object-cover" />
        <div className="p-6 flex flex-wrap justify-between gap-3">
          <div><h1 className="text-3xl font-bold">{trip.title}</h1><p className="text-roam-muted mt-1">{trip.city}, {trip.country} · {trip.startDate} – {trip.endDate} · {trip.days} days · {trip.travellers.join(" & ")}</p></div>
          <div className="flex gap-2"><Link href="/bookings" className="btn-ghost">Find stays &amp; flights</Link><Link href="/budget" className="btn-ghost">Budget €{trip.budgetSpent}/€{trip.budgetTotal}</Link></div>
        </div>
      </div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}

      {/* DAY-BY-DAY FIRST */}
      <section>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-xl font-semibold">Day-by-day itinerary</h2>
          <div className="flex gap-2"><button className={view === "day" ? "btn-primary !py-2" : "btn-ghost"} onClick={() => setView("day")}>One day</button><button className={view === "all" ? "btn-primary !py-2" : "btn-ghost"} onClick={() => setView("all")}>All days at a glance</button></div>
        </div>
        <div className="flex gap-2 mt-4 flex-wrap">
          {days.map((d) => <button key={d} onClick={() => { setDay(d); setView("day"); }} className={day === d && view === "day" ? "btn-primary !py-2 !px-4" : "btn-ghost !py-2 !px-4"}>Day {d}</button>)}
        </div>
        {view === "day" ? (
          <div className="mt-5">
            <div className="flex justify-between items-center mb-4"><h3 className="font-semibold">Day {day} — {new Date(trip.startDate).toDateString() === "Invalid Date" ? "" : ""}hour by hour</h3><div className="flex gap-2"><button className="btn-ghost !py-1.5" disabled={day <= 1} onClick={() => setDay(day - 1)}>← Prev</button><button className="btn-ghost !py-1.5" disabled={day >= trip.days} onClick={() => setDay(day + 1)}>Next →</button></div></div>
            <DayTimeline entries={entries} day={day} onDelete={removeEntry} onEdit={(e) => { setNewTitle(e.title); setNewTime(e.time); removeEntry(e); }} />
            <div className="card p-4 mt-5 flex flex-wrap gap-2 items-end">
              <div className="flex-1 min-w-[200px]"><label className="label">Add a stop — Day {day}</label><input className="input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Gelato at Piazza Navona" /></div>
              <input type="time" className="input !w-auto" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
              <button className="btn-primary" onClick={addEntry}>Add entry</button>
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4 mt-5">
            {days.map((d) => (
              <div key={d} className="card p-5"><h3 className="font-semibold mb-3">Day {d}</h3>{entries.filter((e) => e.day === d).sort((a, b) => a.time.localeCompare(b.time)).map((e) => <p key={e.id} className="text-sm py-1 border-b border-slate-50 last:border-0"><strong>{e.time}</strong> — {e.title} <span className="text-roam-muted">· {e.kind}</span></p>) || null}{!entries.some((e) => e.day === d) && <p className="text-sm text-roam-muted">Nothing planned yet.</p>}</div>
            ))}
          </div>
        )}
      </section>

      {/* ALSO IN THIS TRIP */}
      <h2 className="text-xl font-semibold pt-2">Also in this trip</h2>
      <div className="grid md:grid-cols-2 gap-4">
        <section className="card p-5">
          <h3 className="font-semibold">People &amp; Access</h3><p className="text-sm text-roam-muted">Invite a friend or partner — Editor can change the plan, Viewer can only see it.</p>
          <div className="space-y-2 mt-3">{people.map((p) => (<div key={p.name} className="flex items-center justify-between text-sm"><span><strong>{p.name}</strong> <span className="text-roam-muted">· {p.role}</span></span><span className="flex items-center gap-2"><select className="input !w-auto !py-1.5 !px-2" value={p.access} onChange={(e) => setPeople(people.map((x) => x.name === p.name ? { ...x, access: e.target.value } : x))}><option>Editor</option><option>Viewer</option></select>{p.name !== "Noor Fatima" && <button className="text-red-600 text-xs" onClick={() => setPeople(people.filter((x) => x.name !== p.name))}>Remove</button>}</span></div>))}</div>
          <div className="flex gap-2 mt-4 flex-wrap"><input className="input !w-auto flex-1" placeholder="friend@email.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} /><select className="input !w-auto" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}><option>Friend</option><option>Partner</option><option>Family</option><option>Travel buddy</option></select><select className="input !w-auto" value={inviteAccess} onChange={(e) => setInviteAccess(e.target.value)}><option>Editor</option><option>Viewer</option></select><button className="btn-primary" onClick={() => { if (!inviteEmail.trim()) return; setPeople([...people, { name: inviteEmail, role: inviteRole, access: inviteAccess }]); setInviteEmail(""); setNotice(`Invite sent to ${inviteEmail} as ${inviteRole} (${inviteAccess}).`); }}>Invite</button></div>
          <p className="text-xs text-roam-muted mt-2">Sara is Editor / Partner on this Rome trip.</p>
        </section>

        <section className="card p-5">
          <h3 className="font-semibold">Local transport</h3><ul className="text-sm text-slate-600 space-y-2 mt-3 list-disc pl-5"><li>Metro A/B — €1.50 single, €7 day pass; buy at stations.</li><li>Tram 8 to Trastevere — every 10 min, runs to 00:30.</li><li>Walkable centre: most Day 1–2 stops are 5–15 min apart on foot.</li><li>Fiumicino → centre: Leonardo Express €14, ~32 min.</li></ul>
          <h3 className="font-semibold mt-5">Local activities — vote</h3>
          <div className="space-y-2 mt-2">{Object.entries(votes).map(([name, v]) => <div key={name} className="flex justify-between text-sm"><span>{name}</span><button className="btn-ghost !py-1 !px-3" onClick={() => setVotes({ ...votes, [name]: v + 1 })}>👍 {v} votes</button></div>)}</div>
          <h3 className="font-semibold mt-5">Local connections</h3><p className="text-sm text-roam-muted mt-1">Elena Petrova (Rome, 14–18 Mar) is also in Rome those dates. <Link href="/buddies" className="text-roam-accent font-medium">View profile →</Link></p>
        </section>

        <section className="card p-5">
          <h3 className="font-semibold">Comments</h3>
          <div className="space-y-2 mt-3">{comments.map((c, i) => <p key={i} className="text-sm"><strong>{c.author}:</strong> {c.text} <span className="text-roam-muted text-xs">· {c.time}</span></p>)}</div>
          <div className="flex gap-2 mt-3"><input className="input" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment…" /><button className="btn-primary" onClick={() => { if (!comment.trim()) return; setComments([...comments, { author: "Noor", text: comment, time: "Just now" }]); setComment(""); }}>Post</button></div>
        </section>

        <section className="card p-5">
          <h3 className="font-semibold">Budget &amp; bookings</h3>
          <div className="mt-3"><Donut spent={trip.budgetSpent} total={trip.budgetTotal} estimated={trip.budgetEstimated} /></div>
          <div className="flex gap-2 mt-4"><Link href="/budget" className="btn-ghost">Open budget</Link><Link href="/bookings" className="btn-ghost">Stays on Booking.com ↗</Link><Link href="/bookings" className="btn-ghost">Flights on Skyscanner ↗</Link></div>
        </section>

        <section className="card p-5">
          <h3 className="font-semibold">Change cover photo</h3><p className="text-sm text-roam-muted mt-1">Covers always match the destination city.</p>
          <div className="flex gap-2 mt-3 flex-wrap">
            <button className="btn-ghost" onClick={() => setCover(coverFor(trip.city))}>ROAM photo of {trip.city}</button>
            <button className="btn-ghost" onClick={() => setCover("https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80")}>Neutral travel photo</button>
            <label className="btn-ghost cursor-pointer">Upload<input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setCover(URL.createObjectURL(f)); }} /></label>
          </div>
        </section>

        <section className="card p-5 border-red-100">
          <h3 className="font-semibold text-red-700">Trip settings — Danger zone</h3>
          <p className="text-sm text-roam-muted mt-1">Deleting removes the itinerary, saved places, budget, reminders and workspace. This can&apos;t be undone.</p>
          <button className="rounded-full px-5 py-2.5 text-sm font-medium bg-red-600 text-white mt-4" onClick={() => setConfirmDelete(true)}>Delete trip</button>
        </section>
      </div>
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={async () => { setConfirmDelete(false); if (live) { try { await deleteTrip(trip.id); } catch { /* fall through to local deleted state */ } } setDeleted(true); }} title="Delete this trip?" body="This will remove its itinerary, saved places, budget, reminders and workspace — this can't be undone." confirmLabel="Delete trip" />
    </div>
  );
}
