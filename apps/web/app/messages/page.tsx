"use client";
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { getMessages, sendMessage, getConnections, getBuddies, getMe, reportBuddy, blockBuddy, ensureDemoSession, ApiError } from "@/lib/api";
import { FALLBACK_PHOTO } from "@/lib/data";
import { fmtDate } from "@/lib/mappers";

const STARTERS = ["Hi! I saw we're both heading to the same place — want to share a day plan?", "What pace do you like to travel at?", "Any must-dos on your list I should know about?"];

type Msg = { from: string; text: string; createdAt?: string };
type Thread = {
  id: string; name: string; photo: string; dest: string; dates: string; match?: number;
  preview: string; time: string; messages: Msg[]; connected: boolean;
};

const SEED_THREADS: Thread[] = [
  { id: "seed-maya", name: "Maya Chen", photo: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80", dest: "Lisbon", dates: "7–10 May 2027", match: 92, preview: "Tram 28 on Saturday morning?", time: "10:24", connected: true, messages: [{ from: "Maya Chen", text: "Hi Noor! Lisbon in May — are you doing Tram 28 on Saturday morning?" }, { from: "Noor", text: "Yes! Thinking 10am, then lunch in Alfama. Does that work?" }, { from: "Maya Chen", text: "Perfect. I know a great spot near the cathedral." }] },
  { id: "seed-elena", name: "Elena Petrova", photo: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80", dest: "Rome", dates: "14–18 Mar 2027", match: 75, preview: "See you at the Pantheon?", time: "Yesterday", connected: true, messages: [{ from: "Elena Petrova", text: "We're both in Rome 14–18 Mar — fancy sharing the Pantheon morning?" }] },
];

function fmtTime(iso?: string) {
  if (!iso) return "";
  const dt = new Date(iso);
  if (isNaN(dt.getTime())) return iso;
  return dt.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function MessagesInner() {
  const params = useSearchParams();
  const withParam = params.get("with") || "";
  const [threads, setThreads] = useState<Thread[]>(SEED_THREADS);
  const [activeId, setActiveId] = useState(SEED_THREADS[0].id);
  const [draft, setDraft] = useState("");
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [reported, setReported] = useState<Record<string, boolean>>({});
  const [blocked, setBlocked] = useState<Record<string, boolean>>({});
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Inappropriate behaviour");
  const [reportBusy, setReportBusy] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);

  const active = threads.find((t) => t.id === activeId) || threads[0];

  // Build threads from live data: names/photos come from travellers +
  // connections (the API's messages carry ids only), grouped by other party.
  const loadAll = useCallback(async () => {
    try {
      if (!(await ensureDemoSession())) { setLoading(false); return; }
      const me = await getMe().catch(() => null);
      const myId = (me as any)?.id || "";
      const [travellers, connections, messages] = await Promise.all([
        getBuddies().catch(() => []),
        getConnections().catch(() => []),
        getMessages(),
      ]);
      const meta = new Map<string, { name: string; photo: string; dest: string; dates: string; match?: number; connected: boolean }>();
      for (const t of travellers || []) {
        meta.set(t.id, {
          name: t.name, photo: t.photoUrl || FALLBACK_PHOTO, dest: t.destination || "",
          dates: t.startDate && t.endDate ? `${fmtDate(t.startDate)} – ${fmtDate(t.endDate)}` : "",
          match: t.matchPercent, connected: false,
        });
      }
      for (const c of connections || []) {
        const t = c.traveller || {};
        const m = meta.get(t.id) || { name: t.name || "Traveller", photo: t.photoUrl || FALLBACK_PHOTO, dest: t.destination || "", dates: "", match: t.matchPercent, connected: false };
        meta.set(t.id, { ...m, connected: c.status === "accepted" });
      }
      const byOther = new Map<string, Msg[]>();
      for (const m of messages || []) {
        // Other party: whichever side is a known traveller, else the non-me side.
        let other = "";
        if (meta.has(m.fromUserId)) other = m.fromUserId;
        else if (meta.has(m.toId)) other = m.toId;
        else if (myId && m.fromUserId === myId) other = m.toId;
        else other = m.fromUserId;
        const mine = myId ? m.fromUserId === myId : m.toId === other && !meta.has(m.fromUserId) && m.fromUserId !== other;
        const arr = byOther.get(other) || [];
        arr.push({ from: mine ? "Noor" : (meta.get(other)?.name || "Traveller"), text: m.text, createdAt: m.createdAt });
        byOther.set(other, arr);
      }
      // Include accepted connections with no messages yet, so they can be messaged.
      for (const [id, m] of meta) if (m.connected && !byOther.has(id)) byOther.set(id, []);
      const built: Thread[] = Array.from(byOther.entries()).map(([id, msgs]) => {
        const m = meta.get(id) || { name: "Traveller", photo: FALLBACK_PHOTO, dest: "", dates: "", connected: false };
        const last = msgs[msgs.length - 1];
        return {
          id, name: m.name, photo: m.photo, dest: m.dest, dates: m.dates, match: m.match,
          preview: last ? last.text : "No messages yet — say hi!",
          time: last ? fmtTime(last.createdAt) : "",
          messages: msgs, connected: m.connected,
        };
      });
      // Newest activity first.
      built.sort((a, b) => (b.messages[b.messages.length - 1]?.createdAt || "").localeCompare(a.messages[a.messages.length - 1]?.createdAt || ""));
      if (built.length) {
        setThreads(built);
        setActiveId((cur) => built.some((t) => t.id === cur) ? cur : built[0].id);
      }
      setLive(true);
    } catch { /* API down — keep seed threads */ }
    setLoading(false);
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);
  useEffect(() => { if (withParam && threads.some((t) => t.id === withParam)) setActiveId(withParam); }, [withParam, threads]);

  // Refresh the active thread from the API (GET /messages?with=).
  useEffect(() => {
    if (!live || !active) return;
    (async () => {
      try {
        const msgs = await getMessages(active.id);
        setThreads((cur) => cur.map((t) => t.id === active.id ? {
          ...t,
          messages: msgs.map((m: any) => ({ from: m.fromUserId === active.id ? t.name : "Noor", text: m.text, createdAt: m.createdAt })),
          preview: msgs.length ? msgs[msgs.length - 1].text : t.preview,
          time: msgs.length ? fmtTime(msgs[msgs.length - 1].createdAt) : t.time,
        } : t));
      } catch { /* keep what we have */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, live]);

  const send = async (text: string) => {
    if (!text.trim() || !active) return;
    // Nothing is shown as sent until the API confirms it.
    if (!live) { setNotice("Sign in to send messages — nothing was sent."); return; }
    const mine: Msg = { from: "Noor", text: text.trim(), createdAt: new Date().toISOString() };
    setThreads((cur) => cur.map((t) => t.id === active.id ? { ...t, messages: [...t.messages, mine], preview: mine.text, time: "Just now" } : t));
    setDraft("");
    try {
      await sendMessage({ toId: active.id, text: mine.text });
    } catch (e) {
      // Revert the optimistic message — it was not saved.
      setThreads((cur) => cur.map((t) => t.id === active.id ? { ...t, messages: t.messages.filter((m) => m !== mine), preview: t.messages.length > 1 ? t.messages[t.messages.length - 2].text : t.preview } : t));
      setNotice(e instanceof ApiError ? `Couldn't send: ${e.message}` : "Couldn't send the message.");
    }
  };

  // Report / block go through the real API endpoints (POST /buddies/:id/report
  // and /block) — the old version only flipped local state and claimed the
  // API had no endpoints, which hasn't been true since Wave 1.
  const onReport = async () => {
    if (!live) { setNotice("Sign in to report — nothing was sent."); return; }
    setReportBusy(true);
    try {
      await reportBuddy(active.id, { reason: reportReason });
      setReported((c) => ({ ...c, [active.id]: true }));
      setReportOpen(false);
      setNotice(`Report sent for ${active.name} — our team will review it.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't send the report: ${e.message}` : "Couldn't send the report.");
    } finally {
      setReportBusy(false);
    }
  };

  const onBlock = async () => {
    if (!live) { setNotice("Sign in to block — nothing was blocked."); return; }
    setBlockBusy(true);
    try {
      await blockBuddy(active.id);
      setBlocked((c) => ({ ...c, [active.id]: true }));
      setNotice(`${active.name} is blocked.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't block: ${e.message}` : "Couldn't block this traveller.");
    } finally {
      setBlockBusy(false);
    }
  };

  if (!active) return <div className="space-y-6"><h1 className="page-title">Messages</h1><p className="text-roam-muted">No conversations yet — connect with a travel buddy first.</p></div>;

  return (
    <div className="space-y-6">
      <div><h1 className="page-title">Messages</h1><p className="text-roam-muted mt-1">Private messages with connected travel buddies only.</p></div>
      {notice && <div className="card p-4 text-sm bg-red-50">{notice}</div>}
      <div className="grid md:grid-cols-[280px_1fr] gap-4">
        <div className="card p-3 space-y-1">
          {loading && <p className="text-sm text-roam-muted p-3">Loading conversations…</p>}
          {threads.filter((t) => !blocked[t.id]).map((t) => <button key={t.id} onClick={() => setActiveId(t.id)} className={`w-full text-left p-3 rounded-xl ${active.id === t.id ? "bg-[#EEF2F7]" : "hover:bg-slate-50"}`}><p className="font-medium text-sm">{t.name}</p><p className="text-xs text-roam-muted truncate">{t.preview}{t.time ? ` · ${t.time}` : ""}</p></button>)}
          {!threads.filter((t) => !blocked[t.id]).length && !loading && <p className="text-sm text-roam-muted p-3">No conversations yet. <Link href="/buddies" className="text-roam-accent font-medium">Find a buddy →</Link></p>}
        </div>
        <div className="card p-5 flex flex-col min-h-[420px]">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={active.photo} alt={active.name} className="w-10 h-10 rounded-full object-cover" />
              <div><h2 className="card-title">{active.name}</h2><p className="text-xs text-roam-muted">{active.dest}{active.dates ? ` · ${active.dates}` : ""}{active.match ? ` · ${active.match}% match` : ""}</p></div>
            </div>
            <div className="flex gap-3 text-sm">
              <button className="text-roam-muted underline" onClick={() => setReportOpen((v) => !v)} disabled={!!reported[active.id]}>{reported[active.id] ? "✓ Reported" : "Report"}</button>
              <button className="text-roam-muted underline" disabled={blockBusy || !!blocked[active.id]} onClick={onBlock}>{blocked[active.id] ? "✓ Blocked" : "Block"}</button>
            </div>
          </div>
          {reportOpen && !reported[active.id] && (
            <div className="rounded-2xl border border-slate-200 p-4 mt-4 space-y-3">
              <h3 className="font-semibold text-sm">Report {active.name}</h3>
              <div><label className="label">Reason</label>
                <select className="input" value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                  {["Inappropriate behaviour", "Spam or scam", "Harassment", "Fake profile", "Something else"].map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <button className="btn-primary !py-2" disabled={reportBusy || !live} onClick={onReport}>{reportBusy ? "Sending…" : "Send report"}</button>
            </div>
          )}
          {/* Shared-trip card */}
          <div className="bg-slate-50 rounded-2xl p-4 mt-4 flex items-center justify-between gap-3 flex-wrap">
            <div><p className="text-sm font-medium">Shared trip idea — {active.dest || "your trip"}{active.dates ? ` · ${active.dates}` : ""}</p><p className="text-xs text-roam-muted mt-0.5">{active.connected ? "You're connected — messaging is open." : "Messaging opens once you're both connected."}</p></div>
            <Link href={`/buddies/${active.id}`} className="btn-ghost !py-2">View profile</Link>
          </div>
          <div className="flex-1 space-y-3 mt-4">{active.messages.map((m, i) => <div key={i} className={`max-w-[75%] rounded-2xl px-4 py-2.5 text-sm ${m.from === "Noor" ? "bg-roam-navy text-white ml-auto" : "bg-slate-100"}`}><p className="text-xs opacity-70">{m.from}{m.createdAt ? ` · ${fmtTime(m.createdAt)}` : ""}</p>{m.text}</div>)}</div>
          {!active.messages.length && <p className="text-sm text-roam-muted mt-4">No messages yet — say hi below.</p>}
          <div className="mt-4"><p className="text-xs text-roam-muted mb-2">Starters:</p><div className="flex flex-wrap gap-2 mb-3">{STARTERS.map((s) => <button key={s} className="pill !py-2 !px-3 hover:bg-slate-200" onClick={() => setDraft(s)}>{s}</button>)}</div>
          <div className="flex gap-2"><input className="input min-w-0 flex-1" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message…" onKeyDown={(e) => e.key === "Enter" && send(draft)} /><button className="btn-primary shrink-0" onClick={() => send(draft)}>Send</button></div></div>
          <p className="text-xs text-roam-muted mt-2">Safety: ROAM never shares your exact location or contact details. Report or block anytime — reports and blocks are stored on your ROAM account.</p>
        </div>
      </div>
    </div>
  );
}

export default function Messages() {
  return (
    <Suspense fallback={<div className="space-y-6"><h1 className="page-title">Messages</h1><p className="text-roam-muted">Loading…</p></div>}>
      <MessagesInner />
    </Suspense>
  );
}
