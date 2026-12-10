import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma, parseJson } from "../db";

export const buddiesRouter = Router();
buddiesRouter.use(authMiddleware);

function serializeTraveller(t: any) {
  return {
    id: t.id, name: t.name, age: t.age, homeCity: t.homeCity, destination: t.destination,
    startDate: t.startDate, endDate: t.endDate, matchPercent: t.matchPercent,
    interests: parseJson<string[]>(t.interests, []), bio: t.bio, photoUrl: t.photoUrl,
  };
}

async function isBlocked(userId: string | undefined, travellerId: string) {
  if (!userId) return false;
  const block = await prisma.buddyBlock.findFirst({ where: { blockerId: userId, travellerId } });
  return !!block;
}

function serializeConnection(c: any, meId: string | undefined) {
  const direction = c.fromUserId === meId ? "outgoing" : "incoming";
  const travellerRow = c.traveller ?? c.fromTraveller ?? null;
  return {
    id: c.id, status: c.status, direction,
    fromUserId: c.fromUserId ?? null, toTravellerId: c.toTravellerId ?? null,
    fromTravellerId: c.fromTravellerId ?? null, toUserId: c.toUserId ?? null,
    createdAt: c.createdAt,
    traveller: travellerRow ? serializeTraveller(travellerRow) : null,
  };
}

buddiesRouter.get("/buddies/discovery", async (req, res) => {
  const { destination, startDate, endDate } = req.query as Record<string, string | undefined>;
  const travellers = await prisma.traveller.findMany({
    where: {
      ...(destination ? { destination: { contains: destination } } : {}),
      ...(startDate ? { endDate: { gte: startDate } } : {}),
      ...(endDate ? { startDate: { lte: endDate } } : {}),
    },
    orderBy: { matchPercent: "desc" },
  });
  const blocked = await prisma.buddyBlock.findMany({ where: { blockerId: (req as AuthRequest).userId } });
  const blockedIds = new Set(blocked.map((b: any) => b.travellerId));
  return res.json({ travellers: travellers.filter((t: any) => !blockedIds.has(t.id)).map(serializeTraveller) });
});

buddiesRouter.get("/buddies/blocked", async (req: AuthRequest, res) => {
  const blocks = await prisma.buddyBlock.findMany({
    where: { blockerId: req.userId },
    include: { traveller: true },
    orderBy: { createdAt: "desc" },
  });
  return res.json({
    blocked: blocks.map((b: any) => ({
      traveller: b.traveller ? serializeTraveller(b.traveller) : null,
      block: b,
    })),
  });
});

buddiesRouter.get("/buddies/:id", async (req, res) => {
  const t = await prisma.traveller.findUnique({ where: { id: req.params.id } });
  if (!t) return res.status(404).json({ error: { message: "Traveller not found" } });
  return res.json({ traveller: serializeTraveller(t) });
});

// Expressing interest only creates a PENDING connection request.
// AI / the system never accepts a connection or sends a message without
// the traveller's approval — acceptance happens on the other side.
buddiesRouter.post("/buddies/:id/interested", async (req: AuthRequest, res) => {
  const t = await prisma.traveller.findUnique({ where: { id: req.params.id } });
  if (!t) return res.status(404).json({ error: { message: "Traveller not found" } });
  if (await isBlocked(req.userId, t.id)) return res.status(403).json({ error: { message: "This traveller is blocked" } });
  const existing = await prisma.connection.findFirst({ where: { fromUserId: req.userId, toTravellerId: t.id } });
  if (existing) return res.json({ connection: existing });
  const connection = await prisma.connection.create({
    data: { fromUserId: req.userId!, toTravellerId: t.id, status: "pending" },
  });
  return res.status(201).json({ connection });
});

