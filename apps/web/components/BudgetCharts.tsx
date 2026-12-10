"use client";
// Donut + bars drawn as plain SVG — no chart library needed.
// "Planned" is the live cost of the activities on the plan
// (estimate.activitiesCostEur) — a real number from the itinerary. The old
// "Estimated" line showed a stored seed number (€740 for Rome) that never
// updated and disagreed with the estimate split below it (which sums to the
// total), so the page showed two different "estimated" figures.
export function Donut({ spent, total, planned }: { spent: number; total: number; planned?: number }) {
  const pct = total ? Math.min(1, spent / total) : 0;
  const r = 70, c = 2 * Math.PI * r;
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
      <svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label={`€${spent} of €${total} spent`}>
        <circle cx="90" cy="90" r={r} fill="none" stroke="#EEF2F7" strokeWidth="18" />
        <circle cx="90" cy="90" r={r} fill="none" stroke="#5478A5" strokeWidth="18" strokeDasharray={`${c * pct} ${c}`} strokeLinecap="round" transform="rotate(-90 90 90)" />
        <text x="90" y="86" textAnchor="middle" fontSize="22" fontWeight="600" fill="#172B4D">€{spent}</text>
        <text x="90" y="106" textAnchor="middle" fontSize="12" fill="#667085">of €{total}</text>
      </svg>
      <div className="space-y-2 text-sm">
        <p><span className="inline-block w-3 h-3 rounded-full bg-roam-accent mr-2" />Spent €{spent}</p>
        {planned != null && <p><span className="inline-block w-3 h-3 rounded-full bg-slate-200 mr-2" />Planned €{planned}</p>}
        <p><span className="inline-block w-3 h-3 rounded-full bg-emerald-400 mr-2" />Left €{Math.max(0, total - spent)}</p>
      </div>
    </div>
  );
}
export function Bars({ rows }: { rows: { label: string; value: number; max: number }[] }) {
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="flex justify-between text-sm"><span>{r.label}</span><span className="text-roam-muted">€{r.value}</span></div>
          <div className="h-2.5 bg-slate-100 rounded-full mt-1"><div className="h-2.5 bg-roam-navy rounded-full" style={{ width: `${Math.min(100, (r.value / r.max) * 100)}%` }} /></div>
        </div>
      ))}
    </div>
  );
}
export default Donut;
