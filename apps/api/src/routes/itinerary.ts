import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

export const itineraryRouter = Router();
itineraryRouter.use(authMiddleware);

const entrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  title: z.string().min(1),
  place: z.string().optional(),
  durationMin: z.number().int().positive().optional(),
  costEur: z.number().optional(),
  category: z.string().optional(),
  notes: z.string().optional(),
  walkToNextMin: z.number().int().optional(),
  walkToNextMetres: z.number().int().optional(),
  aiSuggested: z.boolean().optional(),
});

itineraryRouter.get("/trips/:id/itinerary", async (req: AuthRequest, res) => {
  const trip = await prisma.trip.findFirst({
    where: { id: req.params.id, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
  });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const entries = await prisma.itineraryEntry.findMany({
    where: { tripId: trip.id },
    orderBy: [{ date: "asc" }, { time: "asc" }],
  });
  return res.json({ entries });
});

itineraryRouter.post("/trips/:id/itinerary", async (req: AuthRequest, res) => {
  const parsed = entrySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const trip = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const d = parsed.data;
  const entry = await prisma.itineraryEntry.create({
    data: { tripId: trip.id, date: d.date, time: d.time, title: d.title, place: d.place, durationMin: d.durationMin, costEur: d.costEur, category: d.category ?? "sightseeing", notes: d.notes, walkToNextMin: d.walkToNextMin, walkToNextMetres: d.walkToNextMetres, aiSuggested: d.aiSuggested ?? false },
  });
  return res.status(201).json({ entry });
});

itineraryRouter.put("/itinerary/:id", async (req: AuthRequest, res) => {
  const parsed = entrySchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const entry = await prisma.itineraryEntry.findUnique({ where: { id: req.params.id }, include: { trip: true } });
  if (!entry || entry.trip.ownerId !== req.userId) return res.status(404).json({ error: { message: "Itinerary entry not found" } });
  const updated = await prisma.itineraryEntry.update({ where: { id: entry.id }, data: parsed.data });
  return res.json({ entry: updated });
});

itineraryRouter.delete("/itinerary/:id", async (req: AuthRequest, res) => {
  const entry = await prisma.itineraryEntry.findUnique({ where: { id: req.params.id }, include: { trip: true } });
  if (!entry || entry.trip.ownerId !== req.userId) return res.status(404).json({ error: { message: "Itinerary entry not found" } });
  await prisma.itineraryEntry.delete({ where: { id: entry.id } });
  return res.json({ deleted: true });
});
