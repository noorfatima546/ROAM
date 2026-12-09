"use client";
import { useEffect, useState } from "react";
import { searchBookings, getBookingSearches, ensureDemoSession, ApiError } from "@/lib/api";

// Live BookingSearch: { id, type, destination, checkIn, checkOut, adults, bookingUrl, skyscannerUrl, createdAt }.
// POST /bookings/search returns { search, url, note } — prefilled Booking.com + Skyscanner
// links only. ROAM never invents prices; live prices and payment happen on the provider sites.
type SavedSearch = {
  id: string; type: "stays" | "flights"; destination: string;
  checkIn: string; checkOut: string; adults: number;
  bookingUrl?: string | null; skyscannerUrl?: string | null; createdAt?: string;
};

const SEED_SAVED: SavedSearch[] = [
  { id: "seed-rome", type: "stays", destination: "Rome", checkIn: "2027-03-14", checkOut: "2027-03-18", adults: 2,
    bookingUrl: "https://www.booking.com/searchresults.html?ss=Rome&checkin=2027-03-14&checkout=2027-03-18",
    skyscannerUrl: "https://www.skyscanner.com/transport/flights/lond/rome/270314/270318/?adultsv2=2&cabinclass=economy" },
];

function fmtRange(checkIn: string, checkOut: string) {
  const f = (s: string) => { const d = new Date(`${s}T12:00:00`); return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  return `${f(checkIn)} – ${f(checkOut)}`;
}

// Local deep-link fallback (same formula the backend uses) when the API is down.
function localUrls(kind: "stays" | "flights", city: string, checkIn: string, checkOut: string, adults: number) {
  const bookingUrl = `https://www.booking.com/searchresults.html?ss=${encodeURIComponent(city)}&checkin=${checkIn}&checkout=${checkOut}&group_adults=${adults}&no_rooms=1`;
  const slug = city.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const yymmdd = (s: string) => { const [y, m, d] = s.split("-"); return `${y.slice(2)}${m}${d}`; };
  const skyscannerUrl = `https://www.skyscanner.com/transport/flights/lond/${slug}/${yymmdd(checkIn)}/${yymmdd(checkOut)}/?adultsv2=${adults}&cabinclass=economy`;
  return { bookingUrl, skyscannerUrl, url: kind === "stays" ? bookingUrl : skyscannerUrl };
}

export default function Bookings() {
  const [kind, setKind] = useState<"stays" | "flights">("stays");
  const [city, setCity] = useState("Rome");
  const [checkIn, setCheckIn] = useState("2027-03-14");
  const [checkOut, setCheckOut] = useState("2027-03-18");
  const [adults, setAdults] = useState(2);
  const [saved, setSaved] = useState<SavedSearch[]>(SEED_SAVED);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const [result, setResult] = useState<{ bookingUrl: string; skyscannerUrl: string; url: string; note?: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) { setLoading(false); return; }
        const list = await getBookingSearches();
        if (list?.length) setSaved(list as SavedSearch[]);
        setLive(true);
      } catch { /* API down — keep seed saved searches */ }
      setLoading(false);
    })();
  }, []);

  async function onSearch() {
    if (!city.trim() || !checkIn || !checkOut) { setNotice("Add a destination and dates first."); return; }
    setSearching(true); setNotice("");
    try {
      const r = await searchBookings({ type: kind, destination: city.trim(), checkIn, checkOut, adults });
      const search = r.search as SavedSearch;
      setResult({ bookingUrl: search.bookingUrl || r.url, skyscannerUrl: search.skyscannerUrl || r.url, url: r.url, note: r.note });
      setSaved((cur) => [search, ...cur.filter((s) => s.id !== search.id)]);
      setLive(true);
      setNotice(`Search saved — open it on ${kind === "stays" ? "Booking.com" : "Skyscanner"} to see live prices.`);
    } catch (e) {
      // API unreachable: still offer the provider deep links, but say so plainly.
      const urls = localUrls(kind, city.trim(), checkIn, checkOut, adults);
      setResult({ ...urls, note: "Prices and availability live on Booking.com / Skyscanner — ROAM never invents them." });
      setLive(false);
      setNotice(e instanceof ApiError ? `Couldn't save this search to ROAM: ${e.message} Showing the provider link instead — it was not saved.` : "Couldn't reach ROAM, so this search was not saved. Showing the provider link instead.");
    } finally { setSearching(false); }
  }

  const primaryUrl = result?.url;
  const primaryLabel = kind === "stays" ? "Booking.com" : "Skyscanner";

  return (
    <div className="space-y-6">
      <div><h1 className="text-3xl font-bold">Bookings</h1><p className="text-roam-muted mt-1">Stays via Booking.com and flights via Skyscanner — everything in ROAM, without fake prices.{live ? "" : " (Showing saved data — start the API for live searches.)"}</p></div>
      <div className="card p-5 bg-amber-50 border-amber-100"><p className="text-sm"><strong>Live prices and payment happen on Booking.com / Skyscanner</strong> — ROAM never shows fake prices. You&apos;ll be taken to their site to see real availability and pay.</p></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      <div className="flex gap-2"><button className={kind === "stays" ? "btn-primary" : "btn-ghost"} onClick={() => { setKind("stays"); setResult(null); }}>Stays · Booking.com</button><button className={kind === "flights" ? "btn-primary" : "btn-ghost"} onClick={() => { setKind("flights"); setResult(null); }}>Flights · Skyscanner</button></div>
      <div className="card p-6 space-y-4">
        <div className="grid md:grid-cols-4 gap-3">
          <div><label className="label">{kind === "stays" ? "City" : "Destination"}</label><input className="input" value={city} onChange={(e) => setCity(e.target.value)} /></div>
          <div><label className="label">{kind === "stays" ? "Check-in" : "Depart"}</label><input type="date" className="input" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></div>
          <div><label className="label">{kind === "stays" ? "Check-out" : "Return"}</label><input type="date" className="input" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></div>
          <div><label className="label">Travellers</label><input type="number" min={1} className="input" value={adults} onChange={(e) => setAdults(Math.max(1, Number(e.target.value) || 1))} /></div>
        </div>
        <p className="text-xs text-roam-muted">Prefilled from your Rome trip (14–18 Mar 2027, 2 travellers). Change it to search another trip.</p>
        <div className="flex gap-2 flex-wrap">
          <button className="btn-primary" onClick={onSearch} disabled={searching}>{searching ? "Searching…" : `Search ${primaryLabel}`}</button>
          {primaryUrl && <a href={primaryUrl} target="_blank" rel="noreferrer" className="btn-ghost">Open on {primaryLabel} ↗</a>}
        </div>
        {result && (
          <div className="rounded-xl bg-slate-50 p-4 space-y-2">
            <p className="text-sm font-medium">Prefilled links for this search — no prices here, they live on the provider site:</p>
            {result.bookingUrl && <p className="text-sm break-all"><span className="pill mr-2">Booking.com</span><a href={result.bookingUrl} target="_blank" rel="noreferrer" className="text-roam-accent font-medium">Open stays search ↗</a></p>}
            {result.skyscannerUrl && <p className="text-sm break-all"><span className="pill mr-2">Skyscanner</span><a href={result.skyscannerUrl} target="_blank" rel="noreferrer" className="text-roam-accent font-medium">Open flights search ↗</a></p>}
            {result.note && <p className="text-xs text-roam-muted">{result.note}</p>}
          </div>
        )}
      </div>
      <div className="card p-5">
        <h2 className="font-semibold">Saved searches {live ? <span className="pill ml-1">Live</span> : <span className="pill ml-1">Saved data</span>}</h2>
        {loading ? <p className="text-sm text-roam-muted py-2">Loading saved searches…</p> : saved.length === 0 ? <p className="text-sm text-roam-muted py-2">No saved searches yet — run a search above and it will be saved here.</p> : saved.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 flex-wrap py-2 border-b border-slate-50 last:border-0">
            <p className="text-sm"><strong>{s.destination}</strong> · {fmtRange(s.checkIn, s.checkOut)} · {s.adults} {s.adults === 1 ? "guest" : "guests"} <span className="pill ml-1">{s.type === "stays" ? "Stays" : "Flights"}</span></p>
            <span className="flex gap-2">
              {s.bookingUrl && <a href={s.bookingUrl} target="_blank" rel="noreferrer" className="text-sm text-roam-accent font-medium">Booking.com ↗</a>}
              {s.skyscannerUrl && <a href={s.skyscannerUrl} target="_blank" rel="noreferrer" className="text-sm text-roam-accent font-medium">Skyscanner ↗</a>}
            </span>
          </div>
        ))}
      </div>
      <p className="text-xs text-roam-muted">No Booking.com or Skyscanner API key is connected — searches open as deep links to their sites. That is intentional: ROAM links out rather than inventing prices.</p>
    </div>
  );
}
