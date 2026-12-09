"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { TRIPS, ITINERARY, REMINDERS } from "@/lib/data";
import { getCalendar, remindersIcsUrl, ensureDemoSession } from "@/lib/api";

// GET /calendar?month=YYYY-MM -> { month, trips, reminders }.
// Trip: { id, title, city, country, startDate, endDate, coverUrl, itinerary: [{ date, time, title, place, category }] }.
// Reminder: { id, title, tripId, dueDate, leadDays, category, status }.
// Read-only view over live trips / itinerary / reminders — nothing is invented here.
type CalTrip = { id: string; title: string; city: string; startDate: string; endDate: string; itinerary: { date: string; time: string; title: string; place?: string | null; category?: string }[] };
type CalReminder = { id: string; title: string; tripId?: string | null; dueDate: string; status: string };

function dateStr(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}
function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function seedCalendar(): { trips: CalTrip[]; reminders: CalReminder[] } {
  const trips: CalTrip[] = TRIPS.map((t) => ({
    id: t.id, title: t.title, city: t.city, startDate: t.startDate, endDate: t.endDate,
    itinerary: (ITINERARY[t.id] || []).map((e) => {
      const d = new Date(`${t.startDate}T12:00:00`); d.setDate(d.getDate() + e.day - 1);
      return { date: dateStr(d.getFullYear(), d.getMonth() + 1, d.getDate()), time: e.time, title: e.title, place: e.place, category: e.kind };
    }),
  }));
  const reminders: CalReminder[] = REMINDERS.map((r) => ({ id: r.id, title: r.title, dueDate: r.due, status: r.group === "Done" ? "done" : "pending" }));
  return { trips, reminders };
}

