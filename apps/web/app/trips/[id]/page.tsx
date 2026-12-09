"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import DayTimeline from "@/components/DayTimeline";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Donut, Bars } from "@/components/BudgetCharts";
import { coverFor, safeCover, type Trip, type ItineraryEntry } from "@/lib/data";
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

// City-matched extras for the "Also in this trip" sections. Rome content must
// NEVER appear on another city's trip — non-Rome cities get their own lists
// (or an honest empty state), never Rome's transport, votes or connections.
// Keys are lowercase: the API stores cities as typed ("munich", "Munich"),
// so every lookup normalises the case first — a lowercase city used to
// miss every entry and fall back to nothing (or, in the old build, Rome).
const cityKey = (city: string) => city.trim().toLowerCase();
const TRANSPORT_BY_CITY: Record<string, string[]> = {
  rome: ["Metro A/B — €1.50 single, €7 day pass; buy at stations.", "Tram 8 to Trastevere — every 10 min, runs to 00:30.", "Walkable centre: most Day 1–2 stops are 5–15 min apart on foot.", "Fiumicino → centre: Leonardo Express €14, ~32 min."],
  lahore: ["Walled City on foot: Badshahi Mosque, Lahore Fort and Food Street are steps apart.", "Metrobus / Speedo bus for longer hops across the city.", "Careem or inDrive for the Walled City and Mall Road.", "Airport → Walled City: ~30 min by car, depending on traffic."],
  porto: ["Metro: airport → centre in ~25 min; day ticket covers metro, bus and tram.", "Tram 1 along the river to Foz do Douro.", "Walkable centre: Ribeira, Clérigos and Livraria Lello are minutes apart on foot.", "Funicular dos Guindais: Ribeira up to Batalha, €2.50."],
  lisbon: ["Tram 28 through Alfama — board early, it fills up fast.", "Metro: airport → centre in ~20 min.", "Walkable old town: Alfama and Chiado are best explored on foot."],
  kyoto: ["City bus day pass — the easiest way around the sights.", "Keihan / JR lines for Fushimi Inari and Arashiyama.", "Most central sights are a pleasant walk or cycle apart."],
  munich: ["MVV day ticket covers U-Bahn, S-Bahn, tram and bus.", "Marienplatz is the hub — most central stops are a short walk.", "S1 / S8 from the airport to Marienplatz, ~40 min.", "Tram 19 / 21 along the old town and to Nymphenburg."],
  berlin: ["BVG day ticket covers U-Bahn, S-Bahn, tram and bus.", "Brandenburg Gate, Museum Island and Mitte are walkable from each other.", "S-Bahn ring for Kreuzberg, Prenzlauer Berg and the east.", "TXL / BER airport: FEX or RE to Hauptbahnhof, ~30 min."],
};
const VOTES_BY_CITY: Record<string, Record<string, number>> = {
  rome: { "Trastevere food walk": 2, "Sunset at Janiculum": 1, "Day trip to Tivoli": 0 },
  lahore: { "Food Street barbecue at sunset": 2, "Anarkali Bazaar walk": 1, "Wazir Khan tile-work tour": 0 },
  porto: { "Port wine cellar tasting": 2, "Douro river cruise": 1, "Sunset at Foz do Douro": 0 },
  lisbon: { "Tram 28 sunset ride": 2, "Fado night in Alfama": 1, "Day trip to Sintra": 0 },
  kyoto: { "Gion evening walk": 2, "Tea ceremony": 1, "Arashiyama early morning": 0 },
  munich: { "English Garden beer garden": 2, "Viktualienmarkt food walk": 1, "Nymphenburg Palace": 0 },
  berlin: { "Kreuzberg food walk": 2, "Tempelhofer Feld sunset": 1, "Museum Island": 0 },
};
function seedPeopleFor(t: Trip) {
  // Only Rome has Sara as Editor/Partner. Every other trip starts with Noor
  // as Owner — never show Sara as a member of a Lahore/Porto/Munich trip.
  return cityKey(t.city) === "rome"
    ? [{ name: "Sara", role: "Partner", access: "Editor" }, { name: "Noor Fatima", role: "Owner", access: "Editor" }]
    : [{ name: "Noor Fatima", role: "Owner", access: "Editor" }];
}
function seedVotesFor(t: Trip): Record<string, number> {
  return VOTES_BY_CITY[cityKey(t.city)] || { [`${t.city} food walk`]: 0, [`${t.city} sunset viewpoint`]: 0 };
}
function seedCommentsFor(t: Trip) {
  return cityKey(t.city) === "rome"
    ? [{ author: "Sara", text: "Pantheon at 10am works — can we do gelato right after?", time: "Yesterday" }]
    : [];
}

