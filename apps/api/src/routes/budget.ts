import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma, parseJson } from "../db";
import { buildBudgetEstimate, resolveBudgets } from "../budgetEstimate";

export const budgetRouter = Router();
budgetRouter.use(authMiddleware);

function serialize(b: any) {
  return {
    id: b.id, tripId: b.tripId, total: b.total, estimated: b.estimated, spent: b.spent,
    perCategory: parseJson<Record<string, number>>(b.perCategory, {}),
    splits: parseJson<{ name: string; amountEur: number }[]>(b.splits, []),
  };
}

function serializeExpense(e: any) {
  return {
    id: e.id, tripId: e.tripId, label: e.label, amount: e.amount, category: e.category,
    payer: e.payer, date: e.date ?? null, note: e.note ?? null, createdAt: e.createdAt,
  };
}

const expenseCategory = z.enum(["Flights", "Stay", "Food", "Transport", "Sights", "Other"]);

async function findTripForUser(req: AuthRequest, tripId: string) {
  return prisma.trip.findFirst({
    where: { id: tripId, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
    include: { budget: true },
  });
}

async function getOrCreateBudget(trip: any) {
  if (trip.budget) return trip.budget;
  return prisma.budget.create({
    data: { tripId: trip.id, total: trip.budgetTotalEur ?? 0, estimated: 0, spent: 0, perCategory: "{}", splits: "[]" },
  });
}

async function listExpenses(tripId: string) {
  const expenses = await prisma.budgetExpense.findMany({ where: { tripId }, orderBy: { createdAt: "desc" } });
  return expenses.map(serializeExpense);
}

budgetRouter.get("/trips/:id/budget", async (req: AuthRequest, res) => {
  const trip = await prisma.trip.findFirst({
    where: { id: req.params.id, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
    include: { budget: true },
  });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const expenses = await listExpenses(trip.id);
  // Whole-trip budget estimate (Flights / Stay / Food / Transport /
  // Sights / Other) from the trip's total budget + its saved itinerary.
  // Old trips stored only a per-day budget still work: total = per-day x days.
  const nDays = Math.max(1, Math.round((new Date(trip.endDate).getTime() - new Date(trip.startDate).getTime()) / 86400000) + 1);
  const { totalBudgetEur } = resolveBudgets(trip.budgetTotalEur ?? null, null, nDays);
  let itinerary: any[] = [];
  try {
    itinerary = await prisma.itineraryEntry.findMany({ where: { tripId: trip.id } });
  } catch { itinerary = []; }
  const estimate = buildBudgetEstimate(totalBudgetEur, nDays, itinerary);
  if (!trip.budget) {
    return res.json({ budget: { tripId: trip.id, total: trip.budgetTotalEur ?? 0, estimated: 0, spent: 0, perCategory: {}, splits: [] }, expenses, estimate });
  }
  return res.json({ budget: serialize(trip.budget), expenses, estimate });
});

budgetRouter.post("/trips/:id/budget/expenses", async (req: AuthRequest, res) => {
  const parsed = z.object({
    label: z.string().min(1),
    amount: z.number().positive(),
    category: expenseCategory,
    payer: z.string().min(1),
    date: z.string().optional(),
    note: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const trip = await findTripForUser(req, req.params.id);
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const d = parsed.data;
  const expense = await prisma.budgetExpense.create({
    data: { tripId: trip.id, label: d.label, amount: d.amount, category: d.category, payer: d.payer, date: d.date, note: d.note },
  });
  const budgetRow = await getOrCreateBudget(trip);
  const perCategory = parseJson<Record<string, number>>(budgetRow.perCategory, {});
  perCategory[d.category] = (perCategory[d.category] ?? 0) + d.amount;
  // Splits must move with the expense, or the "who paid / who owes" lines
  // go stale the moment an expense is added: spent said €432 while the
  // split still said Noor €184 + Sara €128 = €312. The payer's share
  // grows by the expense amount (a new payer gets a new split row); the
  // seed splits are the baseline for money already paid, so they are kept.
  const splits = parseJson<{ name: string; amountEur: number }[]>(budgetRow.splits, []);
  const payerSplit = splits.find((s) => s.name === d.payer);
  if (payerSplit) payerSplit.amountEur += d.amount;
  else splits.push({ name: d.payer, amountEur: d.amount });
  const budget = await prisma.budget.update({
    where: { tripId: trip.id },
    data: { spent: Math.max(0, (budgetRow.spent ?? 0) + d.amount), perCategory: JSON.stringify(perCategory), splits: JSON.stringify(splits) },
  });
  return res.status(201).json({ expense: serializeExpense(expense), budget: serialize(budget) });
});

budgetRouter.delete("/trips/:id/budget/expenses/:expenseId", async (req: AuthRequest, res) => {
  const trip = await findTripForUser(req, req.params.id);
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const expense = await prisma.budgetExpense.findFirst({ where: { id: req.params.expenseId, tripId: trip.id } });
  if (!expense) return res.status(404).json({ error: { message: "Expense not found" } });
  await prisma.budgetExpense.delete({ where: { id: expense.id } });
  if (trip.budget) {
    const perCategory = parseJson<Record<string, number>>(trip.budget.perCategory, {});
    perCategory[expense.category] = Math.max(0, (perCategory[expense.category] ?? 0) - expense.amount);
    // Keep the split in step with the delete, mirroring the add handler:
    // the payer's share shrinks by the deleted amount (floored at €0),
    // so splits always sum to spent.
    const splits = parseJson<{ name: string; amountEur: number }[]>(trip.budget.splits, []);
    const payerSplit = splits.find((s) => s.name === expense.payer);
    if (payerSplit) payerSplit.amountEur = Math.max(0, payerSplit.amountEur - expense.amount);
    const budget = await prisma.budget.update({
      where: { tripId: trip.id },
      data: { spent: Math.max(0, (trip.budget.spent ?? 0) - expense.amount), perCategory: JSON.stringify(perCategory), splits: JSON.stringify(splits) },
    });
    return res.json({ budget: serialize(budget) });
  }
  return res.json({ budget: { tripId: trip.id, total: trip.budgetTotalEur ?? 0, estimated: 0, spent: 0, perCategory: {}, splits: [] } });
});

budgetRouter.put("/trips/:id/budget", async (req: AuthRequest, res) => {
  const parsed = z.object({
    total: z.number().optional(),
    estimated: z.number().optional(),
    spent: z.number().optional(),
    perCategory: z.record(z.number()).optional(),
    splits: z.array(z.object({ name: z.string(), amountEur: z.number(), userId: z.string().optional() })).optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const trip = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const d = parsed.data;
  const data: any = {};
  if (d.total != null) data.total = d.total;
  if (d.estimated != null) data.estimated = d.estimated;
  if (d.spent != null) data.spent = d.spent;
  if (d.perCategory) data.perCategory = JSON.stringify(d.perCategory);
  if (d.splits) data.splits = JSON.stringify(d.splits);
  const budget = await prisma.budget.upsert({
    where: { tripId: trip.id },
    create: { tripId: trip.id, total: d.total ?? trip.budgetTotalEur ?? 0, estimated: d.estimated ?? 0, spent: d.spent ?? 0, perCategory: JSON.stringify(d.perCategory ?? {}), splits: JSON.stringify(d.splits ?? []) },
    update: data,
  });
  return res.json({ budget: serialize(budget) });
});
