// One .ics export helper, shared by Calendar and Reminders (Wave 2 dedup:
// both pages had their own copy of the live-fetch + local-build logic).
// The live export goes through the API (needs the bearer token, so it is
// fetched with a timeout rather than a plain link); the local build is
// only used when the API is unreachable, from what's on screen.
import { remindersIcsUrl } from "./api";

// Fetch the live .ics file from the API (30s timeout, like other calls).
export async function fetchLiveIcs(): Promise<Blob> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const token = typeof window === "undefined" ? "" : localStorage.getItem("roam_token") || "";
    const res = await fetch(remindersIcsUrl(), {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return await res.blob();
  } finally {
    clearTimeout(timeout);
  }
}

export type IcsEvent = { id: string; title: string; dueDate: string; summary?: string };

export function buildIcs(events: IcsEvent[]): string {
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ROAM//Calendar//EN",
    ...events.map((e) => [
      "BEGIN:VEVENT",
      `UID:${e.id}@roam.app`,
      `DTSTART:${e.dueDate.replaceAll("-", "")}T090000Z`,
      `SUMMARY:${e.summary ?? e.title}`,
      "END:VEVENT",
    ].join("\r\n")),
    "END:VCALENDAR",
  ];
  return lines.join("\r\n");
}

export function downloadIcs(text: string, filename = "roam-reminders.ics") {
  const blob = new Blob([text], { type: "text/calendar" });
  downloadBlob(blob, filename);
}

export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
}
