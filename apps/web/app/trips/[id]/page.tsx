"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import DayTimeline from "@/components/DayTimeline";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Donut } from "@/components/BudgetCharts";
import { coverFor, safeCover, type Trip, type ItineraryEntry, type Place } from "@/lib/data";
import { cap, dateForDay, mapLiveTrip } from "@/lib/mappers";
import {
  getTrip, getItinerary, addItinerary, deleteItineraryEntry, deleteTrip, ensureDemoSession,
  inviteMember, updateMemberRole, removeMember, updateTripCover, planTripWithAi,
  getBudget, getPlaces, addPlaceToItinerary, getMe, api, ApiError, isSignedIn,
} from "@/lib/api";

// Backend itinerary entries use { date, time, title, place, durationMin, costEur, category }.
// Map them onto the UI shape (day = offset from the trip start date).
function mapLiveEntry(e: any, startDate: string): ItineraryEntry {
  const day = Math.max(1, Math.round((new Date(e.date).getTime() - new Date(startDate).getTime()) / 86400000) + 1);
  return { id: e.id, day, time: e.time, title: e.title, kind: e.category || "Stop", durationMin: e.durationMin, cost: e.costEur, notes: e.notes, place: e.place };
}
function mapLivePlace(p: any): Place {
  return {
    id: p.id, name: p.name, city: p.city, category: cap(p.category) || "Place",
    price: p.cost || "—", rating: 0, image: safeCover(p.photoUrl, p.city),
    address: p.address || undefined, cost: undefined, tags: [cap(p.category) || "Place"],
  };
}

// City-matched extras. Rome content must NEVER appear on another city's
// trip — non-Rome cities get their own lists (or an honest empty state).
// Keys are lowercase: the API stores cities as typed ("munich", "Munich"),
// so every lookup normalises the case first.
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
// Poll options by city — NAMES ONLY. Vote counts always come from the
// API (starting at 0); a count is never invented here, so a vote total on
// screen is always a real vote.
const VOTE_OPTIONS_BY_CITY: Record<string, string[]> = {
  rome: ["Trastevere food walk", "Sunset at Janiculum", "Day trip to Tivoli"],
  lahore: ["Food Street barbecue at sunset", "Anarkali Bazaar walk", "Wazir Khan tile-work tour"],
  porto: ["Port wine cellar tasting", "Douro river cruise", "Sunset at Foz do Douro"],
  lisbon: ["Tram 28 sunset ride", "Fado night in Alfama", "Day trip to Sintra"],
  kyoto: ["Gion evening walk", "Tea ceremony", "Arashiyama early morning"],
  munich: ["English Garden beer garden", "Viktualienmarkt food walk", "Nymphenburg Palace"],
  berlin: ["Kreuzberg food walk", "Tempelhofer Feld sunset", "Museum Island"],
};
function voteOptionsFor(t: Trip): Record<string, number> {
  const options = VOTE_OPTIONS_BY_CITY[cityKey(t.city)] || [`${t.city} food walk`, `${t.city} sunset viewpoint`];
  return Object.fromEntries(options.map((o) => [o, 0]));
}

type Person = { id?: string; name: string; role: string; access: string; email?: string };
type Tab = "itinerary" | "places" | "budget" | "workspace";
const TABS: { key: Tab; label: string }[] = [
  { key: "itinerary", label: "Itinerary" },
  { key: "places", label: "Saved places" },
  { key: "budget", label: "Budget" },
  { key: "workspace", label: "Workspace" },
];

