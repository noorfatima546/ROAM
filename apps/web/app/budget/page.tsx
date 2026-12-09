"use client";
import { useEffect, useState } from "react";
import { Donut, Bars } from "@/components/BudgetCharts";
import { TRIPS, coverFor, safeCover, type Trip } from "@/lib/data";
import { getTrips, getBudget, addExpense, deleteExpense, ensureDemoSession, ApiError } from "@/lib/api";

// GET /trips/:id/budget -> { budget: { total, estimated, spent, perCategory,
// splits }, expenses: [{ id, tripId, label, amount, category, payer, date, note }] }.
// Add: POST /trips/:id/budget/expenses { label, amount, category
// (Stay|Food|Transport|Sights|Other), payer, date?, note? } -> { expense, budget }.
// Delete: DELETE /trips/:id/budget/expenses/:expenseId -> { budget }.
type BudgetView = {
  total: number; estimated: number; spent: number;
  perCategory: Record<string, number>;
  splits: { name: string; amountEur: number }[];
};
type Expense = { id: string; tripId: string; label: string; amount: number; category: string; payer: string; date?: string; note?: string };

const CAT_LABELS: Record<string, string> = {
  Stay: "Stays", Food: "Food", Transport: "Transport", Sights: "Sights", Other: "Other", Flights: "Flights",
};
type BudgetEstimateView = {
  totalBudgetEur: number | null; perDayEur: number | null;
  flightsEur: number; stayEur: number; foodEur: number; transportEur: number; sightsEur: number; otherEur: number;
  activitiesCostEur: number; note: string;
};
// Backend perCategory keys are the display categories (Stay|Food|Transport|
// Sights|Other). Legacy seed keys (food/sightseeing/…) are normalised to those.
const PER_CAT_TO_DISPLAY: Record<string, string> = { stay: "Stay", food: "Food", transport: "Transport", sightseeing: "Sights", sights: "Sights", other: "Other" };
const EXPENSE_CATEGORIES = ["Stay", "Food", "Transport", "Sights", "Other"] as const;
const catLabel = (k: string) => CAT_LABELS[k] || k;

