"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { generateAiPlan, createTrip, addItinerary, createPlace, ensureDemoSession, isSignedIn, ApiError } from "@/lib/api";
import { coverFor } from "@/lib/data";

const INTERESTS = ["Food", "History", "Museums", "Nature", "Nightlife", "Shopping", "Beaches", "Architecture", "Photography", "Local life"];

type PageError = { heading: string; message: string; login?: boolean; tripId?: string };

// Prefill from Discover: /trips/new?city=Prague&budget=340&start=2027-03-14
// &end=2027-03-17&travellers=1&pace=Balanced&interests=Food,History —
// nothing is created here, the user still reviews and confirms.
function CreateTripInner() {
  const router = useRouter();
  const params = useSearchParams();
  const paramDate = (key: string, fallback: string) => {
    const v = params.get(key) || "";
    return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : fallback;
  };
  const paramInterests = (): string[] => {
    const picked = (params.get("interests") || "").split(",").map((s) => s.trim()).filter((s) => INTERESTS.includes(s));
    return picked.length > 0 ? picked : ["Food", "History"];
  };
  const [step, setStep] = useState(1);
  const [city, setCity] = useState(params.get("city")?.trim() || "Rome");
  const [start, setStart] = useState(paramDate("start", "2027-03-14"));
  const [end, setEnd] = useState(paramDate("end", "2027-03-18"));
  const [travellers, setTravellers] = useState(() => {
    const n = Number(params.get("travellers"));
    return Number.isInteger(n) && n >= 1 && n <= 12 ? String(n) : "2";
  });
  const [pace, setPace] = useState(() => {
    const p = params.get("pace") || "";
    return ["Relaxed", "Balanced", "Packed"].includes(p) ? p : "Relaxed";
  });
  const [interests, setInterests] = useState<string[]>(paramInterests);
  // TOTAL trip budget — the whole trip, including flights + hotel. This is
  // the number Noor enters (9 Dec 2026); per-day is only ever derived
  // from it (total ÷ days) and shown, never entered on its own.
  const [budgetTotal, setBudgetTotal] = useState(() => {
    const n = Number(params.get("budget"));
    return Number.isFinite(n) && n > 0 ? String(Math.round(n)) : "400";
  });
  const [style, setStyle] = useState("Relaxed");
  const [mornings, setMornings] = useState("Slow — after 9am");
  const [food, setFood] = useState("Local restaurants & markets");
  const [mustDos, setMustDos] = useState("");
  const [avoid, setAvoid] = useState("Crowded tour groups");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<PageError | null>(null);
  const [plan, setPlan] = useState<any>(null);

  const toggle = (v: string) => setInterests(interests.includes(v) ? interests.filter((x) => x !== v) : [...interests, v]);

  const tripDays = Math.max(1, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000) + 1);
  const totalBudgetNum = Number(budgetTotal) || 400;
  const perDayNum = Math.round(totalBudgetNum / tripDays);

  // Backend contract: POST /ai/plan { destination, startDate, endDate, preferences: { pace: Relaxed|Balanced|Packed, interests (min 2), totalBudget, budgetPerDay, style, mornings, food, mustDos[], avoid[] } }
  // totalBudget is the TOTAL for the whole trip, including flights + hotel — the AI must never treat it as a per-day amount. budgetPerDay is the
  // derived daily allowance (total ÷ days), sent for backward compatibility.
  // -> { plan: { destination, startDate, endDate, days: [{ date, entries: [{ time, title, place, durationMin, costEur, category, notes }], source }], suggestedPlaces: [{ name, category, address, cost }], budgetEstimate: { totalBudgetEur, perDayEur, flightsEur, stayEur, foodEur, transportEur, sightsEur, otherEur, activitiesCostEur }, source: "live" | "offline" } }
  // Normalised here to the page's UI shape { source, places, days: [{ day, date, entries: [{ time, title, kind, durationMin, cost }] }] }.
  // plan.source is the backend's honest label: "live" only when every day
  // came from an LLM, "offline" when any day fell back to the offline
  // guide — an offline plan is never presented as an AI plan.
  const splitList = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

  // Sign-in is the normal unsigned case, not a service failure: never
  // blame the live service when the user simply isn't signed in, and
  // never call ensureDemoSession or the API in that state.
  const signInError = (forSave: boolean): PageError => ({
    heading: forSave ? "Sign in to save this trip" : "Sign in to use ROAM AI",
    message: forSave
      ? "Sign in to save this trip to your account."
      : "Sign in to generate a plan with ROAM AI.",
    login: true,
  });
  const asleepError = (): PageError => ({
    heading: "ROAM AI is waking up",
    message: "The live service may be asleep — try again in a minute.",
  });
  // A 401 from the API means the session is gone — same sign-in panel,
  // never "service asleep". Anything else is a plain failure message.
  const failureError = (e: unknown, forSave: boolean): PageError => {
    if (e instanceof ApiError && e.status === 401) return signInError(forSave);
    return {
      heading: forSave ? "Couldn't save the trip" : "Couldn't build your plan",
      message: e instanceof ApiError ? e.message : forSave ? "The ROAM API is unreachable. Check your connection and try again." : "AI plan generation failed. Try again.",
    };
  };

  async function runAi() {
    setLoading(true); setError(null); setPlan(null);
    try {
      if (!isSignedIn()) { setError(signInError(false)); return; }
      if (!(await ensureDemoSession())) { setError(asleepError()); return; }
      const raw = await generateAiPlan({
        destination: city, startDate: start, endDate: end,
        preferences: {
          pace, interests, totalBudget: totalBudgetNum, budgetPerDay: perDayNum, style, mornings, food,
          mustDos: splitList(mustDos), avoid: splitList(avoid),
        },
      });
      setPlan({
        source: raw.source === "offline" ? "offline" : "live",
        budgetEstimate: raw.budgetEstimate || null,
        places: (raw.suggestedPlaces || []).map((p: any) => ({
          name: p.name, category: p.category, address: p.address,
          // Suggested-place cost arrives as a display string ("€5" /
          // "Free"); keep it as-is for display and for saving.
          costLabel: typeof p.cost === "string" ? p.cost : p.costEur != null ? `€${p.costEur}` : undefined,
        })),
        days: (raw.days || []).map((d: any, i: number) => ({
          day: i + 1, date: d.date, source: d.source,
          entries: (d.entries || []).map((e: any) => ({ time: e.time, title: e.title, place: e.place, kind: e.category, durationMin: e.durationMin, cost: e.costEur ?? e.cost, notes: e.notes })),
        })),
      });
      setStep(3);
    } catch (e) {
      // No fallback plan: the old fallback was a hardcoded Rome plan
      // (Pantheon / Roscioli), which got saved into new trips for other
      // cities — a Lahore trip literally got an Italy itinerary. On failure
      // show the error, stay on preferences, and let the user retry the AI
      // or create an empty trip to fill in manually. Never invent places.
      setError(failureError(e, false));
      setPlan(null);
    } finally { setLoading(false); }
  }

  // City-aware must-do hint — never suggest Rome places for another city.
  const mustDoHint: Record<string, string> = {
    Rome: "Pantheon, Colosseum", Lahore: "Badshahi Mosque", Porto: "Port wine cellar, Dom Luís I Bridge",
    Lisbon: "Tram 28", Kyoto: "Fushimi Inari",
  };
  const mustDoPlaceholder = `Places you definitely want${mustDoHint[city.trim()] ? ` — e.g. ${mustDoHint[city.trim()]}` : ""}`;

  async function createEmptyTrip() {
    setLoading(true); setError(null);
    try {
      if (!isSignedIn()) { setError(signInError(true)); return; }
      if (!(await ensureDemoSession())) { setError(asleepError()); return; }
      const trip = await createTrip({ title: `${city} trip`, destination: city, city, startDate: start, endDate: end, budgetTotalEur: totalBudgetNum });
      router.push(`/trips/${trip.id}`);
    } catch (e) {
      setError(failureError(e, true));
    } finally { setLoading(false); }
  }

  // Step 3 — Create: save the trip, then the day-by-day itinerary, then
  // the AI's suggested places (in parallel, attached to the new trip).
  // If saving places fails entirely, the trip is still saved — show one
  // line with a link to open it instead of failing the create.
  async function createTripWithPlan() {
    setLoading(true); setError(null);
    try {
      if (!isSignedIn()) { setError(signInError(true)); return; }
      if (!(await ensureDemoSession())) { setError(asleepError()); return; }
      const trip = await createTrip({ title: `${city} trip`, destination: city, city, startDate: start, endDate: end, budgetTotalEur: totalBudgetNum });
      for (const d of plan.days || []) {
        for (const e of d.entries || []) {
          await addItinerary(trip.id, { date: d.date, time: e.time, title: e.title, place: e.place || e.title, durationMin: e.durationMin, costEur: e.cost, category: e.kind || "sightseeing", notes: e.notes });
        }
      }
      const places = plan.places || [];
      if (places.length > 0) {
        const results = await Promise.allSettled(
          places.map((p: any) => createPlace({ name: p.name, category: p.category || "sightseeing", address: p.address, cost: p.costLabel, city, tripId: trip.id })),
        );
        if (results.every((r) => r.status === "rejected")) {
          setError({ heading: "Trip saved", message: "Suggested places couldn't be saved — you can add them from Saved Places.", tripId: trip.id });
          return;
        }
      }
      router.push(`/trips/${trip.id}`);
    } catch (e) {
      setError(failureError(e, true));
    } finally { setLoading(false); }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div><p className="eyebrow">Create trip</p><h1 className="page-title mt-1">Plan with ROAM AI</h1><p className="text-roam-muted mt-1">Your preferences first — then ROAM AI suggests places and builds your day-by-day plan.</p></div>
      <div className="flex flex-wrap gap-2">{[1, 2, 3].map((s) => <span key={s} className={`pill !py-1.5 !px-3 ${step >= s ? "!bg-roam-navy !text-white" : ""}`}>Step {s} · {s === 1 ? "Where & when" : s === 2 ? "Your preferences" : "Review AI plan"}</span>)}</div>

      {error && (
        <div className="card p-5 border-red-200 bg-red-50">
          <h3 className="font-semibold text-red-800">{error.heading}</h3>
          <p className="text-sm text-red-700 mt-1">{error.message}</p>
          <div className="flex gap-2 mt-3 flex-wrap">
            {error.login && <Link href="/login" className="btn-primary">Sign in</Link>}
            {error.tripId && <Link href={`/trips/${error.tripId}`} className="btn-primary">Open my trip</Link>}
            {!error.login && !error.tripId && (
              <>
                <button className="btn-primary" onClick={runAi} disabled={loading}>{loading ? "Trying again…" : "Try AI again"}</button>
                <button className="btn-ghost" onClick={createEmptyTrip} disabled={loading}>{loading ? "Creating…" : "Create an empty trip instead"}</button>
              </>
            )}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="card p-6 space-y-4">
          <div><label className="label">Where to?</label><input className="input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Rome, Lisbon, Kyoto…" /></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div><label className="label">Start date</label><input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div><label className="label">End date</label><input type="date" className="input" value={end} onChange={(e) => setEnd(e.target.value)} /></div>
          </div>
          <div><label className="label">Travellers</label><input className="input" value={travellers} onChange={(e) => setTravellers(e.target.value)} /></div>
          <button className="btn-primary" onClick={() => setStep(2)}>Continue to preferences →</button>
        </div>
      )}

      {step === 2 && (
        <div className="card p-6 space-y-5">
          <div><label className="label">Pace</label><div className="flex gap-2">{["Relaxed", "Balanced", "Packed"].map((p) => <button key={p} onClick={() => setPace(p)} className={pace === p ? "btn-primary !py-2" : "btn-ghost"}>{p}</button>)}</div></div>
          <div><label className="label">Interests — pick at least 2</label><div className="flex flex-wrap gap-2">{INTERESTS.map((i) => <button key={i} onClick={() => toggle(i)} className={interests.includes(i) ? "btn-primary !py-1.5 !px-3" : "btn-ghost !py-1.5 !px-3"}>{i}</button>)}</div>{interests.length < 2 && <p className="text-xs text-amber-700 mt-2">Pick at least 2 interests so AI can suggest the right places.</p>}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Total trip budget (€) — whole trip, including flights + hotel</label>
              <input className="input" value={budgetTotal} onChange={(e) => setBudgetTotal(e.target.value)} placeholder="e.g. 800" />
              <p className="text-xs text-roam-muted mt-1">That&apos;s ≈ €{perDayNum}/day over {tripDays} {tripDays === 1 ? "day" : "days"}. Flights + hotel come out of this total — they&apos;re not on top of it.</p>
            </div>
            <div><label className="label">Travel style</label><select className="input" value={style} onChange={(e) => setStyle(e.target.value)}><option>Relaxed</option><option>Culture-first</option><option>Food-first</option><option>Budget</option><option>Luxury</option></select></div>
            <div><label className="label">Mornings</label><select className="input" value={mornings} onChange={(e) => setMornings(e.target.value)}><option>Slow — after 9am</option><option>Early — before 8am</option><option>Flexible</option></select></div>
            <div><label className="label">Food</label><select className="input" value={food} onChange={(e) => setFood(e.target.value)}><option>Local restaurants &amp; markets</option><option>Street food</option><option>Fine dining</option><option>Vegetarian-friendly</option></select></div>
          </div>
          <div><label className="label">Must-dos</label><input className="input" value={mustDos} onChange={(e) => setMustDos(e.target.value)} placeholder={mustDoPlaceholder} /></div>
          <div><label className="label">Things to avoid</label><input className="input" value={avoid} onChange={(e) => setAvoid(e.target.value)} placeholder="Crowds, long queues…" /></div>
          <div className="flex flex-wrap gap-2"><button className="btn-ghost" onClick={() => setStep(1)}>← Back</button><button className="btn-primary" disabled={interests.length < 2 || loading} onClick={runAi}>{loading ? "ROAM AI is building your plan…" : "Ask ROAM AI to build my plan →"}</button></div>
        </div>
      )}

      {step === 3 && plan && (
        <div className="space-y-4">
          <div className="card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={coverFor(city)} alt={`${city} cover`} className="w-full h-44 object-cover" />
            <div className="p-6">
              <h2 className="section-title">{city} — {plan.source === "offline" ? "Offline guide plan" : "AI-suggested plan"}</h2>
              <p className="text-sm text-roam-muted mt-1">{start} – {end} · {pace} pace · €{totalBudgetNum} total trip budget (≈ €{perDayNum}/day, flights + hotel included) · {interests.join(", ")}</p>
              {plan.source === "offline" && (
                <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 mt-3">Built from ROAM&apos;s offline guide for {city} — not a live AI plan.</p>
              )}
              {plan.budgetEstimate && (
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <h3 className="font-semibold">Budget estimate — €{plan.budgetEstimate.totalBudgetEur ?? totalBudgetNum} total</h3>
                  <p className="text-xs text-roam-muted mt-1">Adds up to your total trip budget. Flights + hotel are an estimated allowance inside the total, not live prices.</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-3 text-sm">
                    {[["Flights", plan.budgetEstimate.flightsEur], ["Stay", plan.budgetEstimate.stayEur], ["Food", plan.budgetEstimate.foodEur], ["Transport", plan.budgetEstimate.transportEur], ["Sights", plan.budgetEstimate.sightsEur], ["Other", plan.budgetEstimate.otherEur]].map(([label, value]) => (
                      <p key={label as string} className="flex justify-between gap-2"><span className="text-roam-muted">{label}</span><span className="font-semibold">€{value as number}</span></p>
                    ))}
                  </div>
                </div>
              )}
              <h3 className="font-semibold mt-5 mb-2">Suggested places</h3>
              <p className="text-xs text-roam-muted -mt-1 mb-2">Suggestions only, not bookings.</p>
              <div className="flex flex-wrap gap-2">{(plan.places || []).map((p: any, i: number) => <span key={i} className="pill !py-1.5 !px-3">{p.name} · {p.category}{p.costLabel !== undefined ? ` · ${p.costLabel}` : ""}</span>)}</div>
              <h3 className="font-semibold mt-5 mb-2">Day-by-day (review &amp; edit after creating)</h3>
              {(plan.days || []).map((d: any) => (
                <div key={d.day} className="border-l-2 border-slate-200 ml-2 pl-4 space-y-2 mt-2">
                  <p className="text-sm font-semibold">Day {d.day}</p>
                  {(d.entries || []).map((e: any, i: number) => <p key={i} className="text-sm text-roam-muted">{e.time} — {e.title} <span className="text-roam-muted">({e.kind}{e.cost !== undefined ? ` · €${e.cost}` : ""})</span></p>)}
                </div>
              ))}
              <div className="flex flex-wrap gap-2 mt-6">
                <button className="btn-ghost" onClick={runAi} disabled={loading}>{loading ? "Regenerating…" : "Regenerate"}</button>
                <button className="btn-ghost" onClick={() => setStep(2)}>Edit preferences</button>
                <button className="btn-primary" disabled={loading} onClick={createTripWithPlan}>{loading ? "Creating…" : "Create trip"}</button>
              </div>
              <p className="text-xs text-roam-muted mt-3">Creating saves the trip, its suggested places and the day-by-day itinerary. You can edit every entry afterwards in the Trip Workspace.</p>
            </div>
          </div>
          <Link href="/trips" className="text-sm text-roam-accent">← Back to My Trips</Link>
        </div>
      )}
    </div>
  );
}

// useSearchParams needs a Suspense boundary (same pattern as
// buddies/results and messages).
export default function CreateTrip() {
  return (
    <Suspense fallback={<div className="space-y-6 max-w-3xl"><h1 className="page-title">Plan with ROAM AI</h1><p className="text-roam-muted">Loading…</p></div>}>
      <CreateTripInner />
    </Suspense>
  );
}
