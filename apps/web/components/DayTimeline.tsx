"use client";
import type { ItineraryEntry } from "@/lib/data";

export default function DayTimeline({ entries, day, onEdit, onDelete }: {
  entries: ItineraryEntry[]; day: number;
  onEdit?: (e: ItineraryEntry) => void; onDelete?: (e: ItineraryEntry) => void;
}) {
  const list = entries.filter((e) => e.day === day).sort((a, b) => a.time.localeCompare(b.time));
  if (!list.length) return <div className="card p-6 text-sm text-roam-muted">Nothing planned for Day {day} yet — add your first stop below.</div>;
  return (
    <ol className="relative border-l-2 border-slate-200 ml-3 space-y-5">
      {list.map((e) => (
        <li key={e.id} className="pl-6 relative">
          <span className="absolute -left-[9px] top-1 w-4 h-4 rounded-full bg-roam-accent border-2 border-white shadow" />
          <div className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-roam-navy">{e.time} <span className="pill ml-1">{e.kind}</span></p>
                <h4 className="font-semibold mt-1">{e.title}</h4>
                {e.place && <p className="text-sm text-roam-muted">{e.place}</p>}
                {e.notes && <p className="text-sm text-roam-muted mt-1">{e.notes}</p>}
                <p className="text-xs text-roam-muted mt-2">
                  {e.durationMin ? `${e.durationMin} min` : ""}{e.walkMin ? ` · ${e.walkMin} min walk` : ""}{e.cost !== undefined ? ` · ${e.cost === 0 ? "Free" : `€${e.cost}`}` : ""}
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                {onEdit && <button className="btn-ghost !px-3 !py-1.5" onClick={() => onEdit(e)}>Edit</button>}
                {onDelete && <button className="btn-ghost !px-3 !py-1.5 !text-red-600" onClick={() => onDelete(e)}>Delete</button>}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
