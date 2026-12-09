import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { coverCityForUrl, getCoverForCity } from "../covers";
import { prisma, parseJson } from "../db";

export const tripsRouter = Router();
tripsRouter.use(authMiddleware);

const createTripSchema = z.object({
  title: z.string().min(1),
  destination: z.string().min(1),
  city: z.string().optional(),
  country: z.string().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  budgetTotalEur: z.number().optional(),
  coverKey: z.string().optional(),
  coverUrl: z.string().optional(),
});

function serializeTrip(t: any) {
  // Effective cover: a trip saved before its city had a real cover (e.g.
  // Munich, Berlin, Uganda — all stored as "neutral") must show the
  // city's real photo once one exists, without a migration and without
  // rewriting the stored row. A custom/uploaded cover is never replaced.
  // A stored cover that belongs to another city is also wrong — use the
  // trip's own city cover instead.
  const storedKey = t.coverKey as string | undefined;
  const storedUrl = t.coverUrl as string | null | undefined;
  const cityName = (t.city ?? t.destination ?? "").trim().toLowerCase();
  const cityCover = getCoverForCity(t.city ?? t.destination ?? "");
  const storedOwner = coverCityForUrl(storedUrl);
  const storedIsOwnCity =
    storedKey && storedKey !== "neutral" && storedUrl && (!storedOwner || storedOwner === cityName);
  const effective = storedIsOwnCity
    ? { coverKey: storedKey, coverUrl: storedUrl }
    : cityCover.coverKey !== "neutral"
      ? { coverKey: cityCover.coverKey, coverUrl: cityCover.coverUrl }
      : { coverKey: "neutral", coverUrl: null };
  return {
    id: t.id,
    title: t.title,
    destination: t.destination,
    city: t.city,
    country: t.country,
    startDate: t.startDate,
    endDate: t.endDate,
    budgetTotalEur: t.budgetTotalEur,
    coverKey: effective.coverKey,
    coverUrl: effective.coverUrl,
    ownerId: t.ownerId,
    createdAt: t.createdAt,
    members: (t.members ?? []).map((m: any) => ({
      id: m.id, tripId: m.tripId, userId: m.userId, name: m.name, email: m.email,
      role: m.role, relation: m.relation, status: m.status,
    })),
    itinerary: t.itinerary,
  };
}

tripsRouter.get("/", async (req: AuthRequest, res) => {
  const trips = await prisma.trip.findMany({
    where: { OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
    include: { members: true, itinerary: { orderBy: [{ date: "asc" }, { time: "asc" }] } },
    orderBy: { startDate: "asc" },
  });
  return res.json({ trips: trips.map(serializeTrip) });
});

tripsRouter.post("/", async (req: AuthRequest, res) => {
  const parsed = createTripSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const d = parsed.data;
  const city = d.city ?? d.destination;
  // Cover MUST match the destination city — never another city's photo.
  const cover = d.coverUrl
    ? { coverKey: d.coverKey ?? "custom", coverUrl: d.coverUrl, label: "Custom cover" }
    : getCoverForCity(city);
  const trip = await prisma.trip.create({
    data: {
      title: d.title, destination: d.destination, city, country: d.country,
      startDate: d.startDate, endDate: d.endDate, budgetTotalEur: d.budgetTotalEur,
      coverKey: cover.coverKey, coverUrl: cover.coverUrl, ownerId: req.userId!,
      members: { create: { userId: req.userId, name: "You", role: "Editor", relation: "Friend", status: "active" } },
      budget: d.budgetTotalEur != null ? { create: { total: d.budgetTotalEur, estimated: 0, spent: 0 } } : undefined,
    },
    include: { members: true, itinerary: true },
  });
  return res.status(201).json({ trip: serializeTrip(trip) });
});

tripsRouter.get("/:id", async (req: AuthRequest, res) => {
  const trip = await prisma.trip.findFirst({
    where: { id: req.params.id, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
    include: { members: true, itinerary: { orderBy: [{ date: "asc" }, { time: "asc" }] }, budget: true, comments: { orderBy: { createdAt: "asc" } } },
  });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const t: any = serializeTrip(trip);
  if ((trip as any).budget) {
    const b: any = (trip as any).budget;
    t.budget = { id: b.id, tripId: b.tripId, total: b.total, estimated: b.estimated, spent: b.spent, perCategory: parseJson(b.perCategory, {}), splits: parseJson(b.splits, []) };
  }
  t.comments = (trip as any).comments;
  return res.json({ trip: t });
});

tripsRouter.put("/:id", async (req: AuthRequest, res) => {
  const parsed = createTripSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const d = parsed.data;
  const existing = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!existing) return res.status(404).json({ error: { message: "Trip not found" } });
  // If the city changed, the cover must change with it.
  const update: any = { ...d };
  if (d.city || d.destination) {
    const cover = getCoverForCity(d.city ?? d.destination ?? existing.city);
    update.coverKey = cover.coverKey;
    update.coverUrl = cover.coverUrl;
  }
  const trip = await prisma.trip.update({ where: { id: req.params.id }, data: update, include: { members: true, itinerary: true } });
  return res.json({ trip: serializeTrip(trip) });
});

tripsRouter.delete("/:id", async (req: AuthRequest, res) => {
  const existing = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!existing) return res.status(404).json({ error: { message: "Trip not found" } });
  // Cascades (schema onDelete: Cascade) remove itinerary, members, comments,
  // reminders and budget; saved places are detached (tripId -> null).
  await prisma.trip.delete({ where: { id: req.params.id } });
  return res.json({ deleted: true, id: req.params.id });
});

const memberSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
  role: z.enum(["Editor", "Viewer"]).default("Viewer"),
  relation: z.enum(["Friend", "Partner", "Family", "TravelBuddy"]).default("Friend"),
});

tripsRouter.post("/:id/members", async (req: AuthRequest, res) => {
  const parsed = memberSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const trip = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const d = parsed.data;
  const invitedUser = d.email ? await prisma.user.findUnique({ where: { email: d.email } }) : null;
  try {
    const member = await prisma.tripMember.create({
      data: { tripId: trip.id, userId: invitedUser?.id ?? null, name: d.name, email: d.email ?? null, role: d.role, relation: d.relation, status: invitedUser ? "active" : "invited" },
    });
    return res.status(201).json({ member });
  } catch {
    return res.status(409).json({ error: { message: "That person is already a member of this trip" } });
  }
});

tripsRouter.patch("/:id/members/:memberId", async (req: AuthRequest, res) => {
  const parsed = z.object({ role: z.enum(["Editor", "Viewer"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "role must be Editor or Viewer" } });
  const trip = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const member = await prisma.tripMember.updateMany({ where: { id: req.params.memberId, tripId: trip.id }, data: { role: parsed.data.role } });
  if (member.count === 0) return res.status(404).json({ error: { message: "Member not found" } });
  return res.json({ member: await prisma.tripMember.findUnique({ where: { id: req.params.memberId } }) });
});

tripsRouter.delete("/:id/members/:memberId", async (req: AuthRequest, res) => {
  const trip = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  await prisma.tripMember.deleteMany({ where: { id: req.params.memberId, tripId: trip.id } });
  return res.json({ deleted: true });
});

tripsRouter.post("/:id/cover", async (req: AuthRequest, res) => {
  const parsed = z.object({ coverKey: z.string().optional(), coverUrl: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Provide coverKey or coverUrl" } });
  const trip = await prisma.trip.findFirst({ where: { id: req.params.id, ownerId: req.userId } });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  let cover;
  if (parsed.data.coverUrl) {
    cover = { coverKey: parsed.data.coverKey ?? "custom", coverUrl: parsed.data.coverUrl };
  } else if (parsed.data.coverKey) {
    // coverKey may be a city name ("Lahore") or a known cover key.
    cover = getCoverForCity(parsed.data.coverKey);
  } else {
    return res.status(400).json({ error: { message: "Provide coverKey or coverUrl" } });
  }
  const updated = await prisma.trip.update({ where: { id: trip.id }, data: { coverKey: cover.coverKey, coverUrl: cover.coverUrl } });
  return res.json({ trip: serializeTrip({ ...updated, members: [], itinerary: [] }) });
});
