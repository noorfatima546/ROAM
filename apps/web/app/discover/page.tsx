"use client";
import { useState } from "react";
import Link from "next/link";
import { discover, ApiError } from "@/lib/api";
import { coverFor } from "@/lib/data";

// Discover — budget-based destination discovery (PRODUCT_VISION.md
// pillar 1). The user says what they have and what they love; ROAM
// suggests places that fit, with reasons and an honest cost estimate.
// Nothing here creates a trip: "Start planning" only prefills Create
// Trip, and the user decides there.
const INTERESTS = ["Food", "History", "Museums", "Nature", "Nightlife", "Shopping", "Beaches", "Architecture", "Photography", "Local life"];
const ATMOSPHERES = [
  { value: "lively", label: "Lively" },
  { value: "relaxed", label: "Relaxed" },
  { value: "culture", label: "Culture" },
  { value: "beach", label: "Beach" },
  { value: "food", label: "Food" },
  { value: "nature", label: "Nature" },
];

type Suggestion = {
  city: string; country: string; coverUrl: string | null; matchReasons: string[];
  costs: { transport: number; stay: number; dailySpend: number; total: number; perPerson: number };
  weather: string; highlights: string[]; bestAreas: string[]; travelTime: string;
};

function endDateFrom(start: string, days: number): string {
  const d = new Date(`${start}T12:00:00`);
  d.setDate(d.getDate() + days - 1);
  return d.toISOString().slice(0, 10);
}

