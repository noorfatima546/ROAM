import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { coverCityForUrl } from "../covers";
import { resolveCoverForCity } from "../coverLookup";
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

async function serializeTrip(t: any) {
  // Effective cover: a trip saved before its city had a real cover (e.g.
  // Munich, Berlin, Uganda — all stored as "neutral") must show the
  // city's real photo once one exists, without a migration and without
  // rewriting the stored row. A custom/uploaded cover is never replaced.
  // A stored cover that belongs to another city is also wrong — use the
  // trip's own city cover instead.
  // For a city with no hardcoded cover, resolveCoverForCity finds a real
  // photo of that city on Wikimedia Commons automatically (cached in
  // memory after the first hit, ~2.5s cap per lookup, parallel across
  // a list — a trips list never blocks more than ~3s on covers).
  // A city Commons has no photo of stays neutral: no photo is better
  // than a wrong photo.
  const storedKey = t.coverKey as string | undefined;
  const storedUrl = t.coverUrl as string | null | undefined;
  const cityName = (t.city ?? t.destination ?? "").trim().toLowerCase();
  const storedOwner = coverCityForUrl(storedUrl);
  const storedIsOwnCity =
    storedKey && storedKey !== "neutral" && storedUrl && (!storedOwner || storedOwner === cityName);
  const cityCover = storedIsOwnCity
    ? null
    : await resolveCoverForCity(t.city ?? t.destination ?? "");
  const effective = storedIsOwnCity
    ? { coverKey: storedKey, coverUrl: storedUrl }
    : cityCover && cityCover.coverKey !== "neutral"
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

// Persist a resolved cover onto the stored row so the next read is a
// plain DB hit instead of another lookup. Fire-and-forget: never blocks
// the response, never fails the request. Only runs when the stored cover
// was neutral/missing — a custom/uploaded cover is never overwritten,
// and a stored cover that already belongs to the city is left alone.
function persistResolvedCover(trip: any, effective: { coverKey: string; coverUrl: string | null }) {
  const storedKey = trip.coverKey as string | undefined;
  if (storedKey && storedKey !== "neutral" && trip.coverUrl) return;
  if (!effective.coverUrl || effective.coverKey === "neutral") return;
  prisma.trip.update({
    where: { id: trip.id },
    data: { coverKey: effective.coverKey, coverUrl: effective.coverUrl },
  }).catch(() => {});
}

tripsRouter.get("/", async (req: AuthRequest, res) => {
  const trips = await prisma.trip.findMany({
    where: { OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
    include: { members: true, itinerary: { orderBy: [{ date: "asc" }, { time: "asc" }] } },
    orderBy: { startDate: "asc" },
  });
  const serialized = await Promise.all(trips.map(serializeTrip));
  serialized.forEach((s, i) => persistResolvedCover(trips[i], s));
  return res.json({ trips: serialized });
});

tripsRouter.post("/", async (req: AuthRequest, res) => {
  const parsed = createTripSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const d = parsed.data;
  const city = d.city ?? d.destination;
  // Cover MUST match the destination city — never another city's photo.
  // Unknown cities get a real photo found automatically on Commons.
  const cover = d.coverUrl
    ? { coverKey: d.coverKey ?? "custom", coverUrl: d.coverUrl, label: "Custom cover" }
    : await resolveCoverForCity(city);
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
  return res.status(201).json({ trip: await serializeTrip(trip) });
});

tripsRouter.get("/:id", async (req: AuthRequest, res) => {
  const trip = await prisma.trip.findFirst({
    where: { id: req.params.id, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
    include: { members: true, itinerary: { orderBy: [{ date: "asc" }, { time: "asc" }] }, budget: true, comments: { orderBy: { createdAt: "asc" } } },
  });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const t: any = await serializeTrip(trip);
  persistResolvedCover(trip, t);
  if ((trip as any).budget) {
    const b: any = (trip as any).budget;
    t.budget = { id: b.id, tripId: b.tripId, total: b.total, estimated: b.estimated, spent: b.spent, perCategory: parseJson(b.perCategory, {}), splits: parseJson(b.splits, []) };
  }
  t.comments = (trip as any).comments;
  // Votes: aggregated counts per activity name, plus which ones this user
  // already voted for (so the UI can show a voted state, not double count).
  const voteRows = await prisma.tripVote.findMany({ where: { tripId: trip.id } });
  const votes: Record<string, number> = {};
  for (const v of voteRows) votes[v.name] = (votes[v.name] ?? 0) + 1;
  t.votes = votes;
  t.votedByMe = voteRows.filter((v: any) => v.userId === req.userId).map((v: any) => v.name);
  return res.json({ trip: t });
});

// Trip comments — POST only; GET /trips/:id already returns t.comments.
// Only trip owners/members can comment.
tripsRouter.post("/:id/comments", async (req: AuthRequest, res) => {
  const parsed = z.object({ text: z.string().trim().min(1).max(1000) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Write a comment first" } });
  const trip = await prisma.trip.findFirst({
    where: { id: req.params.id, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
  });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const me = await prisma.user.findUnique({ where: { id: req.userId } });
  const comment = await prisma.comment.create({
    data: { tripId: trip.id, authorId: req.userId ?? null, authorName: me?.name ?? "Noor", text: parsed.data.text },
  });
  return res.status(201).json({ comment });
});

// Trip votes — one vote per person per activity name. A repeat vote is a
// no-op (alreadyVoted: true) so counts never double. Returns the updated
// counts so the UI only updates after the server confirms.
tripsRouter.post("/:id/votes", async (req: AuthRequest, res) => {
  const parsed = z.object({ name: z.string().trim().min(1).max(120) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: "Pick something to vote for" } });
  const trip = await prisma.trip.findFirst({
    where: { id: req.params.id, OR: [{ ownerId: req.userId }, { members: { some: { userId: req.userId } } }] },
  });
  if (!trip) return res.status(404).json({ error: { message: "Trip not found" } });
  const countVotes = async () => {
    const rows = await prisma.tripVote.findMany({ where: { tripId: trip.id } });
    const votes: Record<string, number> = {};
    for (const v of rows) votes[v.name] = (votes[v.name] ?? 0) + 1;
    return votes;
  };
  const existing = await prisma.tripVote.findFirst({
    where: { tripId: trip.id, name: parsed.data.name, userId: req.userId },
  });
  if (existing) return res.json({ vote: existing, alreadyVoted: true, votes: await countVotes() });
  const vote = await prisma.tripVote.create({
    data: { tripId: trip.id, name: parsed.data.name, userId: req.userId ?? null },
  });
  return res.status(201).json({ vote, alreadyVoted: false, votes: await countVotes() });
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
    // Unknown cities get a real photo found automatically on Commons.
    cover = await resolveCoverForCity(parsed.data.coverKey);
  } else {
    return res.status(400).json({ error: { message: "Provide coverKey or coverUrl" } });
  }
  const updated = await prisma.trip.update({ where: { id: trip.id }, data: { coverKey: cover.coverKey, coverUrl: cover.coverUrl } });
  return res.json({ trip: await serializeTrip({ ...updated, members: [], itinerary: [] }) });
});