export default function CalendarPage() {
  // Default to March 2027, where the demo trips live (Rome 14–18 Mar).
  const [month, setMonth] = useState("2027-03");
  const [trips, setTrips] = useState<CalTrip[]>(seedCalendar().trips);
  const [reminders, setReminders] = useState<CalReminder[]>(seedCalendar().reminders);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState("2027-03-15");

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        if (!(await ensureDemoSession())) { setLoading(false); return; }
        const data = await getCalendar(month);
        setTrips((data.trips || []).map((t: any) => ({
          id: t.id, title: t.title, city: t.city, startDate: t.startDate, endDate: t.endDate,
          itinerary: (t.itinerary || []).map((e: any) => ({ date: e.date, time: e.time, title: e.title, place: e.place, category: e.category })),
        })));
        setReminders((data.reminders || []).map((r: any) => ({ id: r.id, title: r.title, tripId: r.tripId, dueDate: r.dueDate, status: r.status })));
        setLive(true);
      } catch { /* API down — keep seed data for this month */ }
      setLoading(false);
    })();
  }, [month]);

  const goMonth = (delta: number) => {
    const next = shiftMonth(month, delta);
    setMonth(next);
    setSelected(`${next}-01`);
  };

  const [year, mon] = month.split("-").map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();
  // Monday-start grid: JS getDay() is 0=Sunday.
  const firstWeekday = (new Date(year, mon - 1, 1).getDay() + 6) % 7;
  const cells: (string | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => dateStr(year, mon, i + 1))];

  const tripsOn = (d: string) => trips.filter((t) => t.startDate <= d && d <= t.endDate);
  const entriesOn = (d: string) => trips.flatMap((t) => (t.itinerary || []).filter((e) => e.date === d).map((e) => ({ ...e, trip: t }))).sort((a, b) => a.time.localeCompare(b.time));
  const remindersOn = (d: string) => reminders.filter((r) => r.dueDate === d && r.status !== "done");

  const selectedTrips = tripsOn(selected);
  const selectedEntries = entriesOn(selected);
  const selectedReminders = remindersOn(selected);
  const selectedLabel = new Date(`${selected}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const comingUp = useMemo(() => {
    const from = selected;
    const tripStarts = trips.filter((t) => t.endDate >= from).map((t) => ({ date: t.startDate >= from ? t.startDate : from, label: `${t.title} — ${t.city}`, kind: "Trip" as const, id: `trip-${t.id}` }));
    const remDue = reminders.filter((r) => r.dueDate >= from && r.status !== "done").map((r) => ({ date: r.dueDate, label: r.title, kind: "Reminder" as const, id: `rem-${r.id}` }));
    return [...tripStarts, ...remDue].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [trips, reminders, selected]);

  async function exportIcs() {
    if (live) {
      try {
        const res = await fetch(remindersIcsUrl(), { headers: { Authorization: `Bearer ${localStorage.getItem("roam_token") || ""}` } });
        if (!res.ok) throw new Error(`Export failed (${res.status})`);
        const blob = await res.blob();
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "roam-reminders.ics"; a.click();
        return;
      } catch { /* fall through to a local export of this month's reminders */ }
    }
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ROAM//Calendar//EN", ...reminders.filter((r) => r.status !== "done").map((r) => ["BEGIN:VEVENT", `UID:${r.id}@roam.app`, `DTSTART:${r.dueDate.replaceAll("-", "")}T090000Z`, `SUMMARY:${r.title}`, "END:VEVENT"].join("\r\n")), "END:VCALENDAR"].join("\r\n");
    const blob = new Blob([lines], { type: "text/calendar" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "roam-reminders.ics"; a.click();
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <div><h1 className="page-title">Calendar</h1><p className="text-roam-muted mt-1">Trips, day plans and reminders — in one month view.{live ? "" : " (Showing saved data — start the API for the live calendar.)"}</p></div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost !py-2" onClick={() => goMonth(-1)}>← Prev</button>
          <span className="pill !py-2 !px-3">{monthLabel(month)}</span>
          <button className="btn-ghost !py-2" onClick={() => goMonth(1)}>Next →</button>
          <button className="btn-ghost !py-2" onClick={exportIcs}>Export .ics ↓</button>
        </div>
      </div>
      {loading ? <div className="card p-8 text-center text-roam-muted">Loading calendar…</div> : (
      <div className="card p-5">
        <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-roam-muted mb-2">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d}>{d}</div>)}</div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((d, i) => d === null ? <div key={i} /> : (
            <button key={d} onClick={() => setSelected(d)} className={`min-w-0 aspect-square rounded-xl text-sm p-1.5 text-left align-top overflow-hidden ${selected === d ? "ring-2 ring-roam-accent" : ""} ${tripsOn(d).length ? "bg-[#E3EBF3] font-semibold" : "bg-slate-50 hover:bg-slate-100"}`}>
              <span className="block">{Number(d.slice(-2))}</span>
              {tripsOn(d).map((t) => <span key={t.id} className="block text-[10px] leading-tight text-roam-navy truncate">{t.city}</span>)}
              {remindersOn(d).length > 0 && <><span className="block sm:hidden text-[10px] leading-none text-roam-muted">●</span><span className="hidden sm:block text-[10px] leading-tight text-roam-muted">● {remindersOn(d).length} reminder{remindersOn(d).length > 1 ? "s" : ""}</span></>}
            </button>
          ))}
        </div>
        <p className="text-xs text-roam-muted mt-3">Shaded days = a trip is on. Dot = a reminder is due that day. {trips.filter((t) => t.startDate <= `${month}-31` && t.endDate >= `${month}-01`).length ? trips.filter((t) => t.startDate <= `${month}-31` && t.endDate >= `${month}-01`).map((t) => `${t.title} (${t.startDate} – ${t.endDate})`).join(" · ") : "No trips in this month."}</p>
      </div>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-5">
          <h2 className="card-title">{selectedLabel}</h2>
          {selectedTrips.length === 0 && selectedEntries.length === 0 && selectedReminders.length === 0 && <p className="text-sm text-roam-muted mt-2">Nothing planned this day.</p>}
          {selectedTrips.map((t) => (
            <p key={t.id} className="text-sm mt-2"><span className="pill mr-2">Trip</span><strong>{t.title}</strong> · {t.city} <Link href={`/trips/${t.id}`} className="text-roam-accent font-medium ml-1">Open trip →</Link></p>
          ))}
          {selectedEntries.length > 0 && <div className="mt-3 space-y-1">{selectedEntries.map((e, i) => <p key={i} className="text-sm py-1 border-b border-slate-50 last:border-0"><strong>{e.time}</strong> — {e.title} <span className="text-roam-muted">· {e.trip.city}{e.place ? ` · ${e.place}` : ""}</span></p>)}</div>}
          {selectedReminders.length > 0 && <div className="mt-3"><p className="text-xs font-semibold uppercase tracking-wide text-roam-muted">Reminders due</p>{selectedReminders.map((r) => <p key={r.id} className="text-sm py-1">{r.title} <span className="text-roam-muted">· due {r.dueDate}</span></p>)}</div>}
        </div>
        <div className="card p-5">
          <h2 className="card-title">Coming up</h2>
          {comingUp.length === 0 ? <p className="text-sm text-roam-muted mt-2">Nothing coming up from {selected}.</p> : comingUp.map((c) => (
            <p key={c.id} className="text-sm py-1.5 border-b border-slate-50 last:border-0"><span className="pill mr-2">{c.kind}</span>{c.label} <span className="text-roam-muted">· {c.date}</span></p>
          ))}
          <Link href="/reminders" className="text-sm text-roam-accent font-medium inline-block mt-3">All reminders →</Link>
        </div>
      </div>
      <p className="text-xs text-roam-muted">Selected day: {selectedLabel}. Calendar is a read view — trips, plans and reminders are edited on their own pages.</p>
    </div>
  );
}