function mapLiveBudget(b: any): BudgetView {
  const perCategory: Record<string, number> = {};
  for (const [k, v] of Object.entries(b.perCategory || {})) perCategory[PER_CAT_TO_DISPLAY[k] || k] = Number(v) || 0;
  return {
    total: b.total ?? 0, estimated: b.estimated ?? 0, spent: b.spent ?? 0,
    perCategory, splits: b.splits || [],
  };
}
// Seed fallback mirrors the backend seed for Rome (total 800, estimated 740,
// spent 312, perCategory { food 120, sightseeing 95, transport 47, stay 50 },
// splits Noor 184 / Sara 128).
const SEED_EXPENSES: Expense[] = [
  { id: "seed-e1", tripId: "rome", label: "Hotel — first nights", amount: 50, category: "Stay", payer: "Noor", date: "2027-03-14" },
  { id: "seed-e2", tripId: "rome", label: "Lunch near the Pantheon", amount: 120, category: "Food", payer: "Sara", date: "2027-03-14" },
  { id: "seed-e3", tripId: "rome", label: "Colosseum tickets", amount: 95, category: "Sights", payer: "Noor", date: "2027-03-15" },
  { id: "seed-e4", tripId: "rome", label: "Metro & bus passes", amount: 47, category: "Transport", payer: "Sara", date: "2027-03-15" },
];
function seedBudgetFor(t: Trip): { budget: BudgetView; expenses: Expense[] } {
  if (t.id === "rome") {
    return {
      budget: { total: 800, estimated: 740, spent: 312, perCategory: { Food: 120, Sights: 95, Transport: 47, Stay: 50 }, splits: [{ name: "Noor", amountEur: 184 }, { name: "Sara", amountEur: 128 }] },
      expenses: SEED_EXPENSES,
    };
  }
  return { budget: { total: t.budgetTotal, estimated: t.budgetEstimated, spent: t.budgetSpent, perCategory: {}, splits: [] }, expenses: [] };
}
function mapLiveTrip(t: any): Trip {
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

export default function Budget() {
  const [trips, setTrips] = useState<Trip[]>(TRIPS);
  const [trip, setTrip] = useState<Trip>(TRIPS[0]);
  const [budget, setBudget] = useState<BudgetView>(seedBudgetFor(TRIPS[0]).budget);
  const [expenses, setExpenses] = useState<Expense[]>(seedBudgetFor(TRIPS[0]).expenses);
  // Whole-trip budget estimate (Flights / Stay / Food / Transport /
  // Sights / Other) from the live API — adds up to the total budget.
  // Flights + Stay are an estimated allowance, not live prices.
  const [estimate, setEstimate] = useState<BudgetEstimateView | null>(null);
  const [live, setLive] = useState(false);
  const [notice, setNotice] = useState("");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState<(typeof EXPENSE_CATEGORIES)[number]>("Food");
  const [payer, setPayer] = useState("Noor");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Record<string, boolean>>({});

  async function loadBudget(t: Trip, isLive: boolean) {
    if (!isLive) { const s = seedBudgetFor(t); setBudget(s.budget); setExpenses(s.expenses); setEstimate(null); return; }
    try {
      const { budget: b, expenses: ex, estimate: est } = await getBudget(t.id);
      setBudget(mapLiveBudget(b));
      setExpenses(ex);
      setEstimate(est || null);
    } catch (e) {
      setNotice(e instanceof ApiError ? `Couldn't load this trip's budget: ${e.message}` : "Couldn't load this trip's budget.");
    }
  }

  useEffect(() => {
    (async () => {
      try {
        if (!(await ensureDemoSession())) return;
        const liveTrips = await getTrips();
        if (!liveTrips?.length) return;
        const mapped = liveTrips.map(mapLiveTrip);
        setTrips(mapped);
        const rome = mapped.find((t) => t.city === "Rome") || mapped[0];
        setTrip(rome);
        setLive(true);
        await loadBudget(rome, true);
      } catch { /* API down — keep seed data */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onTripChange(id: string) {
    const t = trips.find((x) => x.id === id) || trips[0];
    setTrip(t);
    setNotice("");
    await loadBudget(t, live);
  }

  const payers = Array.from(new Set([...budget.splits.map((s) => s.name), ...trip.travellers]));
  const categoryRows = Object.entries(budget.perCategory)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => ({ label: catLabel(k), value: v, max: Math.max(budget.total, v) }))
    .sort((a, b) => b.value - a.value);
  const splitRows = budget.splits.map((s) => ({ label: s.name, value: s.amountEur, max: Math.max(budget.spent, s.amountEur) }));
  const left = Math.max(0, budget.total - budget.spent);

  async function onAddExpense() {
    const value = Number(amount);
    if (!value || value <= 0) { setNotice("Enter an amount above €0."); return; }
    if (!label.trim()) { setNotice("Give the expense a label, e.g. “Lunch in town”."); return; }
    if (!live) { setNotice("Start the API to record expenses — this budget is saved data only."); return; }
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
    if (!live) { setNotice("Start the API to delete expenses — this budget is saved data only."); return; }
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div><h1 className="page-title">Budget — {trip.title}</h1><p className="text-roam-muted mt-1">Shared budget · €{budget.total} total for the whole trip, flights + hotel included{estimate?.perDayEur ? ` · ≈ €${estimate.perDayEur}/day over ${trip.days} days` : ""} · €{budget.estimated} estimated · €{budget.spent} spent so far.{live ? "" : " (Showing saved data — start the API for a live budget.)"}</p></div>
        <select className="input !w-auto" value={trip.id} onChange={(e) => onTripChange(e.target.value)} aria-label="Trip">
          {trips.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </div>
      {notice && <div className="card p-4 text-sm bg-emerald-50">{notice}</div>}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="card p-5"><p className="eyebrow">Total budget — whole trip</p><p className="text-2xl font-semibold text-roam-navy mt-2">€{budget.total}</p><p className="text-sm text-roam-muted mt-1">Including flights + hotel{estimate?.perDayEur ? ` · ≈ €${estimate.perDayEur}/day` : ""}</p></div>
        <div className="card p-5"><p className="eyebrow">Estimated total</p><p className="text-2xl font-semibold text-roam-navy mt-2">€{budget.estimated}</p></div>
        <div className="card p-5"><p className="eyebrow">Spent so far</p><p className="text-2xl font-semibold text-roam-navy mt-2">€{budget.spent}</p><p className="text-sm text-emerald-700">€{left} left · {left >= 0 && budget.spent <= budget.total ? "on track" : "over budget"}</p></div>
      </div>
      {estimate && estimate.totalBudgetEur != null && (
        <div className="card p-6">
          <h2 className="card-title">Estimated split — €{estimate.totalBudgetEur} total</h2>
          <p className="text-sm text-roam-muted mt-1">How your total trip budget breaks down. Flights + hotel are an estimated allowance inside the total, not live prices — the other rows come from your planned activities.</p>
          <div className="grid sm:grid-cols-2 gap-x-8 gap-y-2 mt-4">
            {[["Flights", estimate.flightsEur], ["Stay", estimate.stayEur], ["Food", estimate.foodEur], ["Transport", estimate.transportEur], ["Sights", estimate.sightsEur], ["Other", estimate.otherEur]].map(([label, value]) => (
              <p key={label as string} className="flex justify-between gap-2 text-sm"><span className="text-roam-muted">{label}</span><span className="font-semibold">€{value as number}</span></p>
            ))}
          </div>
          <p className="text-xs text-roam-muted mt-3">{estimate.note}</p>
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        <div className="card p-6"><h2 className="card-title mb-4">Where the money goes</h2><Donut spent={budget.spent} total={budget.total} estimated={budget.estimated} /></div>
        <div className="card p-6">
          <h2 className="card-title mb-4">Spent by category</h2>
          {categoryRows.length ? <Bars rows={categoryRows} /> : <p className="text-sm text-roam-muted">No spending recorded by category yet.</p>}
          <h3 className="font-semibold mt-6 mb-2">Who spent what</h3>
          {splitRows.length ? (
            <>
              <Bars rows={splitRows} />
              <p className="text-sm text-roam-muted mt-3">{budget.splits.map((s) => `${s.name} €${s.amountEur}`).join(" · ")} — split is evened up at the end of the trip.</p>
            </>
          ) : <p className="text-sm text-roam-muted">No spending split yet.</p>}
        </div>
      </div>
      <div className="card p-5">
        <h2 className="card-title">Add an expense</h2>
        <p className="text-sm text-roam-muted mt-1">Recorded against this trip&apos;s budget{live ? "" : " — start the API to save expenses"}.</p>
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