export default function TripWorkspace() {
  const params = useParams();
  const id = String(params.id);
  // NO seed data anywhere on this page. The old build initialised state
  // from the seed trips (Rome first) and only replaced it when the live
  // fetch finished — so opening Munich/Lahore first rendered "Rome with
  // Sara", Colosseum cover, Rome Day 1 and €312/€800, and the cover and
  // sidebar (separate state) never caught up. Every piece of state below
  // starts EMPTY and is only ever filled from the loaded live trip for
  // THIS id. If the API is unreachable there is nothing safe to show, so
  // the page shows the error state instead of another trip's plan.
  const [trip, setTrip] = useState<Trip | null>(null);
  const [entries, setEntries] = useState<ItineraryEntry[]>([]);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [day, setDay] = useState(1);
  const [view, setView] = useState<"day" | "all">("day");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("10:00");
  // Cover override is only ever set by "Change cover photo" for THIS trip,
  // and is cleared on every id change. The displayed cover is always
  // derived from the loaded trip (safeCover rejects another city's cover),
  // never from a previous trip's state.
  const [coverOverride, setCoverOverride] = useState<string | null>(null);
  const [people, setPeople] = useState([{ name: "Noor Fatima", role: "Owner", access: "Editor" }]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Friend");
  const [inviteAccess, setInviteAccess] = useState("Editor");
  const [notice, setNotice] = useState("");
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState<{ author: string; text: string; time: string }[]>([]);
  useEffect(() => {
    (async () => {
      // Reset ALL trip-derived state for this id FIRST. Next.js reuses this
      // component when navigating Rome -> Munich, so without this the
      // previous trip's cover, people, votes and comments stay on screen
      // until the fetch finishes — and stay forever if it fails.
      setLoading(true); setLoadError(""); setLive(false); setDay(1);
      setTrip(null); setEntries([]);
      setCoverOverride(null); setPeople([{ name: "Noor Fatima", role: "Owner", access: "Editor" }]);
      setVotes({}); setComments([]);
      try {
        if (!(await ensureDemoSession())) throw new Error("ROAM API is unreachable.");
        const t = await getTrip(id);
        const liveEntries = await getItinerary(id);
        const days = Math.max(1, Math.round((new Date(t.endDate).getTime() - new Date(t.startDate).getTime()) / 86400000) + 1);
        const liveTrip: Trip = { id: t.id, title: t.title, city: t.city, country: t.country || "", startDate: t.startDate, endDate: t.endDate, days, budgetTotal: t.budgetTotalEur ?? 0, budgetSpent: t.budget?.spent ?? 0, budgetEstimated: t.budget?.estimated ?? 0, cover: safeCover(t.coverUrl, t.city), travellers: (t.members || []).map((m: any) => m.name || "Noor"), status: "Planning" };
        setTrip(liveTrip);
        // "One day" and "All days at a glance" both render this ONE array
        // — there is no second itinerary source, so the views cannot
        // disagree about Days 2–5 (the old build fed one view from seed).
        setEntries(liveEntries.map((e: any) => mapLiveEntry(e, t.startDate)));
        setPeople((t.members || []).length ? (t.members || []).map((m: any) => ({ name: m.name || "Noor", role: m.role || "Member", access: m.access || "Editor" })) : seedPeopleFor(liveTrip));
        setVotes(seedVotesFor(liveTrip));
        setComments(seedCommentsFor(liveTrip));
        setLive(true);
      } catch (e) {
        // Nothing safe to show — do NOT fall back to seed/Rome data.
        setLoadError(e instanceof Error ? e.message : "Couldn't load this trip — the ROAM API is unreachable. Try again.");
      } finally { setLoading(false); }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  // The cover shown is always this trip's own cover (or a cover the user
  // just picked for this trip) — never a previous trip's cover.
  const cover = coverOverride ?? trip?.cover ?? "";

  if (loading) return (<div className="card p-8 text-center"><h1 className="page-title">Loading trip…</h1><p className="text-roam-muted mt-2">Fetching your day-by-day plan.</p></div>);
  if (!trip) return (<div className="card p-8 text-center border-red-200 bg-red-50"><h1 className="text-2xl font-semibold text-red-800">Couldn&apos;t load this trip</h1><p className="text-red-700 mt-2">{loadError || "The ROAM API is unreachable. Try again."}</p><p className="text-sm text-roam-muted mt-2">We&apos;re not showing another trip&apos;s itinerary instead — that would be the wrong city&apos;s plan.</p><button className="btn-primary mt-4" onClick={() => window.location.reload()}>Try again</button><Link href="/trips" className="btn-ghost ml-2">Back to My Trips</Link></div>);
  const days = Array.from({ length: trip.days }, (_, i) => i + 1);
  if (deleted) return (<div className="card p-8 text-center"><h1 className="page-title">Trip deleted</h1><p className="text-roam-muted mt-2">“{trip.title}” and its itinerary, saved places, budget, reminders and workspace were removed.</p><Link href="/trips" className="btn-primary inline-block mt-4">Back to My Trips</Link></div>);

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
          <div><h1 className="page-title">{trip.title}</h1><p className="text-roam-muted mt-1">{trip.city}, {trip.country} · {trip.startDate} – {trip.endDate} · {trip.days} days · {trip.travellers.join(" & ")}</p></div>
          <div className="flex gap-2"><Link href="/bookings" className="btn-ghost">Find stays &amp; flights</Link><Link href="/budget" className="btn-ghost">Budget €{trip.budgetSpent}/€{trip.budgetTotal}</Link></div>
        </div>
      </div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      {loadError && <div className="card p-4 text-sm bg-amber-50 border-amber-200">{loadError}</div>}

      {/* DAY-BY-DAY FIRST */}
      <section>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="section-title">Day-by-day itinerary</h2>
          <div className="flex gap-2"><button className={view === "day" ? "btn-primary !py-2" : "btn-ghost"} onClick={() => setView("day")}>One day</button><button className={view === "all" ? "btn-primary !py-2" : "btn-ghost"} onClick={() => setView("all")}>All days at a glance</button></div>
        </div>
        <div className="flex gap-2 mt-4 flex-wrap">
          {days.map((d) => <button key={d} onClick={() => { setDay(d); setView("day"); }} className={day === d && view === "day" ? "btn-primary !py-2 !px-4" : "btn-ghost !py-2 !px-4"}>Day {d}</button>)}
        </div>
        {view === "day" ? (
          <div className="mt-5">
            <div className="flex justify-between items-center flex-wrap gap-2 mb-4"><h3 className="font-semibold">Day {day} — {dateForDay(trip.startDate, day)} · hour by hour</h3><div className="flex gap-2"><button className="btn-ghost !py-1.5" disabled={day <= 1} onClick={() => setDay(day - 1)}>← Prev</button><button className="btn-ghost !py-1.5" disabled={day >= trip.days} onClick={() => setDay(day + 1)}>Next →</button></div></div>
            <DayTimeline entries={entries} day={day} onDelete={removeEntry} onEdit={(e) => { setNewTitle(e.title); setNewTime(e.time); removeEntry(e); }} />
            <div className="card p-4 mt-5 flex flex-wrap gap-2 items-end">
              <div className="flex-1 min-w-[200px]"><label className="label">Add a stop — Day {day}</label><input className="input" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder={`e.g. A stop in ${trip.city}`} /></div>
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
      <h2 className="section-title pt-2">Also in this trip</h2>
      <div className="grid md:grid-cols-2 gap-4">
        <section className="card p-5">
          <h3 className="font-semibold">People &amp; Access</h3><p className="text-sm text-roam-muted">Invite a friend or partner — Editor can change the plan, Viewer can only see it.</p>
          <div className="space-y-2 mt-3">{people.map((p) => (<div key={p.name} className="flex items-center justify-between text-sm"><span><strong>{p.name}</strong> <span className="text-roam-muted">· {p.role}</span></span><span className="flex items-center gap-2"><select className="input !w-auto !py-1.5 !px-2" value={p.access} onChange={(e) => setPeople(people.map((x) => x.name === p.name ? { ...x, access: e.target.value } : x))}><option>Editor</option><option>Viewer</option></select>{p.name !== "Noor Fatima" && <button className="text-red-600 text-xs" onClick={() => setPeople(people.filter((x) => x.name !== p.name))}>Remove</button>}</span></div>))}</div>
          <div className="flex gap-2 mt-4 flex-wrap"><input className="input !w-auto flex-1 min-w-0" placeholder="friend@email.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} /><select className="input !w-auto" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}><option>Friend</option><option>Partner</option><option>Family</option><option>Travel buddy</option></select><select className="input !w-auto" value={inviteAccess} onChange={(e) => setInviteAccess(e.target.value)}><option>Editor</option><option>Viewer</option></select><button className="btn-primary" onClick={() => { if (!inviteEmail.trim()) return; setPeople([...people, { name: inviteEmail, role: inviteRole, access: inviteAccess }]); setInviteEmail(""); setNotice(`Invite sent to ${inviteEmail} as ${inviteRole} (${inviteAccess}).`); }}>Invite</button></div>
          {cityKey(trip.city) === "rome" && <p className="text-xs text-roam-muted mt-2">Sara is Editor / Partner on this Rome trip.</p>}
        </section>

        <section className="card p-5">
          <h3 className="font-semibold">Local transport</h3>
          {(TRANSPORT_BY_CITY[cityKey(trip.city)] || []).length ? (
            <ul className="text-sm text-roam-muted space-y-2 mt-3 list-disc pl-5">{TRANSPORT_BY_CITY[cityKey(trip.city)].map((t) => <li key={t}>{t}</li>)}</ul>
          ) : (
            <p className="text-sm text-roam-muted mt-3">No local transport saved for {trip.city} yet.</p>
          )}
          <h3 className="font-semibold mt-5">Local activities — vote</h3>
          <div className="space-y-2 mt-2">{Object.entries(votes).map(([name, v]) => <div key={name} className="flex justify-between text-sm"><span>{name}</span><button className="btn-ghost !py-1 !px-3" onClick={() => setVotes({ ...votes, [name]: v + 1 })}>👍 {v} votes</button></div>)}</div>
          <h3 className="font-semibold mt-5">Local connections</h3>
          {cityKey(trip.city) === "rome" ? (
            <p className="text-sm text-roam-muted mt-1">Elena Petrova (Rome, 14–18 Mar) is also in Rome those dates. <Link href="/buddies" className="text-roam-accent font-medium">View profile →</Link></p>
          ) : (
            <p className="text-sm text-roam-muted mt-1">No local connections saved for {trip.city} yet. <Link href="/buddies" className="text-roam-accent font-medium">Find travel buddies →</Link></p>
          )}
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
            <button className="btn-ghost" onClick={() => setCoverOverride(coverFor(trip.city))}>ROAM photo of {trip.city}</button>
            <button className="btn-ghost" onClick={() => setCoverOverride("https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80")}>Neutral travel photo</button>
            <label className="btn-ghost cursor-pointer">Upload<input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setCoverOverride(URL.createObjectURL(f)); }} /></label>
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
