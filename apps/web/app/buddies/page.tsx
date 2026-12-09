"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BUDDIES } from "@/lib/data";
import { getBuddies, expressInterest, ensureDemoSession, ApiError } from "@/lib/api";

type BuddyCard = {
  id: string; name: string; age: number; from: string; trips?: number; rating?: number;
  match: number; tags: string[]; bio: string; photo: string;
  destination: string; dates: string; startDate: string; endDate: string;
};

const FALLBACK_PHOTO = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80";

function fmtDate(d: string) {
  const dt = new Date(d + "T00:00:00");
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// Backend traveller: { id, name, age, homeCity, destination, startDate, endDate,
// matchPercent, interests[], bio, photoUrl } — no trips/rating in the API shape.
function mapLiveBuddy(t: any): BuddyCard {
  return {
    id: t.id, name: t.name, age: t.age, from: t.homeCity || "", match: t.matchPercent ?? 0,
    tags: Array.isArray(t.interests) ? t.interests : [],
    bio: t.bio || "", photo: t.photoUrl || FALLBACK_PHOTO,
    destination: t.destination, startDate: t.startDate, endDate: t.endDate,
    dates: t.startDate && t.endDate ? `${fmtDate(t.startDate)} – ${fmtDate(t.endDate)}` : "",
  };
}

function mapSeedBuddy(b: (typeof BUDDIES)[number]): BuddyCard {
  return {
    id: b.id, name: b.name, age: b.age, from: b.from, trips: b.trips, rating: b.rating,
    match: b.match, tags: b.tags, bio: b.bio, photo: b.photo,
    destination: b.destination, dates: b.dates, startDate: "", endDate: "",
  };
}

export default function Discovery() {
  const [buddies, setBuddies] = useState<BuddyCard[]>(BUDDIES.map(mapSeedBuddy));
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [q, setQ] = useState("");
  const [dest, setDest] = useState("All");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [chip, setChip] = useState("All");
  const [interested, setInterested] = useState<Record<string, boolean>>({});
  const [sending, setSending] = useState<Record<string, boolean>>({});

  const load = useCallback(async (destination: string, from: string, to: string) => {
    try {
      if (!(await ensureDemoSession())) { setLoading(false); return; }
      const list = await getBuddies({
        ...(destination !== "All" ? { destination } : {}),
        ...(from ? { startDate: from } : {}),
        ...(to ? { endDate: to } : {}),
      });
      setBuddies(list.map(mapLiveBuddy));
      setLive(true);
    } catch { /* API down — keep seed data */ }
    setLoading(false);
  }, []);

  useEffect(() => { load(dest, startDate, endDate); }, [dest, startDate, endDate, load]);

  const destinations = Array.from(new Set(buddies.map((b) => b.destination)));
  const interestChips = Array.from(new Set(buddies.flatMap((b) => b.tags))).slice(0, 10);
  const shown = buddies.filter((b) =>
    (dest === "All" || b.destination === dest) &&
    (chip === "All" || b.tags.includes(chip)) &&
    (b.name.toLowerCase().includes(q.toLowerCase()) || b.destination.toLowerCase().includes(q.toLowerCase()) || b.tags.some((t) => t.toLowerCase().includes(q.toLowerCase())))
  );

  async function onInterested(b: BuddyCard) {
    if (interested[b.id]) return;
    setInterested((cur) => ({ ...cur, [b.id]: true }));
    if (!live) { setNotice(`Marked interested in ${b.name} (saved locally — start the API to send a real connection request).`); return; }
    setSending((cur) => ({ ...cur, [b.id]: true }));
    try {
      await expressInterest(b.id);
      setNotice(`Connection request sent to ${b.name} — it's pending until they accept. A connection forms only when both sides say yes.`);
    } catch (e) {
      setInterested((cur) => ({ ...cur, [b.id]: false }));
      setNotice(e instanceof ApiError ? `Couldn't send the request: ${e.message}` : "Couldn't send the request.");
    } finally {
      setSending((cur) => ({ ...cur, [b.id]: false }));
    }
  }

  return (
    <div className="space-y-6">
      <div><p className="eyebrow">Travel Buddies · not a dating app</p><h1 className="page-title">Find a travel buddy</h1><p className="text-roam-muted mt-1">Solo travellers looking to share a day, a walk, or a whole trip. Nothing is sent without your approval.{live ? "" : " (Showing saved data — start the API for live travellers.)"}</p></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      <div className="card p-4 space-y-3">
        <div className="flex gap-2 flex-wrap">
          <input className="input !w-auto flex-1 min-w-0" placeholder="Search by name, place or interest…" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input !w-auto" value={dest} onChange={(e) => setDest(e.target.value)}><option>All</option>{destinations.map((d) => <option key={d}>{d}</option>)}</select>
          <input type="date" className="input !w-auto" aria-label="From date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <input type="date" className="input !w-auto" aria-label="To date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </div>
        <div className="flex gap-2 flex-wrap">
          {["All", ...interestChips].map((t) => <button key={t} onClick={() => setChip(t)} className={chip === t ? "pill !bg-roam-navy !text-white !py-1.5 !px-3" : "pill !py-1.5 !px-3"}>{t}</button>)}
        </div>
      </div>
      <p className="text-sm text-roam-muted">{loading ? "Loading travellers…" : `${shown.length} travellers · sorted by compatibility`}</p>
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        {shown.map((b) => (
          <div key={b.id} className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.photo} alt={b.name} className="w-full h-40 object-cover" />
            <div className="p-4">
              <div className="flex justify-between gap-2"><h3 className="font-semibold min-w-0">{b.name}, {b.age}</h3><span className="pill shrink-0 !bg-emerald-100 !text-emerald-800">{b.match}% match</span></div>
              <p className="text-xs text-roam-muted">{b.from}{b.trips ? ` · ${b.trips} trips` : ""}{b.rating ? ` · ★ ${b.rating}` : ""}</p>
              <p className="text-sm mt-2">{b.bio}</p>
              <p className="text-xs text-roam-muted mt-2">→ {b.destination} · {b.dates}</p>
              <p className="text-xs text-emerald-700 mt-1">Why this match: {b.destination}{b.dates ? ` · ${b.dates}` : ""}{b.tags.length ? ` · ${b.tags.slice(0, 2).join(", ")}` : ""}</p>
              <div className="flex flex-wrap gap-1 mt-2">{b.tags.map((t) => <span key={t} className="pill">{t}</span>)}</div>
              <div className="flex gap-2 mt-4"><Link href={`/buddies/${b.id}`} className="btn-ghost flex-1 text-center">View Profile</Link><button className={interested[b.id] ? "btn-primary flex-1" : "btn-accent flex-1"} disabled={!!sending[b.id]} onClick={() => onInterested(b)}>{interested[b.id] ? "✓ Interested" : sending[b.id] ? "Sending…" : "Interested"}</button></div>
              {interested[b.id] && <p className="text-xs text-emerald-700 mt-2">{live ? "Connection request sent — pending their reply." : "Marked interested — nothing sent yet. They'll only see it if you send a connection request."}</p>}
            </div>
          </div>
        ))}
      </div>
      {!loading && !shown.length && <div className="card p-8 text-center text-roam-muted">No travellers match those filters. <Link href="/buddies/request" className="text-sm text-roam-accent font-medium">Create a travel request instead →</Link></div>}
    </div>
  );
}
