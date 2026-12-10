"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createTravelRequest, getTravelRequests, ensureDemoSession, ApiError } from "@/lib/api";
import { fmtDate } from "@/lib/mappers";

const INTERESTS = ["Food", "History", "Museums", "Hiking", "Photography", "Beaches", "Wine", "Markets", "Architecture", "Surf"];
const SHARE_OPTS = ["Share a day plan", "Share meals", "Share transport", "Share a stay"];

type TravelRequest = {
  id: string; destination: string; startDate: string; endDate: string;
  travellers: number; totalBudget?: number; budgetPerDay?: number; interests: string[]; notes?: string; createdAt?: string;
};

function tripDays(startDate: string, endDate: string) {
  const d = Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1;
  return Math.max(1, isNaN(d) ? 1 : d);
}

// Total trip budget (incl. flights + hotel) is what travellers enter;
// per-day is always derived (total ÷ days). Older requests stored only a
// per-day figure — their total is derived the other way (per-day × days).
function budgetText(r: { totalBudget?: number; budgetPerDay?: number; startDate: string; endDate: string }) {
  const days = tripDays(r.startDate, r.endDate);
  const total = r.totalBudget ?? (r.budgetPerDay != null ? Math.round(r.budgetPerDay * days) : null);
  if (total == null) return "";
  return ` · €${total} total · ≈ €${Math.round(total / days)}/day`;
}

