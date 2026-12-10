"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Donut } from "@/components/BudgetCharts";
import { type Trip } from "@/lib/data";
import { mapLiveTrip } from "@/lib/mappers";
import { getTrips, getBudget, addExpense, deleteExpense, ensureDemoSession, ApiError } from "@/lib/api";

// GET /trips/:id/budget -> { budget: { total, estimated, spent, perCategory,
// splits }, expenses: [{ id, tripId, label, amount, category, payer, date, note }],
// estimate: { totalBudgetEur, perDayEur, flightsEur, stayEur, foodEur,
// transportEur, sightsEur, otherEur } } — the estimate split always adds
// up to the total trip budget (see apps/api/src/budgetEstimate.ts).
// Add: POST /trips/:id/budget/expenses { label, amount, category
// (Flights|Stay|Food|Transport|Sights|Other), payer, date?, note? } -> { expense, budget }.
// Delete: DELETE /trips/:id/budget/expenses/:expenseId -> { budget }.
// Spent and totals always come from the API. If the API is unreachable or
// the user is signed out, this page shows an empty state — never seed numbers.
type BudgetView = {
  total: number; estimated: number; spent: number;
  perCategory: Record<string, number>;
  splits: { name: string; amountEur: number }[];
};
type Expense = { id: string; tripId: string; label: string; amount: number; category: string; payer: string; date?: string; note?: string };

const CAT_LABELS: Record<string, string> = {
  Flights: "Flights", Stay: "Stays", Food: "Food", Transport: "Transport", Sights: "Sights", Other: "Other",
};
type BudgetEstimateView = {
  totalBudgetEur: number | null; perDayEur: number | null;
  flightsEur: number; stayEur: number; foodEur: number; transportEur: number; sightsEur: number; otherEur: number;
  activitiesCostEur: number; note: string;
};
// Backend perCategory keys are the display categories (Flights|Stay|Food|
// Transport|Sights|Other). Legacy seed keys (food/sightseeing/…) are normalised.
const PER_CAT_TO_DISPLAY: Record<string, string> = { flights: "Flights", stay: "Stay", food: "Food", transport: "Transport", sightseeing: "Sights", sights: "Sights", other: "Other" };
const EXPENSE_CATEGORIES = ["Flights", "Stay", "Food", "Transport", "Sights", "Other"] as const;
const catLabel = (k: string) => CAT_LABELS[k] || k;

function mapLiveBudget(b: any): BudgetView {
  const perCategory: Record<string, number> = {};
  for (const [k, v] of Object.entries(b.perCategory || {})) perCategory[PER_CAT_TO_DISPLAY[k] || k] = Number(v) || 0;
  return {
    total: b.total ?? 0, estimated: b.estimated ?? 0, spent: b.spent ?? 0,
    perCategory, splits: b.splits || [],
  };
}