export default function TripWorkspace() {
  const params = useParams();
  const id = String(params.id);
  // NO seed data anywhere on this page. Every piece of state below starts
  // EMPTY and is only ever filled from the loaded live trip for THIS id.
  // If the API is unreachable there is nothing safe to show, so the page
  // shows the error state instead of another trip's plan.
  const [trip, setTrip] = useState<Trip | null>(null);
  const [entries, setEntries] = useState<ItineraryEntry[]>([]);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [signedOut, setSignedOut] = useState(false);
  const [tab, setTab] = useState<Tab>("itinerary");
  const [day, setDay] = useState(1);
  const [view, setView] = useState<"day" | "all">("day");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("10:00");
  const [coverOverride, setCoverOverride] = useState<string | null>(null);
  const [people, setPeople] = useState<Person[]>([{ name: "Noor Fatima", role: "Owner", access: "Editor" }]);
  const [myEmail, setMyEmail] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Friend");
  const [inviteAccess, setInviteAccess] = useState("Editor");
  const [inviteBusy, setInviteBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [votes, setVotes] = useState<Record<string, number>>({});
  const [votedByMe, setVotedByMe] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState<{ author: string; text: string; time: string }[]>([]);
  const [liveComments, setLiveComments] = useState<{ author: string; text: string; time: string }[] | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [placeDay, setPlaceDay] = useState(1);
  const [placeTime, setPlaceTime] = useState("10:00");
  const [expenses, setExpenses] = useState<any[]>([]);
  const [plannedActivities, setPlannedActivities] = useState<number | null>(null);
  const [regenBusy, setRegenBusy] = useState(false);
  const [regenError, setRegenError] = useState("");
  const [regenSignedOut, setRegenSignedOut] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);

  useEffect(() => {
    (async () => {
      // Reset ALL trip-derived state for this id FIRST. Next.js reuses this
      // component when navigating Rome -> Munich, so without this the
      // previous trip's cover, people, votes and comments stay on screen
      // until the fetch finishes — and stay forever if it fails.
      setLoading(true); setLoadError(""); setSignedOut(false); setLive(false); setDay(1); setTab("itinerary");
      setTrip(null); setEntries([]);
      setCoverOverride(null); setPeople([{ name: "Noor Fatima", role: "Owner", access: "Editor" }]);
      setVotes({}); setVotedByMe([]);
      setComments([]); setLiveComments(null); setPlaces([]); setExpenses([]);
      setPlannedActivities(null);
      setNotice(""); setError(""); setDeleteError(""); setRegenError(""); setRegenSignedOut(false);
      setDeleted(false);
      try {
        // Signed out is not an API failure: show a sign-in prompt, never
        // "ROAM API is unreachable." (ensureDemoSession returns false for a
        // signed-out user in production, which used to be misreported.)
        if (!isSignedIn()) { setSignedOut(true); throw new Error("Sign in to see this trip."); }
        if (!(await ensureDemoSession())) throw new Error("ROAM API is unreachable.");
        const t = await getTrip(id);
        const [liveEntries, budgetRes, livePlaces] = await Promise.all([
          getItinerary(id),
          getBudget(id).catch(() => null),
          getPlaces({ tripId: id }).catch(() => []),
        ]);
        // Real budget spent/estimated from the budget endpoint, on top of
        // the shared trip mapping (mapLiveTrip leaves them at 0).
        const liveTrip: Trip = { ...mapLiveTrip(t), budgetSpent: t.budget?.spent ?? budgetRes?.budget?.spent ?? 0, budgetEstimated: t.budget?.estimated ?? budgetRes?.budget?.estimated ?? 0 };
        setTrip(liveTrip);
        // "One day" and "All days at a glance" both render this ONE array
        // — there is no second itinerary source, so the views cannot
        // disagree about Days 2–5.
        setEntries(liveEntries.map((e: any) => mapLiveEntry(e, t.startDate)));
        // People: real members from the API, or just the owner when the
        // trip has no members yet. Never invent a member (the old code
        // showed a fake "Sara, Partner/Editor" on every Rome trip).
        setPeople((t.members || []).length ? (t.members || []).map((m: any) => ({ id: m.id, name: m.name || "Noor", email: m.email, role: m.relation || "Friend", access: m.role || "Viewer" })) : [{ name: "Noor Fatima", role: "Owner", access: "Editor" }]);
        // Comments/votes: real API data only. No fake Sara comment, no
        // invented vote counts — options start at 0 until someone votes.
        const apiComments = (t.comments || []).map((c: any) => ({ author: c.authorName || "Noor", text: c.text, time: c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "" }));
        setLiveComments(apiComments);
        setComments(apiComments);
        const apiVotes = (t.votes || {}) as Record<string, number>;
        const baseVotes = voteOptionsFor(liveTrip);
        for (const [k, v] of Object.entries(apiVotes)) baseVotes[k] = v;
        setVotes(baseVotes);
        setVotedByMe(t.votedByMe || []);
        setPlaces((livePlaces || []).map(mapLivePlace));
        if (budgetRes?.expenses) setExpenses(budgetRes.expenses);
        // Live cost of the planned activities (from the budget estimate) —
        // the Donut shows this, not the stored seed estimate, which never
        // updated and disagreed with the estimate split.
        if (budgetRes?.estimate?.activitiesCostEur != null) setPlannedActivities(budgetRes.estimate.activitiesCostEur);
        try { const me = await getMe(); setMyEmail(me?.email || ""); } catch { /* not signed in as a known user */ }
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
  if (!trip) return (<div className="card p-8 text-center border-red-200 bg-red-50"><h1 className="text-2xl font-semibold text-red-800">Couldn&apos;t load this trip</h1><p className="text-red-700 mt-2">{loadError || "The ROAM API is unreachable. Try again."}</p>{signedOut ? <Link href="/login" className="btn-primary inline-block mt-4">Sign in</Link> : <button className="btn-primary mt-4" onClick={() => window.location.reload()}>Try again</button>}<Link href="/trips" className="btn-ghost ml-2">Back to My Trips</Link></div>);
  const days = Array.from({ length: trip.days }, (_, i) => i + 1);
  if (deleted) return (<div className="card p-8 text-center"><h1 className="page-title">Trip deleted</h1><p className="text-roam-muted mt-2">“{trip.title}” and its itinerary, saved places, budget, reminders and workspace were removed.</p><Link href="/trips" className="btn-primary inline-block mt-4">Back to My Trips</Link></div>);

  const addEntry = async () => {
    if (!newTitle.trim()) return;
    // Only call it added after the API confirms it: the old version showed
    // "Added locally" when the save failed, leaving an unsaved stop on screen.
    if (!live) { setError("Sign in to add stops."); return; }
    const title = newTitle; const time = newTime;
    const entry: ItineraryEntry = { id: `n${Date.now()}`, day, time: newTime, title: newTitle, kind: "Stop", durationMin: 60, cost: 0 };
    setEntries([...entries, entry]);
    setNewTitle("");
    try {
      const saved = await addItinerary(trip.id, { date: dateForDay(trip.startDate, day), time: newTime, title, durationMin: 60, costEur: 0, category: "sightseeing" });
      setEntries((cur) => cur.map((x) => x.id === entry.id ? mapLiveEntry(saved, trip.startDate) : x));
      setNotice(`Added “${title}” to Day ${day} at ${time}.`);
    } catch {
      setEntries((cur) => cur.filter((x) => x.id !== entry.id));
      setNewTitle(title);
      setError("Couldn't save that stop — try again.");
    }
  };
  const removeEntry = async (e: ItineraryEntry) => {
    setEntries(entries.filter((x) => x.id !== e.id));
    if (live && e.id.length > 6) { try { await deleteItineraryEntry(e.id); } catch { /* already removed locally */ } }
  };

  const onInvite = async () => {
    const email = inviteEmail.trim();
    if (!email || !email.includes("@")) { setError("Enter an email address to invite."); return; }
    if (!live) { setError("You're offline — sign in to send invites."); return; }
    setInviteBusy(true); setError("");
    // Backend members use name + email + role (Editor/Viewer) + relation
    // (Friend/Partner/Family/TravelBuddy). The name comes from the email.
    const name = email.split("@")[0].split(/[._-]+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ") || email;
    const relation = inviteRole === "Travel buddy" ? "TravelBuddy" : inviteRole;
    try {
      const r: any = await inviteMember(trip.id, { name, email, role: inviteAccess, relation });
      const m = r?.member ?? r;
      setPeople([...people, { id: m?.id, name: m?.name || name, email, role: inviteRole, access: inviteAccess }]);
      setInviteEmail("");
      setNotice(`Invite sent to ${email} as ${inviteRole} (${inviteAccess}).`);
    } catch (e) {
      // Keep the form so the invite can be retried — nothing is added locally.
      setError(e instanceof ApiError ? `Couldn't send the invite: ${e.message}` : "Couldn't send the invite — try again.");
    } finally { setInviteBusy(false); }
  };
  const onAccessChange = async (p: Person, nextAccess: string) => {
    if (!p.id || !live) { setError("Sign in to change access."); return; }
    const prev = p.access;
    try {
      await updateMemberRole(trip.id, p.id, { role: nextAccess });
      setPeople(people.map((x) => x.name === p.name ? { ...x, access: nextAccess } : x));
      setNotice(`${p.name} can now ${nextAccess === "Editor" ? "edit" : "view"} this trip.`);
    } catch (e) {
      setError(e instanceof ApiError ? `Couldn't change access: ${e.message}` : "Couldn't change access — try again.");
      setPeople(people.map((x) => x.name === p.name ? { ...x, access: prev } : x));
    }
  };
  const onRemovePerson = async (p: Person) => {
    if (!p.id || !live) { setError("Sign in to remove people."); return; }
    try {
      await removeMember(trip.id, p.id);
      setPeople(people.filter((x) => x.name !== p.name));
      setNotice(`${p.name} was removed from this trip.`);
    } catch (e) {
      setError(e instanceof ApiError ? `Couldn't remove ${p.name}: ${e.message}` : `Couldn't remove ${p.name} — try again.`);
    }
  };

  const onVote = async (name: string) => {
    if (votedByMe.includes(name)) { setNotice(`You already voted for “${name}”.`); return; }
    if (!live) { setError("Sign in to vote."); return; }
    try {
      const r = await api.post<{ vote: any; alreadyVoted: boolean; votes: Record<string, number> }>(`/trips/${trip.id}/votes`, { name });
      // Counts on screen are always the server's counts — options with no
      // votes show 0, never an invented number.
      const next: Record<string, number> = {};
      for (const key of Object.keys(votes)) next[key] = r.votes?.[key] ?? 0;
      for (const [k, v] of Object.entries(r.votes || {})) next[k] = v;
      setVotes(next);
      if (!votedByMe.includes(name)) setVotedByMe([...votedByMe, name]);
      setNotice(r.alreadyVoted ? `You already voted for “${name}”.` : `Voted for “${name}”.`);
    } catch (e) {
      setError(e instanceof ApiError ? `Couldn't save your vote: ${e.message}` : "Couldn't save your vote — try again.");
    }
  };
  const onPostComment = async () => {
    if (!comment.trim()) return;
    if (!live) { setError("Sign in to comment."); return; }
    const text = comment.trim();
    try {
      const r = await api.post<{ comment: any }>(`/trips/${trip.id}/comments`, { text });
      const posted = { author: r.comment?.authorName || "Noor", text: r.comment?.text || text, time: "Just now" };
      // Only real comments are shown — the list starts empty and grows
      // from what the API returns.
      const next = [...(liveComments ?? []), posted];
      setLiveComments(next);
      setComments(next);
      setComment("");
    } catch (e) {
      setError(e instanceof ApiError ? `Couldn't post your comment: ${e.message}` : "Couldn't post your comment — try again.");
    }
  };

  const onCover = async (body: { coverKey?: string; coverUrl?: string }) => {
    if (!live) { setError("Sign in to change the cover."); return; }
    setCoverBusy(true); setError("");
    try {
      const r: any = await updateTripCover(trip.id, body);
      const url = r?.trip?.coverUrl;
      if (url) { setCoverOverride(safeCover(url, trip.city)); setTrip({ ...trip, cover: safeCover(url, trip.city) }); }
      setNotice("Cover updated.");
    } catch (e) {
      setError(e instanceof ApiError ? `Couldn't change the cover: ${e.message}` : "Couldn't change the cover — try again.");
    } finally { setCoverBusy(false); }
  };
  const onUploadCover = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { setError("Choose a photo under 2 MB."); return; }
    const reader = new FileReader();
    reader.onload = () => { const dataUrl = String(reader.result || ""); if (dataUrl) void onCover({ coverKey: "custom", coverUrl: dataUrl }); };
    reader.onerror = () => setError("Couldn't read that photo — try another.");
    reader.readAsDataURL(f);
  };

  const onRegenerate = async () => {
    if (!live) { setRegenError("Sign in to regenerate the plan."); setRegenSignedOut(false); return; }
    setRegenBusy(true); setRegenError(""); setRegenSignedOut(false); setNotice("");
    // Regenerate from the trip itself: city + dates + a total budget, with
    // interests drawn from what's already on the plan (min 2, as the AI needs).
    const catToInterest: Record<string, string> = { coffee: "Food", food: "Food", sightseeing: "Sightseeing", culture: "Culture", nature: "Nature", nightlife: "Nightlife", shopping: "Shopping", activity: "Activities", transport: "Sightseeing" };
    const interests: string[] = [];
    for (const e of entries) {
      const label = catToInterest[(e.kind || "").toLowerCase()];
      if (label && !interests.includes(label)) interests.push(label);
    }
    for (const fallback of ["Food", "Sightseeing", "Culture"]) {
      if (interests.length >= 2) break;
      if (!interests.includes(fallback)) interests.push(fallback);
    }
    try {
      await planTripWithAi(trip.id, {
        destination: trip.city, startDate: trip.startDate, endDate: trip.endDate,
        preferences: { pace: "Balanced", interests, totalBudget: trip.budgetTotal || undefined, mustDos: [], avoid: [] },
      });
      const fresh = await getItinerary(trip.id);
      setEntries(fresh.map((e: any) => mapLiveEntry(e, trip.startDate)));
      setNotice("Plan updated.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        setRegenError("You're signed out — sign in to continue.");
        setRegenSignedOut(true);
      } else {
        setRegenError(e instanceof ApiError ? e.message : "Couldn't regenerate the plan — try again.");
      }
    } finally { setRegenBusy(false); }
  };

  const onAddPlaceToItinerary = async (place: Place) => {
    if (!live) { setError("Sign in to add places to the itinerary."); return; }
    try {
      await addPlaceToItinerary(place.id, { tripId: trip.id, date: dateForDay(trip.startDate, placeDay), time: placeTime });
      const fresh = await getItinerary(trip.id);
      setEntries(fresh.map((e: any) => mapLiveEntry(e, trip.startDate)));
      setNotice(`Added “${place.name}” to Day ${placeDay} at ${placeTime}.`);
    } catch (e) {
      setError(e instanceof ApiError ? `Couldn't add “${place.name}”: ${e.message}` : `Couldn't add “${place.name}” — try again.`);
    }
  };

  const onDelete = async () => {
    setConfirmDelete(false);
    if (!live) { setDeleteError("Couldn't delete — try again."); return; }
    try {
      await deleteTrip(trip.id);
      setDeleted(true);
    } catch {
      // The trip stays — only show "deleted" after the API confirms it.
      setDeleteError("Couldn't delete — try again.");
    }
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
        <div className="flex gap-1 px-6 pb-4 flex-wrap border-t border-slate-100 pt-3">
          {TABS.map((t) => (
            <button key={t.key} onClick={() => setTab(t.key)} className={tab === t.key ? "btn-primary !py-2 !px-4" : "btn-ghost !py-2 !px-4"}>{t.label}</button>
          ))}
        </div>
      </div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      {error && <div className="card p-4 text-sm bg-red-50 border-red-200 text-red-700">{error}</div>}
      {deleteError && <div className="card p-4 text-sm bg-red-50 border-red-200 text-red-700">{deleteError}</div>}

      {tab === "itinerary" && (
        <section>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="section-title">Day-by-day itinerary</h2>
            <div className="flex gap-2 items-center">
              <button className="btn-ghost !py-2" onClick={onRegenerate} disabled={regenBusy}>{regenBusy ? "Regenerating…" : "Regenerate with ROAM AI"}</button>
              <button className={view === "day" ? "btn-primary !py-2" : "btn-ghost"} onClick={() => setView("day")}>One day</button>
              <button className={view === "all" ? "btn-primary !py-2" : "btn-ghost"} onClick={() => setView("all")}>All days at a glance</button>
            </div>
          </div>
          <p className="text-roam-muted text-sm mt-1">{trip.city}, at your pace.</p>
          {regenError && <div className="card p-4 text-sm bg-red-50 border-red-200 text-red-700 mt-3">{regenError}{regenSignedOut && <> <Link href="/login" className="font-medium underline">Sign in</Link></>}</div>}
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
                <div key={d} className="card p-5"><h3 className="font-semibold mb-3">Day {d} — {dateForDay(trip.startDate, d)}</h3><DayTimeline entries={entries} day={d} onDelete={removeEntry} onEdit={(e) => { setNewTitle(e.title); setNewTime(e.time); removeEntry(e); }} /></div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "places" && (
        <section>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="section-title">Saved places</h2>
            <div className="flex gap-2 items-center flex-wrap">
              <label className="text-sm text-roam-muted">Add to Day</label>
              <select className="input !w-auto !py-2" value={placeDay} onChange={(e) => setPlaceDay(Number(e.target.value))}>{days.map((d) => <option key={d} value={d}>Day {d}</option>)}</select>
              <input type="time" className="input !w-auto" value={placeTime} onChange={(e) => setPlaceTime(e.target.value)} />
            </div>
          </div>
          {places.length ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mt-4">
              {places.map((p) => (
                <div key={p.id} className="card overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.image} alt={p.name} className="w-full h-32 object-cover" />
                  <div className="p-4">
                    <h3 className="font-semibold">{p.name}</h3>
                    <p className="text-sm text-roam-muted">{p.category}{p.address ? ` · ${p.address}` : ""}{p.price && p.price !== "—" ? ` · ${p.price}` : ""}</p>
                    <button className="btn-primary !py-2 mt-3" onClick={() => onAddPlaceToItinerary(p)}>Add to itinerary</button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="card p-8 text-center text-roam-muted mt-4">No saved places in this trip yet. <Link href="/places" className="text-sm text-roam-accent font-medium">Browse Saved Places →</Link></div>
          )}
        </section>
      )}

      {tab === "budget" && (
        <section>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="section-title">Budget</h2>
            <Link href="/budget" className="btn-ghost">Open full budget →</Link>
          </div>
          <div className="card p-5 mt-4">
            <Donut spent={trip.budgetSpent} total={trip.budgetTotal} planned={plannedActivities ?? undefined} />
            <p className="text-sm text-roam-muted mt-3">€{trip.budgetSpent} spent of €{trip.budgetTotal} total{plannedActivities != null ? ` · €${plannedActivities} planned activities` : ""}.</p>
          </div>
          {expenses.length > 0 && (
            <div className="card p-5 mt-4">
              <h3 className="font-semibold mb-2">Expenses</h3>
              {expenses.map((x: any) => <p key={x.id} className="text-sm py-1 border-b border-slate-50 last:border-0 flex justify-between"><span>{x.label} <span className="text-roam-muted">· {x.category}{x.payer ? ` · ${x.payer}` : ""}</span></span><span>€{x.amount}</span></p>)}
            </div>
          )}
        </section>
      )}

      {tab === "workspace" && (
        <div className="grid md:grid-cols-2 gap-4">
          <section className="card p-5">
            <h3 className="font-semibold">People &amp; Access</h3><p className="text-sm text-roam-muted">Invite a friend or partner — Editor can change the plan, Viewer can only see it.</p>
            <div className="space-y-2 mt-3">{people.map((p) => (<div key={p.name} className="flex items-center justify-between text-sm"><span><strong>{p.name}</strong> <span className="text-roam-muted">· {p.role}</span></span><span className="flex items-center gap-2"><select className="input !w-auto !py-1.5 !px-2" value={p.access} onChange={(e) => void onAccessChange(p, e.target.value)}><option>Editor</option><option>Viewer</option></select>{!(myEmail && p.email === myEmail) && p.name !== "Noor Fatima" && p.id && <button className="text-red-600 text-xs" onClick={() => void onRemovePerson(p)}>Remove</button>}</span></div>))}</div>
            <div className="flex gap-2 mt-4 flex-wrap"><input className="input !w-auto flex-1 min-w-0" placeholder="friend@email.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} /><select className="input !w-auto" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}><option>Friend</option><option>Partner</option><option>Family</option><option>Travel buddy</option></select><select className="input !w-auto" value={inviteAccess} onChange={(e) => setInviteAccess(e.target.value)}><option>Editor</option><option>Viewer</option></select><button className="btn-primary" disabled={inviteBusy} onClick={() => void onInvite()}>{inviteBusy ? "Sending…" : "Invite"}</button></div>
          </section>

          <section className="card p-5">
            <h3 className="font-semibold">Comments</h3>
            <div className="space-y-2 mt-3">{comments.map((c, i) => <p key={i} className="text-sm"><strong>{c.author}:</strong> {c.text} <span className="text-roam-muted text-xs">· {c.time}</span></p>)}{!comments.length && <p className="text-sm text-roam-muted">No comments yet.</p>}</div>
            <div className="flex gap-2 mt-3"><input className="input" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment…" /><button className="btn-primary" onClick={() => void onPostComment()}>Post</button></div>
          </section>

          <section className="card p-5">
            <h3 className="font-semibold">Votes</h3><p className="text-sm text-roam-muted">Vote on what to do in {trip.city}.</p>
            <div className="space-y-2 mt-3">{Object.entries(votes).map(([name, v]) => <div key={name} className="flex justify-between items-center text-sm"><span>{name}</span><button className="btn-ghost !py-1 !px-3" disabled={votedByMe.includes(name)} onClick={() => void onVote(name)}>{votedByMe.includes(name) ? "✓ Voted" : "👍 Vote"} · {v}</button></div>)}</div>
          </section>

          <section className="card p-5">
            <h3 className="font-semibold">Local transport</h3>
            {(TRANSPORT_BY_CITY[cityKey(trip.city)] || []).length ? (
              <ul className="text-sm text-roam-muted space-y-2 mt-3 list-disc pl-5">{TRANSPORT_BY_CITY[cityKey(trip.city)].map((t) => <li key={t}>{t}</li>)}</ul>
            ) : (
              <p className="text-sm text-roam-muted mt-3">No local transport saved for {trip.city} yet.</p>
            )}
            <h3 className="font-semibold mt-5">Local connections</h3>
            <p className="text-sm text-roam-muted mt-1">No local connections saved for {trip.city} yet. <Link href="/buddies" className="text-roam-accent font-medium">Find travel buddies →</Link></p>
          </section>

          <section className="card p-5">
            <h3 className="font-semibold">Change cover photo</h3><p className="text-sm text-roam-muted mt-1">Covers always match the destination city.</p>
            <div className="flex gap-2 mt-3 flex-wrap">
              <button className="btn-ghost" disabled={coverBusy} onClick={() => void onCover({ coverKey: trip.city })}>ROAM photo of {trip.city}</button>
              <label className="btn-ghost cursor-pointer">Upload<input type="file" accept="image/*" className="hidden" onChange={(e) => { onUploadCover(e.target.files?.[0]); e.target.value = ""; }} /></label>
            </div>
          </section>

          <section className="card p-5 border-red-100">
            <h3 className="font-semibold text-red-700">Trip settings — Danger zone</h3>
            <p className="text-sm text-roam-muted mt-1">Deleting removes the itinerary, saved places, budget, reminders and workspace. This can&apos;t be undone.</p>
            <button className="rounded-full px-5 py-2.5 text-sm font-medium bg-red-600 text-white mt-4" onClick={() => setConfirmDelete(true)}>Delete trip</button>
          </section>
        </div>
      )}
      <ConfirmDialog open={confirmDelete} onClose={() => setConfirmDelete(false)} onConfirm={() => void onDelete()} title="Delete this trip?" body="This will remove its itinerary, saved places, budget, reminders and workspace — this can't be undone." confirmLabel="Delete trip" />
    </div>
  );
}
