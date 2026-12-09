"use client";
import { useEffect, useMemo, useState } from "react";
import { REMINDERS, TRIPS } from "@/lib/data";
import { getReminders, createReminder, updateReminder, deleteReminder, remindersIcsUrl, getTrips, ensureDemoSession, ApiError } from "@/lib/api";

// Live Reminder: { id, title, tripId, dueDate, leadDays, category, status } — status: pending | done | overdue.
// Unified UI shape; seed items are mapped onto it (their original group is kept as a fallback hint).
type Item = {
  id: string; title: string; tripId?: string | null; tripTitle: string;
  dueDate: string; leadDays: number; category: string; status: string; seedGroup?: string;
};

const GROUPS = ["Overdue", "Today & tomorrow", "This week", "Later", "Done"] as const;
const LEAD_OPTIONS = [
  { label: "3 days before", days: 3 },
  { label: "1 week before", days: 7 },
  { label: "2 weeks before", days: 14 },
  { label: "1 month before", days: 30 },
];

function leadLabel(days: number) {
  return LEAD_OPTIONS.find((o) => o.days === days)?.label || `${days} days before`;
}
function todayStr() {
  const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function addDays(iso: string, n: number) {
  const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function groupOf(it: Item): (typeof GROUPS)[number] {
  if (it.status === "done") return "Done";
  if (it.seedGroup && !it.id.startsWith("live-")) return it.seedGroup as (typeof GROUPS)[number];
  const today = todayStr();
  if (it.status === "overdue" || it.dueDate < today) return "Overdue";
  const diff = Math.round((new Date(`${it.dueDate}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000);
  if (diff <= 1) return "Today & tomorrow";
  if (diff <= 7) return "This week";
  return "Later";
}

export default function Reminders() {
  const [items, setItems] = useState<Item[]>(REMINDERS.map((r) => ({
    id: r.id, title: r.title, tripTitle: r.trip, dueDate: r.due,
    leadDays: LEAD_OPTIONS.find((o) => o.label === r.lead)?.days ?? 7,
    category: "general", status: r.group === "Done" ? "done" : "pending", seedGroup: r.group,
  })));
  const [trips, setTrips] = useState<{ id: string; title: string }[]>(TRIPS.map((t) => ({ id: t.id, title: t.title })));
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [tripFilter, setTripFilter] = useState("all");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("2027-03-10");
  const [tripId, setTripId] = useState("");
  const [leadDays, setLeadDays] = useState(7);

  const tripTitleById = useMemo(() => new Map(trips.map((t) => [t.id, t.title])), [trips]);

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) { setLoading(false); return; }
        const [liveReminders, liveTrips] = await Promise.all([getReminders(), getTrips()]);
        if (liveTrips?.length) setTrips(liveTrips.map((t: any) => ({ id: t.id, title: t.title })));
        const titles = new Map((liveTrips || []).map((t: any) => [t.id, t.title]));
        setItems((liveReminders || []).map((r: any) => ({
          id: r.id, title: r.title, tripId: r.tripId ?? null,
          tripTitle: (r.tripId && titles.get(r.tripId)) || r.trip?.title || "No trip",
          dueDate: r.dueDate, leadDays: r.leadDays ?? 7, category: r.category || "general",
          status: r.status || "pending", seedGroup: undefined,
        } as Item)));
        setLive(true);
      } catch { /* API down — keep seed data */ }
      setLoading(false);
    })();
  }, []);

  const visible = tripFilter === "all" ? items : items.filter((i) => i.tripId === tripFilter || i.tripTitle === tripFilter);

  async function onAdd() {
    if (!title.trim()) return;
    const body = { title: title.trim(), tripId: tripId || undefined, dueDate, leadDays, category: "general" };
    const optimistic: Item = { id: `local-${Date.now()}`, title: body.title, tripId: tripId || null, tripTitle: tripId ? (tripTitleById.get(tripId) || "Trip") : "No trip", dueDate, leadDays, category: "general", status: "pending" };
    setItems((cur) => [...cur, optimistic]); setTitle("");
    if (!live) { setNotice("Added locally — start the API and it will be saved to ROAM."); return; }
    try {
      const saved = await createReminder(body);
      setItems((cur) => cur.map((x) => x.id === optimistic.id ? { ...optimistic, id: saved.id, tripId: saved.tripId ?? null } : x));
      setNotice(`Reminder “${saved.title}” saved.`);
    } catch (e) {
      setItems((cur) => cur.filter((x) => x.id !== optimistic.id));
      setNotice(e instanceof ApiError ? `Couldn't save reminder: ${e.message}` : "Couldn't save reminder.");
    }
  }

  async function patch(id: string, body: any, okMsg: string) {
    const prev = items;
    setItems((cur) => cur.map((x) => x.id === id ? { ...x, ...body, status: body.status ?? x.status, dueDate: body.dueDate ?? x.dueDate } : x));
    if (!live) { setNotice("Changed locally — start the API for it to stick."); return; }
    try {
      const saved = await updateReminder(id, body);
      setItems((cur) => cur.map((x) => x.id === id ? { ...x, status: saved.status, dueDate: saved.dueDate, title: saved.title, leadDays: saved.leadDays ?? x.leadDays } : x));
      setNotice(okMsg);
    } catch (e) {
      setItems(prev);
      setNotice(e instanceof ApiError ? `Couldn't update reminder: ${e.message}` : "Couldn't update reminder.");
    }
  }

  async function onDelete(id: string) {
    const prev = items;
    setItems((cur) => cur.filter((x) => x.id !== id));
    if (!live) { setNotice("Deleted locally — start the API for it to stick."); return; }
    try { await deleteReminder(id); setNotice("Reminder deleted."); }
    catch (e) { setItems(prev); setNotice(e instanceof ApiError ? `Couldn't delete reminder: ${e.message}` : "Couldn't delete reminder."); }
  }

  async function exportIcs() {
    // Live: GET /reminders/export.ics (needs the bearer token, so fetch it rather than a plain link).
    if (live) {
      try {
        const res = await fetch(remindersIcsUrl(), { headers: { Authorization: `Bearer ${localStorage.getItem("roam_token") || ""}` } });
        if (!res.ok) throw new Error(`Export failed (${res.status})`);
        const blob = await res.blob();
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "roam-reminders.ics"; a.click();
        return;
      } catch { /* fall through to a local export of what's on screen */ }
    }
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ROAM//Reminders//EN", ...items.filter((i) => i.status !== "done").map((i) => ["BEGIN:VEVENT", `UID:${i.id}@roam.app`, `DTSTART:${i.dueDate.replaceAll("-", "")}T090000Z`, `SUMMARY:${i.title} — ${i.tripTitle}`, "END:VEVENT"].join("\r\n")), "END:VCALENDAR"].join("\r\n");
    const blob = new Blob([lines], { type: "text/calendar" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "roam-reminders.ics"; a.click();
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start flex-wrap gap-2"><div><h1 className="text-3xl font-bold">Reminders</h1><p className="text-roam-muted mt-1">Grouped by when they&apos;re due — with lead times, so nothing sneaks up on you.{live ? "" : " (Showing saved data — start the API for live reminders.)"}</p></div><button className="btn-ghost" onClick={exportIcs}>Export .ics ↓</button></div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      <div className="card p-4 flex gap-2 flex-wrap items-end">
        <div className="flex-1 min-w-[200px]"><label className="label">New reminder</label><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New reminder — e.g. Book airport transfer" /></div>
        <div><label className="label">Trip</label><select className="input !w-auto" value={tripId} onChange={(e) => setTripId(e.target.value)}><option value="">No trip</option>{trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></div>
        <div><label className="label">Due date</label><input type="date" className="input !w-auto" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></div>
        <div><label className="label">Lead time</label><select className="input !w-auto" value={leadDays} onChange={(e) => setLeadDays(Number(e.target.value))}>{LEAD_OPTIONS.map((o) => <option key={o.days} value={o.days}>{o.label}</option>)}</select></div>
        <button className="btn-primary" onClick={onAdd}>Add reminder</button>
      </div>
      <div className="flex gap-2 items-center flex-wrap">
        <span className="text-sm text-roam-muted">Filter by trip:</span>
        <select className="input !w-auto" value={tripFilter} onChange={(e) => setTripFilter(e.target.value)}>
          <option value="all">All trips</option>
          {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
        {loading && <span className="text-sm text-roam-muted">Loading reminders…</span>}
      </div>
      {GROUPS.map((g) => (
        <section key={g}><h2 className="font-semibold mb-2">{g} <span className="pill ml-1">{visible.filter((i) => groupOf(i) === g).length}</span></h2>
          <div className="space-y-2">{visible.filter((i) => groupOf(i) === g).map((i) => (
            <div key={i.id} className="card p-4 flex items-center justify-between gap-3 flex-wrap">
              <div><p className="font-medium">{i.title}</p><p className="text-sm text-roam-muted">{i.tripTitle} · due {i.dueDate} · lead time: {leadLabel(i.leadDays)}{i.category && i.category !== "general" ? ` · ${i.category}` : ""}</p></div>
              <div className="flex gap-2 flex-wrap">
                {g !== "Done" && <button className="btn-ghost !py-1.5" onClick={() => patch(i.id, { dueDate: addDays(i.dueDate, 7) }, `Postponed “${i.title}” by a week — now due ${addDays(i.dueDate, 7)}.`) }>Postpone +7 days</button>}
                {g !== "Done" ? <button className="btn-ghost !py-1.5" onClick={() => patch(i.id, { status: "done" }, `“${i.title}” marked done.`)}>Mark done</button> : <button className="btn-ghost !py-1.5" onClick={() => patch(i.id, { status: "pending" }, `“${i.title}” reopened.`)}>Reopen</button>}
                <button className="btn-ghost !py-1.5 !text-red-600" onClick={() => onDelete(i.id)}>Delete</button>
              </div>
            </div>))}
            {!visible.some((i) => groupOf(i) === g) && <p className="text-sm text-roam-muted">Nothing here.</p>}
          </div>
        </section>
      ))}
      <p className="text-xs text-roam-muted">Export downloads a .ics file from the live API ({remindersIcsUrl()}) when ROAM is reachable, otherwise from what&apos;s shown on screen.</p>
    </div>
  );
}