export default function Budget() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [trip, setTrip] = useState<Trip | null>(null);
  const [budget, setBudget] = useState<BudgetView | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  // Whole-trip budget estimate (Flights / Stay / Food / Transport /
  // Sights / Other) from the live API — adds up to the total budget.
  // Flights + Stay are an estimated allowance, not live prices.
  const [estimate, setEstimate] = useState<BudgetEstimateView | null>(null);
  const [live, setLive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>("Food");
  const [payer, setPayer] = useState("Noor");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Record<string, boolean>>({});

  async function loadBudget(t: Trip) {
    try {
      const { budget: b, expenses: ex, estimate: est } = await getBudget(t.id);
      setBudget(mapLiveBudget(b));
      setExpenses(ex);
      setEstimate(est || null);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof ApiError ? `Couldn't load this trip's budget: ${e.message}` : "Couldn't load this trip's budget.");
    }
  }

  async function loadAll() {
    setLoading(true);
    setLoadError("");
    try {
      if (!(await ensureDemoSession())) { setLoading(false); return; }
      const liveTrips = await getTrips();
      if (!liveTrips?.length) { setLoading(false); return; }
      const mapped = liveTrips.map(mapLiveTrip);
      setTrips(mapped);
      const rome = mapped.find((t) => t.city === "Rome") || mapped[0];
      setTrip(rome);
      setLive(true);
      await loadBudget(rome);
    } catch {
      setLoadError("Couldn't reach ROAM — check your connection and try again.");
    }
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onTripChange(id: string) {
    const t = trips.find((x) => x.id === id) || trips[0];
    if (!t) return;
    setTrip(t);
    setNotice("");
    setBudget(null);
    setExpenses([]);
    setEstimate(null);
    await loadBudget(t);
  }

  const payers = Array.from(new Set([...(budget?.splits.map((s) => s.name) || []), ...(trip?.travellers || [])]));
  // Spending by category: spent (real, from the API) against the estimated
  // split for the same category — never presented as the same thing.
  const estimateByCat: Record<string, number> = estimate ? {
    Flights: estimate.flightsEur, Stay: estimate.stayEur, Food: estimate.foodEur,
    Transport: estimate.transportEur, Sights: estimate.sightsEur, Other: estimate.otherEur,
  } : {};
  const categoryRows = Array.from(new Set([
    ...Object.keys(budget?.perCategory || {}),
    ...Object.keys(estimateByCat).filter((k) => estimateByCat[k] > 0),
  ])).map((k) => ({
    label: catLabel(k),
    spent: budget?.perCategory[k] || 0,
    estimated: estimateByCat[k] || 0,
  })).sort((a, b) => b.spent - a.spent);
  // Fair split: equal share of what was actually spent, and who owes whom.
  const splitTotal = budget?.splits.reduce((a, s) => a + s.amountEur, 0) || 0;
  const share = budget && budget.splits.length > 1 ? Math.round(splitTotal / budget.splits.length) : 0;
  const owes = (() => {
    if (!budget || budget.splits.length !== 2) return "";
    const [a, b] = budget.splits;
    if (a.amountEur === b.amountEur) return "You're even — split 50/50.";
    const [high, low] = a.amountEur > b.amountEur ? [a, b] : [b, a];
    return `${low.name} owes ${high.name} €${Math.round(high.amountEur - share)} — Split 50/50.`;
  })();
  const left = budget ? Math.max(0, budget.total - budget.spent) : 0;
  const spentPct = budget && budget.total > 0 ? Math.round((budget.spent / budget.total) * 100) : 0;

  async function onAddExpense() {
    const value = Number(amount);
    if (!value || value <= 0) { setNotice("Enter an amount above €0."); return; }
    if (!label.trim()) { setNotice("Give the expense a label, e.g. “Lunch in town”."); return; }
    if (!live || !trip) { setNotice("Sign in to record expenses."); return; }
    setBusy(true);
    try {
      const res = await addExpense(trip.id, {
        label: label.trim(), amount: value, category, payer,
        date: date || undefined, note: note.trim() || undefined,
      });
      setBudget(mapLiveBudget(res.budget));
      setExpenses((cur) => [res.expense, ...cur]);
      setLabel(""); setAmount(""); setDate(""); setNote("");
      setNotice(`Added €${value} — ${label.trim()} (${catLabel(category)}) paid by ${payer}.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't save the expense: ${e.message}` : "Couldn't save the expense.");
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteExpense(ex: Expense) {
    if (!live || !trip) { setNotice("Sign in to delete expenses."); return; }
    setDeleting((cur) => ({ ...cur, [ex.id]: true }));
    try {
      const b = await deleteExpense(trip.id, ex.id);
      setBudget(mapLiveBudget(b));
      setExpenses((cur) => cur.filter((x) => x.id !== ex.id));
      setNotice(`Removed “${ex.label}” (€${ex.amount}) — spent total updated.`);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't delete the expense: ${e.message}` : "Couldn't delete the expense.");
    } finally {
      setDeleting((cur) => ({ ...cur, [ex.id]: false }));
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div><h1 className="page-title">Budget</h1><p className="text-roam-muted mt-1">A little clarity, a lot more freedom.</p></div>
        <p className="text-sm text-roam-muted">Loading your budget…</p>
      </div>
    );
  }

  if (!live || !trip || !budget) {
    return (
      <div className="space-y-6">
        <div><h1 className="page-title">Budget</h1><p className="text-roam-muted mt-1">A little clarity, a lot more freedom.</p></div>
        <div className="card p-8 text-center max-w-xl">
          <h2 className="card-title">Sign in to see your budget</h2>
          <p className="text-sm text-roam-muted mt-2">Your budget lives with your trips — sign in to see what you&apos;ve spent and what&apos;s left.</p>
          {loadError && <p className="text-sm text-roam-muted mt-2">{loadError}</p>}
          <div className="flex gap-2 justify-center mt-4">
            <Link href="/login" className="btn-primary">Sign in</Link>
            <button className="btn-ghost" onClick={loadAll}>Try again</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="page-title">Budget — {trip.title}</h1><p className="text-roam-muted mt-1">A little clarity, a lot more freedom.</p></div>
        <select className="input !w-auto" value={trip.id} onChange={(e) => onTripChange(e.target.value)} aria-label="Trip">
          {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      {loadError && <div className="card p-4 text-sm bg-red-50">{loadError}</div>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-5"><p className="eyebrow">Total budget — whole trip</p><p className="text-2xl font-semibold text-roam-navy mt-2">€{budget.total}</p><p className="text-sm text-roam-muted mt-1">Flights + hotel included{estimate?.perDayEur ? ` · ≈ €${estimate.perDayEur}/day` : ""}</p></div>
        <div className="card p-5"><p className="eyebrow">Planned activities</p><p className="text-2xl font-semibold text-roam-navy mt-2">{estimate ? `€${estimate.activitiesCostEur}` : "—"}</p><p className="text-sm text-roam-muted mt-1">Cost of the activities on your plan</p></div>
        <div className="card p-5"><p className="eyebrow">Spent so far</p><p className="text-2xl font-semibold text-roam-navy mt-2">€{budget.spent}</p><p className="text-sm text-emerald-700">{spentPct}% of your budget</p></div>
        <div className="card p-5 !bg-roam-navy"><p className="eyebrow !text-white/70">Remaining</p><p className="text-2xl font-semibold text-white mt-2">€{left}</p><p className="text-sm text-white/70 mt-1">{left >= 0 && budget.spent <= budget.total ? "On track" : "Over budget"}</p></div>
      </div>
      {estimate && estimate.totalBudgetEur != null && (
        <div className="card p-6">
          <h2 className="card-title">Estimated split — €{estimate.totalBudgetEur} total</h2>
          <p className="text-sm text-roam-muted mt-1">Flights + hotel are an estimate, not live prices.</p>
          <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2 mt-4">
            {[["Flights", estimate.flightsEur], ["Stay", estimate.stayEur], ["Food", estimate.foodEur], ["Transport", estimate.transportEur], ["Sights", estimate.sightsEur], ["Other", estimate.otherEur]].map(([label, value]) => (
              <p key={label as string} className="flex justify-between gap-2 text-sm"><span className="text-roam-muted">{label}</span><span className="font-semibold">€{value as number}</span></p>
            ))}
          </div>
          <p className="text-xs text-roam-muted mt-3">{estimate.note}</p>
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-6"><h2 className="card-title mb-4">Where the money goes</h2><Donut spent={budget.spent} total={budget.total} planned={estimate?.activitiesCostEur} /></div>
        <div className="card p-6">
          <h2 className="card-title mb-4">Spending by category</h2>
          {categoryRows.length ? (
            <div className="space-y-3">
              {categoryRows.map((r) => (
                <div key={r.label}>
                  <div className="flex justify-between text-sm"><span>{r.label}</span><span className="text-roam-muted">€{r.spent} spent of €{r.estimated} estimated</span></div>
                  <div className="h-2.5 bg-slate-100 rounded-full mt-1"><div className="h-2.5 bg-roam-navy rounded-full" style={{ width: `${Math.min(100, (r.spent / Math.max(r.estimated, r.spent, 1)) * 100)}%` }} /></div>
                </div>
              ))}
            </div>
          ) : <p className="text-sm text-roam-muted">No spending recorded by category yet.</p>}
          <h3 className="font-semibold mt-6 mb-2">Better together. Fairly split.</h3>
          {budget.splits.length ? (
            <>
              <p className="text-sm text-roam-muted">{budget.splits.map((s) => `${s.name} paid €${s.amountEur}`).join(" · ")}{share ? ` · Equal share €${share}` : ""}</p>
              {owes && <p className="text-sm mt-2">{owes}</p>}
              {budget.splits.length > 2 && (
                <ul className="text-sm text-roam-muted mt-2 space-y-1">
                  {budget.splits.map((s) => <li key={s.name}>{s.name} paid €{s.amountEur} — {s.amountEur >= share ? `€${s.amountEur - share} over` : `€${share - s.amountEur} under`} their €{share} share.</li>)}
                </ul>
              )}
            </>
          ) : <p className="text-sm text-roam-muted">No spending split yet.</p>}
        </div>
      </div>
      <div className="card p-5">
        <h2 className="card-title">Add an expense</h2>
        <div className="flex flex-wrap gap-2 mt-4 items-end">
          <div><label className="label">Label</label><input className="input w-full sm:!w-56" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Lunch in town" /></div>
          <div><label className="label">Amount (€)</label><input type="number" min="0" step="0.01" className="input w-full sm:!w-32" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="25" /></div>
          <div><label className="label">Category</label><select className="input !w-auto" value={category} onChange={(e) => setCategory(e.target.value as (typeof EXPENSE_CATEGORIES)[number])}>{EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{catLabel(c)}</option>)}</select></div>
          <div><label className="label">Paid by</label><select className="input !w-auto" value={payer} onChange={(e) => setPayer(e.target.value)}>{payers.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
          <div><label className="label">Date</label><input type="date" className="input !w-auto" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label className="label">Note</label><input className="input w-full sm:!w-40" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></div>
          <button className="btn-primary" disabled={busy || !live} onClick={onAddExpense}>{busy ? "Saving…" : "Add expense"}</button>
        </div>
      </div>
      <div className="card p-5">
        <h2 className="card-title">Expenses</h2>
        {expenses.length ? (
          <ul className="divide-y divide-slate-100 mt-2">
            {expenses.map((ex) => (
              <li key={ex.id} className="py-3 flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="font-medium text-sm">{ex.label} <span className="pill ml-1">{catLabel(ex.category)}</span></p>
                  <p className="text-xs text-roam-muted mt-0.5">Paid by {ex.payer}{ex.date ? ` · ${ex.date}` : ""}{ex.note ? ` · ${ex.note}` : ""}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold">€{ex.amount}</span>
                  <button className="text-sm text-roam-muted underline disabled:opacity-50" disabled={!!deleting[ex.id] || !live} onClick={() => onDeleteExpense(ex)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-roam-muted mt-2">No expenses recorded for this trip yet.</p>}
      </div>
    </div>
  );
}
