// Budget estimate for a trip — shared by the AI planner (which returns it
// with a fresh plan) and GET /trips/:id/budget (which recomputes it from
// the trip's saved itinerary).
//
// Noor's rule (9 Dec 2026): a trip budget is the TOTAL for the whole trip,
// including flights + hotel — never just a per-day figure. The estimate
// below is built from that total:
//   - Food / Transport / Sights / Other come from the real planned
//     activities (their costEur, grouped by category).
//   - Whatever of the total is left after the activities is split as an
//     ALLOWANCE for Flights (40%) and Stay (60%). That split is an
//     estimate, not live prices — ROAM has no live flight/hotel pricing,
//     so it must never be presented as a quote. Flights and hotel are
//     never itinerary entries; they only live in this budget split.
//   - The breakdown always adds up to the total budget when one is set.
//   - Trips stored with only a per-day budget still work: total =
//     per-day x days (resolved by the caller before calling this).
export interface BudgetEstimate {
  totalBudgetEur: number | null;
  perDayEur: number | null;
  flightsEur: number;
  stayEur: number;
  foodEur: number;
  transportEur: number;
  sightsEur: number;
  otherEur: number;
  activitiesCostEur: number;
  /** True when Flights/Stay are an estimated allowance, not booked prices. */
  estimated: boolean;
  note: string;
}

type EntryLike = { costEur?: number | null; category?: string | null };

const DISPLAY_CATEGORY: Record<string, keyof Pick<BudgetEstimate, "foodEur" | "transportEur" | "sightsEur" | "otherEur" | "stayEur">> = {
  food: "foodEur",
  coffee: "foodEur",
  transport: "transportEur",
  sightseeing: "sightsEur",
  activity: "sightsEur",
  shopping: "sightsEur",
  stay: "stayEur",
  nightlife: "otherEur",
  "free-time": "otherEur",
  other: "otherEur",
};

export function buildBudgetEstimate(
  totalBudgetEur: number | null,
  nDays: number,
  entries: EntryLike[],
): BudgetEstimate {
  const foodEur = { food: 0, transport: 0, sights: 0, other: 0, stay: 0 } as Record<string, number>;
  let activitiesCostEur = 0;
  for (const e of entries) {
    const cost = Math.max(0, Number(e.costEur) || 0);
    activitiesCostEur += cost;
    const key = DISPLAY_CATEGORY[(e.category || "other").toLowerCase()] || "otherEur";
    const bucket = key === "foodEur" ? "food" : key === "transportEur" ? "transport" : key === "sightsEur" ? "sights" : key === "stayEur" ? "stay" : "other";
    foodEur[bucket] += cost;
  }
  const total = totalBudgetEur != null && totalBudgetEur > 0 ? Math.round(totalBudgetEur) : null;
  // Flights + hotel allowance: what is left of the total after the planned
  // activities. 40% flights / 60% stay is a rough split, labelled as an
  // estimate everywhere it is shown. If the activities alone already use
  // the whole total, the allowance is 0 and the trip is over budget.
  const remaining = total != null ? Math.max(0, total - activitiesCostEur) : 0;
  let flightsEur = Math.round(remaining * 0.4);
  let stayEur = remaining - flightsEur + foodEur.stay;
  let food = foodEur.food;
  let transport = foodEur.transport;
  let sights = foodEur.sights;
  let other = foodEur.other;
  let note =
    "Estimate — flights and hotel are an allowance inside your total budget, not live prices. Book flights and stays separately; the split above is a guide, not a quote.";
  // The split must always add up to the total. When the planned activities
  // alone cost more than the total, the activity buckets are scaled to fit
  // the total (activitiesCostEur above still reports the real cost, and
  // the note says so) — the flights/stay allowance is 0 in that case.
  if (total != null && activitiesCostEur > total) {
    const scale = total / activitiesCostEur;
    const scaled: Record<string, number> = {};
    for (const [k, v] of [["flights", 0], ["stay", foodEur.stay], ["food", food], ["transport", transport], ["sights", sights], ["other", other]] as [string, number][]) {
      scaled[k] = Math.round(v * scale);
    }
    const sum = Object.values(scaled).reduce((a, b) => a + b, 0);
    // Fix any rounding drift on the largest bucket so the split is exact.
    const largest = (Object.entries(scaled) as [string, number][]).sort((a, b) => b[1] - a[1])[0][0];
    scaled[largest] += total - sum;
    flightsEur = scaled.flights;
    stayEur = scaled.stay;
    food = scaled.food;
    transport = scaled.transport;
    sights = scaled.sights;
    other = scaled.other;
    note =
      `Estimate — your planned activities cost €${activitiesCostEur}, more than your €${total} total budget, so the split below is scaled to fit the total. Flights and hotel are an allowance inside it, not live prices.`;
  }
  return {
    totalBudgetEur: total,
    perDayEur: total != null && nDays > 0 ? Math.round(total / nDays) : null,
    flightsEur,
    stayEur,
    foodEur: food,
    transportEur: transport,
    sightsEur: sights,
    otherEur: other,
    activitiesCostEur,
    estimated: true,
    note,
  };
}

/** Resolve a total + per-day pair from either input (total wins). */
export function resolveBudgets(
  totalBudget: number | null | undefined,
  budgetPerDay: number | null | undefined,
  nDays: number,
): { totalBudgetEur: number | null; budgetPerDayEur: number | null } {
  const total = totalBudget != null && totalBudget > 0 ? Math.round(totalBudget) : null;
  if (total != null) {
    return { totalBudgetEur: total, budgetPerDayEur: Math.round(total / Math.max(1, nDays)) };
  }
  const perDay = budgetPerDay != null && budgetPerDay > 0 ? Math.round(budgetPerDay) : null;
  if (perDay != null) {
    return { totalBudgetEur: perDay * Math.max(1, nDays), budgetPerDayEur: perDay };
  }
  return { totalBudgetEur: null, budgetPerDayEur: null };
}
