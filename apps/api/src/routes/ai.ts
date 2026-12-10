import { Router } from "express";
import { z } from "zod";
import { AiPlanError, generateAiPlan } from "../ai/planGenerator";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

export const aiRouter = Router();
aiRouter.use(authMiddleware);

const prefsSchema = z.object({
  pace: z.enum(["Relaxed", "Balanced", "Packed"]).default("Balanced"),
  interests: z.array(z.string()).min(2, "Tell us at least 2 interests before generating a plan"),
  /** Total trip budget (whole trip, incl. flights + hotel) — the input Noor
   *  enters. budgetPerDay is kept for old clients and derived from it. */
  totalBudget: z.number().positive().optional(),
  budgetPerDay: z.number().optional(),
  style: z.string().optional(),
  mornings: z.string().optional(),
  food: z.string().optional(),
  mustDos: z.array(z.string()).default([]),
  avoid: z.array(z.string()).default([]),
});

const planSchema = z.object({
  destination: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferences: prefsSchema,
});

function handleAiError(err: unknown, res: any) {
  if (err instanceof AiPlanError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, retryable: err.retryable },
    });
  }
  if (err instanceof z.ZodError) {
    return res.status(400).json({ error: { message: err.issues.map((i) => i.message).join(", ") } });
  }
  return res.status(502).json({ error: { code: "AI_PLAN_FAILED", message: "Could not generate a plan — please try again.", retryable: true } });
}

aiRouter.post("/plan", async (req, res) => {
  const parsed = planSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  try {
    const plan = await generateAiPlan(parsed.data);
    return res.json({ plan });
  } catch (err) {
    return handleAiError(err, res);
  }
});

aiRouter.post("/trips/:id/plan-with-ai", async (req: AuthRequest, res) => {
  const trip = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const parsed = planSchema.safeParse({
    destination: req.body?.destination ?? trip.city,
    startDate: req.body?.startDate ?? trip.startDate,
    endDate: req.body?.endDate ?? trip.endDate,
    preferences: req.body?.preferences,
  });
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  try {
    const plan = await generateAiPlan(parsed.data);
    // Persist: replace previously AI-suggested entries, keep hand-added ones.
    await prisma.itineraryEntry.deleteMany({ where: { tripId: trip.id, aiSuggested: true } });
    // But a hand-added / seeded stop must not come back as a near-duplicate:
    // the seed's Rome Day 1 ("The Pantheon" 10:00) and a regenerated day
    // ("Visit the Pantheon" 10:00) are the same stop. Skip a generated
    // entry when an entry with the same date + time + place/title already
    // exists on the trip, so Regenerate never doubles the timeline.
    const stopKey = (s: string) =>
      s.toLowerCase().replace(/^(visit|explore|lunch at|dinner at|coffee at|breakfast at|tour of|walk through|a |the )/i, "").replace(/[^a-z0-9]/g, "");
    const existing = await prisma.itineraryEntry.findMany({ where: { tripId: trip.id } });
    const seen = new Set(existing.map((e: any) => `${e.date}|${e.time}|${stopKey(e.place || e.title)}`));
    for (const day of plan.days) {
      for (const e of day.entries) {
        const key = `${day.date}|${e.time}|${stopKey(e.place || e.title)}`;
        const titleKey = `${day.date}|${e.time}|${stopKey(e.title)}`;
        if (seen.has(key) || seen.has(titleKey)) continue;
        seen.add(key); seen.add(titleKey);
        await prisma.itineraryEntry.create({
          data: {
            tripId: trip.id, date: day.date, time: e.time, title: e.title, place: e.place,
            durationMin: e.durationMin, costEur: e.costEur, category: e.category, notes: e.notes,
            walkToNextMin: e.walkToNext?.minutes ?? null, walkToNextMetres: e.walkToNext?.metres ?? null,
            aiSuggested: true,
          },
        });
      }
    }
    return res.json({ plan });
  } catch (err) {
    return handleAiError(err, res);
  }
});
