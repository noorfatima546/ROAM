import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

export const placesRouter = Router();
placesRouter.use(authMiddleware);

const placeSchema = z.object({
  name: z.string().min(1),
  city: z.string().min(1),
  category: z.string().min(1),
  address: z.string().optional(),
  cost: z.string().optional(),
  duration: z.string().optional(),
  notes: z.string().optional(),
  photoUrl: z.string().optional(),
  tripId: z.string().optional(),
});

placesRouter.get("/", async (req: AuthRequest, res) => {
  const { city, tripId } = req.query as Record<string, string | undefined>;
  const places = await prisma.savedPlace.findMany({
    where: {
      OR: [{ userId: req.userId }, { userId: null }],
      ...(city ? { city: { contains: city } } : {}),
      ...(tripId ? { tripId } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  return res.json({ places });
});

placesRouter.post("/", async (req: AuthRequest, res) => {
  const parsed = placeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const d = parsed.data;
  const place = await prisma.savedPlace.create({ data: { ...d, userId: req.userId } });
  return res.status(201).json({ place });
});

placesRouter.post("/:id/add-to-itinerary", async (req: AuthRequest, res) => {
  const parsed = z.object({
    tripId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const place = await prisma.savedPlace.findUnique({ where: { id: req.params.id } });
  if (!place) return res.status(404).json({ error: { message: "Saved place not found" } });
  const trip = await prisma.trip.findFirst({ where: { id: parsed.data.tripId, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const entry = await prisma.itineraryEntry.create({
    data: {
      tripId: trip.id, date: parsed.data.date, time: parsed.data.time,
      title: place.name, place: place.name, category: place.category || "sightseeing",
      notes: place.notes ?? undefined, aiSuggested: false,
    },
  });
  return res.status(201).json({ entry });
});

placesRouter.delete("/:id", async (req: AuthRequest, res) => {
  await prisma.savedPlace.deleteMany({ where: { id: req.params.id, OR: [{ userId: req.userId }, { userId: null }] } });
  return res.json({ deleted: true });
});