// Safety: reporting flags a traveller for review — it does NOT delete or hide them.
buddiesRouter.post("/buddies/:id/report", async (req: AuthRequest, res) => {
  const parsed = z.object({ reason: z.string().min(1), details: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const t = await prisma.traveller.findUnique({ where: { id: req.params.id } });
  if (!t) return res.status(404).json({ error: { message: "Traveller not found" } });
  const report = await prisma.buddyReport.create({
    data: { reporterId: req.userId!, travellerId: t.id, reason: parsed.data.reason, details: parsed.data.details, status: "pending-review" },
  });
  return res.status(201).json({ report });
});

buddiesRouter.post("/buddies/:id/block", async (req: AuthRequest, res) => {
  const t = await prisma.traveller.findUnique({ where: { id: req.params.id } });
  if (!t) return res.status(404).json({ error: { message: "Traveller not found" } });
  const existing = await prisma.buddyBlock.findFirst({ where: { blockerId: req.userId, travellerId: t.id } });
  if (existing) return res.status(201).json({ block: existing });
  const block = await prisma.buddyBlock.create({ data: { blockerId: req.userId!, travellerId: t.id } });
  return res.status(201).json({ block });
});

buddiesRouter.post("/buddies/:id/unblock", async (req: AuthRequest, res) => {
  const t = await prisma.traveller.findUnique({ where: { id: req.params.id } });
  if (!t) return res.status(404).json({ error: { message: "Traveller not found" } });
  await prisma.buddyBlock.deleteMany({ where: { blockerId: req.userId, travellerId: t.id } });
  return res.json({ blocked: false });
});

buddiesRouter.get("/connections", async (req: AuthRequest, res) => {
  const connections = await prisma.connection.findMany({
    where: { OR: [{ fromUserId: req.userId }, { toUserId: req.userId }] },
    include: { traveller: true, fromTraveller: true },
    orderBy: { createdAt: "desc" },
  });
  return res.json({ connections: connections.map((c: any) => serializeConnection(c, req.userId)) });
});

buddiesRouter.post("/connections/:id/accept", async (req: AuthRequest, res) => {
  // Only the recipient can accept: incoming pending requests (toUserId == me).
  // Accepting my own outgoing request returns 404 — only the other side can accept it.
  const conn = await prisma.connection.findFirst({ where: { id: req.params.id, toUserId: req.userId, status: "pending" } });
  if (!conn) return res.status(404).json({ error: { message: "Connection not found" } });
  if (await isBlocked(req.userId, conn.toTravellerId)) return res.status(403).json({ error: { message: "This traveller is blocked" } });
  await prisma.connection.update({ where: { id: conn.id }, data: { status: "accepted" } });
  const updated = await prisma.connection.findUnique({ where: { id: conn.id }, include: { traveller: true, fromTraveller: true } });
  return res.json({ connection: serializeConnection(updated, req.userId) });
});

buddiesRouter.post("/connections/:id/decline", async (req: AuthRequest, res) => {
  const conn = await prisma.connection.findFirst({ where: { id: req.params.id, toUserId: req.userId, status: "pending" } });
  if (!conn) return res.status(404).json({ error: { message: "Connection not found" } });
  if (await isBlocked(req.userId, conn.toTravellerId)) return res.status(403).json({ error: { message: "This traveller is blocked" } });
  await prisma.connection.update({ where: { id: conn.id }, data: { status: "declined" } });
  const updated = await prisma.connection.findUnique({ where: { id: conn.id }, include: { traveller: true, fromTraveller: true } });
  return res.json({ connection: serializeConnection(updated, req.userId) });
});

buddiesRouter.get("/messages", async (req: AuthRequest, res) => {
  const withId = req.query.with as string | undefined;
  const messages = await prisma.message.findMany({
    where: { OR: [{ fromUserId: req.userId }, { toId: req.userId }] },
    orderBy: { createdAt: "asc" },
  });
  // The `with` filter above is intentionally simple: messages are only ever
  // listed for the signed-in user, and filtered to the other party when given.
  const filtered = withId
    ? messages.filter((m: any) => (m.fromUserId === req.userId && m.toId === withId) || (m.fromUserId === withId && m.toId === req.userId))
    : messages;
  return res.json({ messages: filtered });
});

buddiesRouter.post("/messages", async (req: AuthRequest, res) => {
  const parsed = z.object({ toId: z.string().min(1), text: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  // Only message someone you are connected with (accepted connection, either direction).
  if (await isBlocked(req.userId, parsed.data.toId)) return res.status(403).json({ error: { message: "This traveller is blocked" } });
  const connected = await prisma.connection.findFirst({
    where: {
      OR: [
        { fromUserId: req.userId, toTravellerId: parsed.data.toId, status: "accepted" },
        { fromTravellerId: parsed.data.toId, toUserId: req.userId, status: "accepted" },
      ],
    },
  });
  if (!connected) return res.status(403).json({ error: { message: "You can only message travellers you are connected with" } });
  const message = await prisma.message.create({ data: { fromUserId: req.userId!, toId: parsed.data.toId, text: parsed.data.text } });
  return res.status(201).json({ message });
});

function nDays(startDate: string, endDate: string) {
  const d = Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000) + 1;
  return Math.max(1, isNaN(d) ? 1 : d);
}

// Total trip budget (incl. flights + hotel) is canonical; budgetPerDay is
// derived (total ÷ days) and kept for back-compat with older requests.
function serializeTravelRequest(t: any) {
  const days = nDays(t.startDate, t.endDate);
  const totalBudget = t.totalBudget ?? (t.budgetPerDay != null ? Math.round(t.budgetPerDay * days) : null);
  const budgetPerDay = t.budgetPerDay ?? (totalBudget != null ? Math.round(totalBudget / days) : null);
  return { ...t, interests: parseJson<string[]>(t.interests, []), totalBudget, budgetPerDay };
}

buddiesRouter.post("/travel-requests", async (req: AuthRequest, res) => {
  const parsed = z.object({
    destination: z.string().min(1),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    travellers: z.number().int().min(1).default(1),
    totalBudget: z.number().optional(),
    budgetPerDay: z.number().optional(),
    interests: z.array(z.string()).default([]),
    notes: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const d = parsed.data;
  const days = nDays(d.startDate, d.endDate);
  const totalBudget = d.totalBudget ?? (d.budgetPerDay != null ? Math.round(d.budgetPerDay * days) : undefined);
  const budgetPerDay = d.budgetPerDay ?? (totalBudget != null ? Math.round(totalBudget / days) : undefined);
  const tr = await prisma.travelRequest.create({
    data: { destination: d.destination, startDate: d.startDate, endDate: d.endDate, travellers: d.travellers, totalBudget, budgetPerDay, interests: JSON.stringify(d.interests), notes: d.notes, userId: req.userId },
  });
  return res.status(201).json({ travelRequest: serializeTravelRequest(tr) });
});

buddiesRouter.get("/travel-requests", async (req: AuthRequest, res) => {
  const list = await prisma.travelRequest.findMany({ where: { userId: req.userId }, orderBy: { createdAt: "desc" } });
  return res.json({ travelRequests: list.map(serializeTravelRequest) });
});