export default function Discover() {
  const [departure, setDeparture] = useState("Germany");
  const [budget, setBudget] = useState("350");
  const [days, setDays] = useState("4");
  const [startDate, setStartDate] = useState("");
  const [travellers, setTravellers] = useState("1");
  const [interests, setInterests] = useState<string[]>(["Food", "History"]);
  const [atmosphere, setAtmosphere] = useState("lively");
  const [pace, setPace] = useState("Balanced");
  const [transport, setTransport] = useState("any");
  const [weather, setWeather] = useState("any");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<{ source: string; suggestions: Suggestion[] } | null>(null);

  const toggleInterest = (v: string) =>
    setInterests(interests.includes(v) ? interests.filter((x) => x !== v) : [...interests, v]);

  const budgetNum = Math.max(0, Number(budget) || 0);
  const daysNum = Math.min(14, Math.max(1, Number(days) || 1));
  const travellersNum = Math.min(12, Math.max(1, Number(travellers) || 1));
  const formValid = budgetNum > 0;

  async function search(overrides?: { budget?: string; days?: string; interests?: string[]; atmosphere?: string }) {
    const b = Number(overrides?.budget ?? budget) || 0;
    const d = Math.min(14, Math.max(1, Number(overrides?.days ?? days) || 1));
    const t = Math.min(12, Math.max(1, Number(travellers) || 1));
    if (b <= 0) { setError("Add your total budget so ROAM can find places that fit it."); return; }
    setLoading(true); setError(""); setResults(null);
    try {
      const r = await discover({
        departure: departure.trim() || "Germany",
        totalBudget: b,
        days: d,
        ...(startDate ? { startDate } : {}),
        travellers: t,
        interests: overrides?.interests ?? interests,
        ...(overrides?.atmosphere ?? atmosphere ? { atmosphere: overrides?.atmosphere ?? atmosphere } : {}),
        pace,
        transport,
        weather,
      });
      setResults(r);
    } catch (e) {
      // Signed-out is fine here — Discover needs no account. A failure
      // is the server being unreachable, and the message says so.
      setError(e instanceof ApiError ? e.message : "ROAM can't reach the server right now — try again in a minute.");
    } finally { setLoading(false); }
  }

  function tryExample() {
    setDeparture("Germany"); setBudget("350"); setDays("4"); setTravellers("1");
    setInterests(["Food", "History"]); setAtmosphere("lively");
    search({ budget: "350", days: "4", interests: ["Food", "History"], atmosphere: "lively" });
  }

  function planHref(s: Suggestion): string {
    // Always pass dates: with no start date Create Trip fell back to
    // Mar 14-18 (5 days) while the budget carried over was priced for
    // the days searched. Default start matches Create Trip's own
    // fallback (2027-03-14); end is start + days - 1, so the prefilled
    // trip is exactly the length searched.
    const start = startDate || "2027-03-14";
    const q = new URLSearchParams({
      city: s.city,
      budget: String(s.costs.total),
      travellers: String(travellersNum),
      pace,
      interests: interests.join(","),
      start,
      end: endDateFrom(start, daysNum),
    });
    return `/trips/new?${q.toString()}`;
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="eyebrow">Discover</p>
        <h1 className="page-title mt-1">Where to next?</h1>
        <p className="text-roam-muted mt-1">Tell ROAM your budget and what you love — we&apos;ll suggest places that fit, with reasons and a cost estimate.</p>
      </div>

      <div className="card p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Leaving from</label>
            <input className="input" value={departure} onChange={(e) => setDeparture(e.target.value)} placeholder="Germany" />
          </div>
          <div>
            <label className="label">Total budget (€) — whole trip, for everyone</label>
            <input className="input" type="number" min={1} value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 350" />
            <p className="text-xs text-roam-muted mt-1">Including transport + stay. ≈ €{budgetNum > 0 ? Math.round(budgetNum / daysNum) : 0}/day over {daysNum} {daysNum === 1 ? "day" : "days"}.</p>
          </div>
          <div>
            <label className="label">Trip length (days)</label>
            <input className="input" type="number" min={1} max={14} value={days} onChange={(e) => setDays(e.target.value)} />
          </div>
          <div>
            <label className="label">Travellers</label>
            <input className="input" type="number" min={1} max={12} value={travellers} onChange={(e) => setTravellers(e.target.value)} />
          </div>
          <div>
            <label className="label">Start date (optional)</label>
            <input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div>
            <label className="label">Transport</label>
            <select className="input" value={transport} onChange={(e) => setTransport(e.target.value)}>
              <option value="any">Any — cheapest sensible option</option>
              <option value="flight">Flight</option>
              <option value="train">Train</option>
              <option value="bus">Bus</option>
              <option value="car">Car</option>
            </select>
          </div>
        </div>

        <div>
          <label className="label">What do you love?</label>
          <div className="flex flex-wrap gap-2">
            {INTERESTS.map((i) => (
              <button key={i} type="button" onClick={() => toggleInterest(i)} className={interests.includes(i) ? "btn-primary !py-1.5 !px-3" : "btn-ghost !py-1.5 !px-3"}>{i}</button>
            ))}
          </div>
        </div>

        <div>
          <label className="label">Atmosphere</label>
          <div className="flex flex-wrap gap-2">
            {ATMOSPHERES.map((a) => (
              <button key={a.value} type="button" onClick={() => setAtmosphere(a.value)} className={atmosphere === a.value ? "btn-primary !py-1.5 !px-3" : "btn-ghost !py-1.5 !px-3"}>{a.label}</button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="label">Pace</label>
            <div className="flex gap-2">{["Relaxed", "Balanced", "Packed"].map((p) => (
              <button key={p} type="button" onClick={() => setPace(p)} className={pace === p ? "btn-primary !py-2" : "btn-ghost"}>{p}</button>
            ))}</div>
          </div>
          <div>
            <label className="label">Weather you&apos;d like</label>
            <select className="input" value={weather} onChange={(e) => setWeather(e.target.value)}>
              <option value="any">No preference</option>
              <option value="warm">Warm &amp; sunny</option>
              <option value="cool">Cool</option>
              <option value="cold">Cold &amp; snowy</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="border border-red-200 bg-red-50 rounded-xl px-4 py-3">
            <p className="text-sm font-semibold text-red-800">Couldn&apos;t reach ROAM</p>
            <p className="text-sm text-red-700 mt-0.5">{error}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={loading || !formValid} onClick={() => search()}>
            {loading ? "Looking for places that fit your budget…" : "Find places that fit →"}
          </button>
          <button className="btn-ghost" disabled={loading} onClick={tryExample}>Try: €350 · 4 days from Germany</button>
        </div>
      </div>

      {loading && (
        <div className="card p-6"><p className="text-roam-muted">Looking for places that fit your budget…</p></div>
      )}

      {results && (
        <div className="space-y-4">
          <div>
            {/* The heading never claims they all fit — the fits/over pills
                on each card say that per place. The line under it states
                honestly how many fit, including when none do. */}
            <h2 className="section-title">{results.suggestions.length} places for you</h2>
            <p className="text-sm text-roam-muted mt-1">
              {(() => {
                const fits = results.suggestions.filter((s) => s.costs.total <= budgetNum).length;
                const over = results.suggestions.length - fits;
                if (over === 0) return `All ${fits} fit your €${budgetNum} budget.`;
                if (fits === 0) {
                  const cheapest = Math.min(...results.suggestions.map((s) => s.costs.total));
                  return `None fit your €${budgetNum} budget — the cheapest is €${cheapest - budgetNum} over.`;
                }
                return `${fits} fit your €${budgetNum} budget · ${over} ${over === 1 ? "is" : "are"} over.`;
              })()}{" "}
              {results.source === "offline"
                ? "Built from ROAM's offline guide — not a live AI plan."
                : "Suggested by ROAM AI."}{" "}
              Every price is an estimate — check live prices before booking.
            </p>
          </div>
          {results.suggestions.map((s) => (
            <div key={`${s.city}-${s.country}`} className="card overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.coverUrl || coverFor(s.city)} alt={`${s.city} cover`} className="w-full h-44 object-cover" />
              <div className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="card-title">{s.city}, {s.country}</h3>
                    <p className="text-sm text-roam-muted mt-0.5">{s.travelTime} from {departure.trim() || "Germany"}</p>
                  </div>
                  <span className={`pill !py-1.5 !px-3 ${s.costs.total <= budgetNum ? "!bg-emerald-50 !text-emerald-800" : "!bg-amber-50 !text-amber-800"}`}>
                    {s.costs.total <= budgetNum ? `Fits your €${budgetNum} budget` : `€${s.costs.total - budgetNum} over your €${budgetNum} budget`}
                  </span>
                </div>

                <div className="mt-3 space-y-1">
                  {s.matchReasons.map((r, i) => (
                    <p key={i} className="text-sm text-roam-muted">✓ {r}</p>
                  ))}
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <h4 className="font-semibold text-sm">Estimated cost — €{s.costs.total} total · €{s.costs.perPerson} per person</h4>
                  <p className="text-xs text-roam-muted mt-1">Estimated — check live prices before booking.</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 text-sm">
                    <p className="flex justify-between gap-2"><span className="text-roam-muted">Transport</span><span className="font-semibold">€{s.costs.transport}</span></p>
                    <p className="flex justify-between gap-2"><span className="text-roam-muted">Stay · {Math.max(0, daysNum - 1)} {Math.max(0, daysNum - 1) === 1 ? "night" : "nights"}</span><span className="font-semibold">€{s.costs.stay}</span></p>
                    <p className="flex justify-between gap-2"><span className="text-roam-muted">Daily spend · {daysNum} days</span><span className="font-semibold">€{s.costs.dailySpend}</span></p>
                  </div>
                </div>

                <p className="text-sm text-roam-muted mt-4">{s.weather}</p>
                <h4 className="font-semibold text-sm mt-4 mb-1">Highlights</h4>
                <div className="flex flex-wrap gap-2">{s.highlights.map((h, i) => <span key={i} className="pill !py-1.5 !px-3">{h}</span>)}</div>
                <p className="text-sm text-roam-muted mt-3">Best areas: {s.bestAreas.join(" · ")}</p>

                <div className="mt-5">
                  <Link href={planHref(s)} className="btn-primary">Start planning this trip →</Link>
                </div>
              </div>
            </div>
          ))}
          <p className="text-xs text-roam-muted">Suggestions only, not bookings. Starting a trip just prefills the planner — nothing is created until you confirm it there.</p>
        </div>
      )}

      {!results && !loading && (
        <div className="card p-6">
          <h2 className="card-title">Not sure where to go?</h2>
          <p className="text-sm text-roam-muted mt-1">Start with your budget and a few things you love. ROAM suggests destinations that fit — with reasons, costs and what to do there — and you can turn a favourite into a full trip in one tap.</p>
          <p className="text-sm text-roam-muted mt-2">Already know where you want to go? <Link href="/trips/new" className="text-roam-accent font-medium">Skip discovery and plan a trip →</Link></p>
        </div>
      )}
    </div>
  );
}
