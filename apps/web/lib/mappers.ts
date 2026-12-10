// Shared mappers + tiny date/string helpers used by several pages.
// Extracted 10 Dec 2026 (Wave 2 dedup): mapLiveTrip was copy-pasted into
// 5 pages, fmtDate into 6, cap into 3 and dateForDay into 3 — all
// byte-identical. One copy here, imported everywhere; no behaviour change
// (the inbox copy used `coverUrl || coverFor(city)` — it now uses
// safeCover like every other page, so a stored wrong-city cover is
// corrected instead of shown).
import { safeCover, type Trip } from "./data";

// Backend trips use { id, title, city, country, startDate, endDate,
// coverUrl, budgetTotalEur, members[] }. Map them onto the TripCard shape.
// Budget spent comes from the budget endpoint (the trips list carries no
// budget) — never a placeholder 0 when the API has a real number.
export function mapLiveTrip(t: any): Trip {
  const days = Math.max(1, Math.round((new Date(t.endDate).getTime() - new Date(t.startDate).getTime()) / 86400000) + 1);
  return {
    id: t.id, title: t.title, city: t.city, country: t.country || "",
    startDate: t.startDate, endDate: t.endDate, days,
    budgetTotal: t.budgetTotalEur ?? 0, budgetSpent: 0, budgetEstimated: 0,
    cover: safeCover(t.coverUrl, t.city),
    travellers: (t.members || []).map((m: any) => m.name || "Noor"),
    status: "Planning",
  };
}

// "2027-03-14" -> "14 Mar 2027". Invalid input passes through unchanged.
export function fmtDate(d: string) {
  const dt = new Date(d + "T00:00:00");
  if (isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// "food" -> "Food". Null/undefined -> "".
export function cap(s?: string | null) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

// ISO date of day N (1-based) of a trip starting on startDate.
export function dateForDay(startDate: string, day: number) {
  const d = new Date(startDate);
  d.setDate(d.getDate() + day - 1);
  return d.toISOString().slice(0, 10);
}