export default function CreateTravelRequest() {
  const [step, setStep] = useState(1);
  const [dest, setDest] = useState("Lisbon");
  const [startDate, setStartDate] = useState("2027-05-07");
  const [endDate, setEndDate] = useState("2027-05-10");
  const [pace, setPace] = useState("Relaxed");
  const [about, setAbout] = useState("Slow mornings, long lunches, one big sight a day.");
  const [travellers, setTravellers] = useState(1);
  const [totalBudget, setTotalBudget] = useState("240");
  const days = tripDays(startDate, endDate);
  const perDay = totalBudget ? Math.round(Number(totalBudget) / days) : null;
  const [interests, setInterests] = useState<string[]>(["Food"]);
  const [share, setShare] = useState<string[]>(["Share a day plan"]);
  const [done, setDone] = useState(false);
  const [posting, setPosting] = useState(false);
  const [notice, setNotice] = useState("");
  const [live, setLive] = useState(false);
  const [requests, setRequests] = useState<TravelRequest[]>([]);

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) return;
        const list = await getTravelRequests();
        setRequests(list || []);
        setLive(true);
      } catch { /* API down — list stays empty, posting will report the failure */ }
    })();
  }, []);

  const toggle = (list: string[], v: string, set: (x: string[]) => void) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  async function post() {
    if (!dest.trim() || !startDate || !endDate) { setNotice("Destination and dates are required."); return; }
    if (endDate < startDate) { setNotice("End date must be after the start date."); return; }
    setPosting(true);
    setNotice("");
    try {
      if (!(await ensureDemoSession())) throw new ApiError("ROAM API is unreachable — check your connection and try again.");
      const created = (await createTravelRequest({
        destination: dest.trim(),
        startDate,
        endDate,
        travellers,
        ...(totalBudget ? { totalBudget: Number(totalBudget) } : {}),
        interests,
        notes: `${pace} pace. ${about}${share.length ? ` Open to: ${share.join(", ")}.` : ""}`,
      })) as unknown as TravelRequest;
      setRequests((cur) => [created, ...cur]);
      setLive(true);
      setDone(true);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't post the request: ${e.message}` : "Couldn't post the request.");
    } finally {
      setPosting(false);
    }
  }

  if (done) return (<div className="card p-8 text-center max-w-xl"><h1 className="page-title">Travel request posted</h1><p className="text-roam-muted mt-2">{dest} · {fmtDate(startDate)} – {fmtDate(endDate)} · {pace} pace. Travellers who match will see it in Discovery. You approve every connection — nothing is sent automatically.</p><Link href={`/buddies/results?destination=${encodeURIComponent(dest)}&startDate=${startDate}&endDate=${endDate}`} className="btn-primary inline-block mt-4">See matching travellers →</Link></div>);

  return (
    <div className="space-y-6 max-w-2xl">
      <div><h1 className="page-title">Create Travel Request</h1><p className="text-roam-muted mt-1">4 steps — tell travellers where you&apos;re going and how you like to travel.</p></div>
      <div className="flex flex-wrap gap-2">{[1, 2, 3, 4].map((s) => <span key={s} className={`pill !py-1.5 !px-3 ${step >= s ? "!bg-roam-navy !text-white" : ""}`}>Step {s}</span>)}</div>
      {notice && <div className="card p-4 text-sm bg-red-50">{notice}</div>}
      <div className="card p-6 space-y-4">
        {step === 1 && <><h2 className="card-title">Step 1 — Where &amp; when</h2><div><label className="label">Destination</label><input className="input" value={dest} onChange={(e) => setDest(e.target.value)} /></div><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label className="label">Start date</label><input type="date" className="input" value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div><div><label className="label">End date</label><input type="date" className="input" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></div></div><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div><label className="label">Travellers</label><input type="number" min={1} className="input" value={travellers} onChange={(e) => setTravellers(Math.max(1, Number(e.target.value) || 1))} /></div><div><label className="label">Total trip budget (€)</label><input type="number" min={0} className="input" value={totalBudget} onChange={(e) => setTotalBudget(e.target.value)} placeholder="e.g. 240" /><p className="text-xs text-roam-muted mt-1">Whole trip, flights + hotel included{perDay ? ` · ≈ €${perDay}/day over ${days} days` : ""}</p></div></div></>}
        {step === 2 && <><h2 className="card-title">Step 2 — How you travel</h2><div><label className="label">Pace</label><select className="input" value={pace} onChange={(e) => setPace(e.target.value)}><option>Slow</option><option>Relaxed</option><option>Packed</option></select></div><div><label className="label">About your style</label><textarea className="input" rows={3} value={about} onChange={(e) => setAbout(e.target.value)} /></div><div><label className="label">Interests</label><div className="flex flex-wrap gap-2">{INTERESTS.map((t) => <button key={t} type="button" onClick={() => toggle(interests, t, setInterests)} className={interests.includes(t) ? "pill !py-2 !px-3 !bg-roam-navy !text-white" : "pill !py-2 !px-3"}>{t}</button>)}</div></div></>}
        {step === 3 && <><h2 className="card-title">Step 3 — What you&apos;d like to share</h2><p className="text-sm text-roam-muted">A day plan, meals, a walking tour, transport costs — pick what you&apos;re open to. You can say no to anything later.</p><div className="flex flex-wrap gap-2">{SHARE_OPTS.map((t) => <button key={t} type="button" onClick={() => toggle(share, t, setShare)} className={share.includes(t) ? "pill !py-2 !px-3 !bg-roam-navy !text-white" : "pill !py-2 !px-3"}>{t}</button>)}</div></>}
        {step === 4 && <><h2 className="card-title">Step 4 — Review &amp; post</h2><p className="text-sm"><strong>{dest}</strong> · {fmtDate(startDate)} – {fmtDate(endDate)} · {pace} · {travellers} traveller{travellers === 1 ? "" : "s"}{budgetText({ totalBudget: totalBudget ? Number(totalBudget) : undefined, startDate, endDate })}</p><p className="text-sm text-roam-muted">{about}</p>{interests.length > 0 && <div className="flex flex-wrap gap-1">{interests.map((t) => <span key={t} className="pill">{t}</span>)}</div>}<p className="text-xs text-roam-muted">Your request is visible to matched travellers only. You approve every connection request.</p></>}
        <div className="flex gap-2">{step > 1 && <button className="btn-ghost" onClick={() => setStep(step - 1)}>← Back</button>}{step < 4 ? <button className="btn-primary" onClick={() => setStep(step + 1)}>Continue →</button> : <button className="btn-primary" disabled={posting} onClick={post}>{posting ? "Posting…" : "Post travel request"}</button>}</div>
      </div>

      <div className="card p-6">
        <h2 className="card-title">Your travel requests</h2>
        {requests.length === 0 && <p className="text-sm text-roam-muted mt-2">No travel requests yet.</p>}
        <div className="space-y-3 mt-3">{requests.map((r) => (
          <div key={r.id} className="flex items-center justify-between gap-3 flex-wrap border-b border-slate-50 last:border-0 pb-3 last:pb-0">
            <div><p className="font-medium text-sm">{r.destination} · {fmtDate(r.startDate)} – {fmtDate(r.endDate)}</p><p className="text-xs text-roam-muted">{r.travellers} traveller{r.travellers === 1 ? "" : "s"}{budgetText(r)}{r.interests?.length ? ` · ${r.interests.join(", ")}` : ""}</p>{r.notes && <p className="text-xs text-roam-muted mt-1">{r.notes}</p>}</div>
            <Link href={`/buddies/results?destination=${encodeURIComponent(r.destination)}&startDate=${r.startDate}&endDate=${r.endDate}`} className="btn-ghost !py-2">See matches →</Link>
          </div>))}
        </div>
      </div>
    </div>
  );
}
