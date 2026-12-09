"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { BUDDIES } from "@/lib/data";
import { getBuddy, getTravelRequests, expressInterest, reportBuddy, blockBuddy, unblockBuddy, getBlockedBuddies, ensureDemoSession, ApiError } from "@/lib/api";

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

function overlapDays(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  const s = Math.max(new Date(aStart).getTime(), new Date(bStart).getTime());
  const e = Math.min(new Date(aEnd).getTime(), new Date(bEnd).getTime());
  return Math.max(0, Math.round((e - s) / 86400000) + 1);
}

export default function BuddyProfile() {
  const { id } = useParams();
  const buddyId = String(id);
  const seed = BUDDIES.find((x) => x.id === buddyId) || BUDDIES[0];
  const [b, setB] = useState<BuddyCard>({
    id: seed.id, name: seed.name, age: seed.age, from: seed.from, trips: seed.trips, rating: seed.rating,
    match: seed.match, tags: seed.tags, bio: seed.bio, photo: seed.photo,
    destination: seed.destination, dates: seed.dates, startDate: "", endDate: "",
  });
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [interested, setInterested] = useState(false);
  const [shared, setShared] = useState(false);
  const [reported, setReported] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("Inappropriate behaviour");
  const [details, setDetails] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockedList, setBlockedList] = useState<any[]>([]);
  // Compatibility breakdown, computed honestly against your latest travel request.
  const [breakdown, setBreakdown] = useState<{ label: string; pct: number; note: string }[] | null>(null);

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) { setLoading(false); return; }
        const t = await getBuddy(buddyId);
        const mapped = mapLiveBuddy(t);
        setB(mapped);
        setLive(true);
        try { setBlockedList(await getBlockedBuddies()); } catch { /* blocked list is optional here */ }
        try {
          const reqs = await getTravelRequests();
          const req = reqs?.[0];
          if (req && mapped.startDate && mapped.endDate) {
            const destPct = req.destination.toLowerCase() === mapped.destination.toLowerCase() ? 100 : 40;
            const overlap = overlapDays(req.startDate, req.endDate, mapped.startDate, mapped.endDate);
            const tripLen = Math.max(1, Math.round((new Date(mapped.endDate).getTime() - new Date(mapped.startDate).getTime()) / 86400000) + 1);
            const datePct = Math.round((overlap / tripLen) * 100);
            const sharedInterests = mapped.tags.filter((tag) => (req.interests || []).some((i: string) => i.toLowerCase() === tag.toLowerCase()));
            const intPct = mapped.tags.length ? Math.round((sharedInterests.length / mapped.tags.length) * 100) : 50;
            setBreakdown([
              { label: "Same destination", pct: destPct, note: req.destination === mapped.destination ? `You both want ${mapped.destination}` : `You asked for ${req.destination}, they want ${mapped.destination}` },
              { label: "Dates overlap", pct: datePct, note: overlap > 0 ? `${overlap} overlapping day${overlap === 1 ? "" : "s"} with your request` : "No date overlap with your latest request" },
              { label: "Shared interests", pct: intPct, note: sharedInterests.length ? sharedInterests.join(", ") : "No shared interests listed yet" },
            ]);
          }
        } catch { /* requests list is optional for the breakdown */ }
      } catch { /* API down or unknown id — keep seed data */ }
      setLoading(false);
    })();
  }, [buddyId]);

  async function onInterested() {
    if (interested) return;
    setInterested(true);
    if (!live) { setNotice("Marked interested locally — start the API to send a real connection request."); return; }
    try {
      await expressInterest(b.id);
      setNotice(`Connection request sent to ${b.name} — pending until they accept. A connection forms only when both sides say yes.`);
    } catch (e) {
      setInterested(false);
      setNotice(e instanceof ApiError ? `Couldn't send the request: ${e.message}` : "Couldn't send the request.");
    }
  }

  async function onReport() {
    if (!live) { setNotice("Start the API to send a report — reports are stored on the server."); return; }
    setReportBusy(true);
    try {
      await reportBuddy(b.id, { reason, details: details.trim() || undefined });
      setReported(true);
      setReportOpen(false);
      setNotice(`Report sent for ${b.name} — our team will review it.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't send the report: ${e.message}` : "Couldn't send the report.");
    } finally {
      setReportBusy(false);
    }
  }

  async function onBlock() {
    if (!live) { setNotice("Start the API to block a traveller — blocks are stored on the server."); return; }
    setBlockBusy(true);
    try {
      await blockBuddy(b.id);
      setBlocked(true);
      setNotice(`${b.name} is blocked.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't block: ${e.message}` : "Couldn't block this traveller.");
    } finally {
      setBlockBusy(false);
    }
  }

  async function onUnblock(id: string, name?: string) {
    if (!live) { setNotice("Start the API to unblock — blocks are stored on the server."); return; }
    setBlockBusy(true);
    try {
      await unblockBuddy(id);
      setBlockedList((cur) => cur.filter((x) => (x.traveller?.id || x.travellerId) !== id));
      if (id === b.id) setBlocked(false);
      setNotice(`${name || "Traveller"} unblocked.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't unblock: ${e.message}` : "Couldn't unblock this traveller.");
    } finally {
      setBlockBusy(false);
    }
  }

  async function onShare() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try { await navigator.clipboard.writeText(url); setShared(true); }
    catch { setNotice(`Profile link: ${url}`); }
  }

  if (blocked) return (
    <div className="space-y-6 max-w-3xl">
      <Link href="/buddies" className="text-sm text-roam-accent">← Back to Discovery</Link>
      <div className="card p-8 text-center"><h1 className="text-2xl font-bold">Traveller blocked</h1><p className="text-roam-muted mt-2">You won&apos;t see {b.name} in Discovery, and they can&apos;t contact you.</p>
        <div className="flex gap-2 justify-center mt-4">
          <button className="btn-primary" disabled={blockBusy || !live} onClick={() => onUnblock(b.id, b.name)}>Unblock {b.name}</button>
          <Link href="/buddies" className="btn-ghost">Back to Discovery</Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 max-w-3xl">
      <Link href="/buddies" className="text-sm text-roam-accent">← Back to Discovery</Link>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      <div className="card overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={b.photo} alt={b.name} className="w-full h-56 object-cover" />
        <div className="p-6">
          <div className="flex justify-between flex-wrap gap-2"><h1 className="text-2xl font-bold">{b.name}, {b.age}</h1><span className="pill !bg-emerald-100 !text-emerald-800 !py-1.5 !px-3">{b.match}% compatibility</span></div>
          <p className="text-roam-muted">{b.from}{b.trips ? ` · ${b.trips} trips` : ""}{b.rating ? ` · ★ ${b.rating}` : ""} · Verified traveller{live ? "" : " · (showing saved data — start the API for the live profile)"}</p>
          {loading && <p className="text-sm text-roam-muted mt-2">Loading profile…</p>}
          <p className="mt-3">{b.bio}</p>
          <div className="flex flex-wrap gap-1.5 mt-3">{b.tags.map((t) => <span key={t} className="pill">{t}</span>)}</div>
          <div className="grid md:grid-cols-2 gap-4 mt-5">
            <div className="bg-slate-50 rounded-2xl p-4"><h3 className="font-semibold text-sm">Travel style</h3><p className="text-sm text-slate-600 mt-1">Relaxed pace, one big sight a day, local food over fine dining. Early-ish mornings, slow evenings.</p></div>
            <div className="bg-slate-50 rounded-2xl p-4"><h3 className="font-semibold text-sm">Looking for</h3><p className="text-sm text-slate-600 mt-1">{b.destination} · {b.dates || (b.startDate ? `${fmtDate(b.startDate)} – ${fmtDate(b.endDate)}` : "")} · share a day plan, a meal, or the whole trip.</p></div>
          </div>
          <div className="bg-slate-50 rounded-2xl p-4 mt-4">
            <h3 className="font-semibold text-sm">Why this match</h3>
            {breakdown ? (
              <div className="space-y-3 mt-3">{breakdown.map((row) => (
                <div key={row.label}>
                  <div className="flex justify-between text-sm"><span>{row.label}</span><span className="font-medium">{row.pct}%</span></div>
                  <div className="h-2 bg-slate-200 rounded-full mt-1"><div className="h-2 bg-roam-navy rounded-full" style={{ width: `${row.pct}%` }} /></div>
                  <p className="text-xs text-roam-muted mt-1">{row.note}</p>
                </div>))}
              </div>
            ) : (
              <p className="text-sm text-slate-600 mt-2">Heading to {b.destination}{b.dates ? ` · ${b.dates}` : ""}{b.tags.length ? ` · into ${b.tags.join(", ")}` : ""}. Overall compatibility {b.match}%.</p>
            )}
          </div>
          <div className="flex gap-2 mt-6 flex-wrap">
            <button className="btn-primary" onClick={onInterested}>{interested ? "✓ Interested — request sent" : "Send connection request"}</button>
            <button className="btn-ghost" onClick={onShare}>{shared ? "✓ Link copied" : "Share profile"}</button>
            <Link href="/messages" className="btn-ghost">Message (after connecting)</Link>
          </div>
          <div className="flex gap-3 mt-4 text-sm">
            <button className="text-roam-muted underline" onClick={() => setReportOpen((v) => !v)} disabled={reported}>{reported ? "✓ Reported — our team will review" : "Report"}</button>
            <button className="text-roam-muted underline" disabled={blockBusy || !live} onClick={onBlock}>Block</button>
          </div>
          {reportOpen && !reported && (
            <div className="rounded-2xl border border-slate-200 p-4 mt-4 space-y-3">
              <h3 className="font-semibold text-sm">Report {b.name}</h3>
              <div><label className="label">Reason</label>
                <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
                  {["Inappropriate behaviour", "Spam or scam", "Harassment", "Fake profile", "Something else"].map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div><label className="label">Details (optional)</label><textarea className="input" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="What happened? Anything that helps the review…" /></div>
              <button className="btn-primary !py-2" disabled={reportBusy || !live} onClick={onReport}>{reportBusy ? "Sending…" : "Send report"}</button>
            </div>
          )}
          <p className="text-xs text-roam-muted mt-3">Safety: ROAM never shares your exact location or contact details. Report or block anytime from this profile. Reports and blocks are stored on your ROAM account.</p>
        </div>
      </div>
      <div className="card p-6">
        <h2 className="font-semibold">Safety &amp; Privacy — Blocked travellers</h2>
        <p className="text-sm text-roam-muted mt-1">Blocked travellers can&apos;t see you in Discovery or message you.</p>
        {live && blockedList.length > 0 ? (
          <ul className="divide-y divide-slate-100 mt-3">
            {blockedList.map((entry: any) => {
              const t = entry.traveller || {};
              const bid = t.id || entry.travellerId || entry.block?.travellerId || "";
              return (
                <li key={bid || entry.block?.id || t.name} className="py-3 flex items-center justify-between gap-3">
                  <div><p className="font-medium text-sm">{t.name || "Traveller"}</p><p className="text-xs text-roam-muted">{t.homeCity || ""}{t.destination ? ` · heading to ${t.destination}` : ""}</p></div>
                  <button className="btn-ghost !py-2" disabled={blockBusy} onClick={() => onUnblock(bid, t.name)}>Unblock</button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-roam-muted mt-3">{live ? "You haven't blocked anyone." : "Start the API to see your blocked list."}</p>
        )}
      </div>
    </div>
  );
}
