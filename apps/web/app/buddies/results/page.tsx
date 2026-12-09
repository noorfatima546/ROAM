"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BUDDIES } from "@/lib/data";
import { getBuddies, expressInterest, ensureDemoSession, ApiError } from "@/lib/api";

type ResultBuddy = {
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
function mapLiveBuddy(t: any): ResultBuddy {
  return {
    id: t.id, name: t.name, age: t.age, from: t.homeCity || "", match: t.matchPercent ?? 0,
    tags: Array.isArray(t.interests) ? t.interests : [],
    bio: t.bio || "", photo: t.photoUrl || FALLBACK_PHOTO,
    destination: t.destination, startDate: t.startDate, endDate: t.endDate,
    dates: t.startDate && t.endDate ? `${fmtDate(t.startDate)} – ${fmtDate(t.endDate)}` : "",
  };
}

function mapSeedBuddy(b: (typeof BUDDIES)[number]): ResultBuddy {
  return {
    id: b.id, name: b.name, age: b.age, from: b.from, trips: b.trips, rating: b.rating,
    match: b.match, tags: b.tags, bio: b.bio, photo: b.photo,
    destination: b.destination, dates: b.dates, startDate: "", endDate: "",
  };
}

type Sort = "match" | "earliest" | "destination";

function SearchResultsInner() {
  const params = useSearchParams();
  const destination = params.get("destination") || "";
  const startDate = params.get("startDate") || "";
  const endDate = params.get("endDate") || "";
  const [list, setList] = useState<ResultBuddy[]>(BUDDIES.map(mapSeedBuddy));
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [sort, setSort] = useState<Sort>("match");
  const [interested, setInterested] = useState<Record<string, boolean>>({});

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) { setLoading(false); return; }
        const travellers = await getBuddies({
          ...(destination ? { destination } : {}),
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
        });
        setList(travellers.map(mapLiveBuddy));
        setLive(true);
      } catch { /* API down — keep seed data, filtered below */ }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination, startDate, endDate]);

  const filtered = list.filter((b) =>
    (!destination || b.destination.toLowerCase().includes(destination.toLowerCase())) &&
    (!startDate || !b.endDate || b.endDate >= startDate) &&
    (!endDate || !b.startDate || b.startDate <= endDate)
  );
  const sorted = [...filtered].sort((a, b) =>
    sort === "match" ? b.match - a.match
    : sort === "earliest" ? (a.startDate || "9999").localeCompare(b.startDate || "9999")
    : a.destination.localeCompare(b.destination)
  );

  async function onInterested(b: ResultBuddy) {
    if (interested[b.id]) return;
    setInterested((cur) => ({ ...cur, [b.id]: true }));
    if (!live) { setNotice(`Marked interested in ${b.name} locally — start the API to send a real connection request.`); return; }
    try {
      await expressInterest(b.id);
      setNotice(`Connection request sent to ${b.name} — pending until they accept.`);
    } catch (e) {
      setInterested((cur) => ({ ...cur, [b.id]: false }));
      setNotice(e instanceof ApiError ? `Couldn't send the request: ${e.message}` : "Couldn't send the request.");
    }
  }

  const summary = [destination || "Anywhere", startDate && endDate ? `${fmtDate(startDate)} – ${fmtDate(endDate)}` : ""].filter(Boolean).join(" · ");

  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold">Matching travellers</h1><p className="text-roam-muted mt-1">For {summary || "your search"} — ranked by compatibility.{live ? "" : " (Showing saved data — start the API for live matches.)"}</p></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      <div className="flex gap-2 items-center flex-wrap">
        <label className="label !mb-0">Sort by</label>
        <select className="input !w-auto" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="match">Compatibility</option>
          <option value="earliest">Earliest start</option>
          <option value="destination">Destination A–Z</option>
        </select>
        <span className="text-sm text-roam-muted">{loading ? "Loading…" : `${sorted.length} match${sorted.length === 1 ? "" : "es"}`}</span>
      </div>
      {sorted.length > 0 ? (
        <div className="grid md:grid-cols-2 gap-4">{sorted.map((b) => (
          <div key={b.id} className="card p-5 flex gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={b.photo} alt={b.name} className="w-20 h-20 rounded-2xl object-cover" />
            <div className="flex-1"><div className="flex justify-between"><h3 className="font-semibold">{b.name}, {b.age}</h3><span className="pill !bg-emerald-100 !text-emerald-800">{b.match}% match</span></div><p className="text-sm text-roam-muted">{b.from} · {b.destination} · {b.dates}</p><p className="text-sm mt-1">{b.bio}</p><div className="flex flex-wrap gap-1 mt-2">{b.tags.map((t) => <span key={t} className="pill">{t}</span>)}</div><div className="flex gap-3 mt-2"><Link href={`/buddies/${b.id}`} className="text-sm text-roam-accent font-medium">View profile →</Link><button className="text-sm text-roam-accent font-medium" onClick={() => onInterested(b)}>{interested[b.id] ? "✓ Interested" : "Interested"}</button></div></div>
          </div>))}</div>
      ) : (
        !loading && <div className="card p-8 text-center"><h2 className="font-semibold text-lg">No travellers match yet</h2><p className="text-roam-muted mt-2 text-sm">Nobody is looking for {summary || "this trip"} right now. Post a travel request and matched travellers will find you — you approve every connection.</p><Link href="/buddies/request" className="btn-primary inline-block mt-4">Create Travel Request</Link></div>
      )}
      <Link href="/buddies" className="text-sm text-roam-accent">← Back to Discovery</Link>
    </div>
  );
}

export default function SearchResults() {
  return (
    <Suspense fallback={<div className="space-y-6"><h1 className="text-3xl font-bold">Matching travellers</h1><p className="text-roam-muted">Loading…</p></div>}>
      <SearchResultsInner />
    </Suspense>
  );
}
