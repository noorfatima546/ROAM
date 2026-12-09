import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

// 12 MCP tools: 8 read, 4 write-with-approval.
// Write tools NEVER execute directly — they return { status: "needs-approval", proposal }
// and log an activity row. The user approves in ROAM before anything changes.
export const MCP_TOOLS = [
  { name: "list_trips", kind: "read", description: "List the user's trips." },
  { name: "get_trip", kind: "read", description: "Get one trip with members and itinerary." },
  { name: "get_itinerary", kind: "read", description: "Get a trip's day-by-day itinerary." },
  { name: "list_saved_places", kind: "read", description: "List saved places, optionally by city." },
  { name: "get_budget", kind: "read", description: "Get a trip's budget." },
  { name: "list_reminders", kind: "read", description: "List reminders, optionally by trip." },
  { name: "list_inbox", kind: "read", description: "List Travel Inbox items." },
  { name: "search_buddies", kind: "read", description: "Search travel buddies by destination." },
  { name: "add_to_itinerary", kind: "write", description: "Propose adding an entry to a trip's itinerary (needs approval)." },
  { name: "create_reminder", kind: "write", description: "Propose creating a reminder (needs approval)." },
  { name: "save_inbox_item", kind: "write", description: "Propose saving an inbox item as a place (needs approval)." },
  { name: "draft_day_plan", kind: "write", description: "Propose a draft day plan for a trip (needs approval)." },
] as const;

const READ_TOOLS = new Set(MCP_TOOLS.filter((t) => t.kind === "read").map((t) => t.name));
const WRITE_TOOLS = new Set(MCP_TOOLS.filter((t) => t.kind === "write").map((t) => t.name));

export const mcpRouter = Router();
mcpRouter.use(authMiddleware);

mcpRouter.get("/tools", (_req, res) => {
  return res.json({ tools: MCP_TOOLS });
});

mcpRouter.post("/run", async (req: AuthRequest, res) => {
  const parsed = z.object({ tool: z.string(), args: z.record(z.any()).default({}) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const { tool, args } = parsed.data;
  const userId = req.userId!;

  if (WRITE_TOOLS.has(tool as any)) {
    await prisma.mcpActivity.create({ data: { tool, status: "needs-approval", detail: JSON.stringify(args).slice(0, 500) } });
    return res.json({
      status: "needs-approval",
      tool,
      proposal: args,
      message: "This write needs your approval in ROAM before anything changes.",
    });
  }
  if (!READ_TOOLS.has(tool as any)) {
    return res.status(400).json({ error: { message: `Unknown MCP tool: ${tool}` } });
  }

  let result: unknown;
  try {
    switch (tool) {
      case "list_trips": {
        result = await prisma.trip.findMany({
          where: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
          orderBy: { startDate: "asc" },
        });
        break;
      }
      case "get_trip": {
        result = await prisma.trip.findFirst({
          where: { id: String(args.tripId ?? ""), OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
          include: { members: true, itinerary: { orderBy: [{ date: "asc" }, { time: "asc" }] } },
        });
        if (!result) return res.status(404).json({ error: { message: "Trip not found" } });
        break;
      }
      case "get_itinerary": {
        result = await prisma.itineraryEntry.findMany({
          where: { tripId: String(args.tripId ?? "") },
          orderBy: [{ date: "asc" }, { time: "asc" }],
        });
        break;
      }
      case "list_saved_places": {
        result = await prisma.savedPlace.findMany({
          where: { OR: [{ userId }, { userId: null }], ...(args.city ? { city: { contains: String(args.city) } } : {}) },
          orderBy: { createdAt: "desc" },
        });
        break;
      }
      case "get_budget": {
        result = await prisma.budget.findUnique({ where: { tripId: String(args.tripId ?? "") } });
        break;
      }
      case "list_reminders": {
        result = await prisma.reminder.findMany({
          where: { userId, ...(args.tripId ? { tripId: String(args.tripId) } : {}) },
          orderBy: { dueDate: "asc" },
        });
        break;
      }
      case "list_inbox": {
        result = await prisma.inboxItem.findMany({ where: { userId }, orderBy: { createdAt: "desc" } });
        break;
      }
      case "search_buddies": {
        result = await prisma.traveller.findMany({
          where: args.destination ? { destination: { contains: String(args.destination) } } : {},
          orderBy: { matchPercent: "desc" },
        });
        break;
      }
      default:
        return res.status(400).json({ error: { message: `Unknown MCP tool: ${tool}` } });
    }
  } catch (err) {
    await prisma.mcpActivity.create({ data: { tool, status: "error", detail: String(err) } });
    return res.status(500).json({ error: { message: "MCP tool failed" } });
  }
  await prisma.mcpActivity.create({ data: { tool, status: "ok", detail: JSON.stringify(args).slice(0, 500) } });
  return res.json({ status: "ok", tool, result });
});

const connectionSchema = z.object({
  provider: z.enum(["ChatGPT", "Claude", "Gemini"]),
  scope: z.enum(["read-only", "read-write"]).default("read-only"),
});

mcpRouter.get("/connections", async (_req, res) => {
  const connections = await prisma.mcpConnection.findMany({ orderBy: { createdAt: "asc" } });
  return res.json({ connections });
});

mcpRouter.post("/connections", async (req, res) => {
  const parsed = connectionSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const connection = await prisma.mcpConnection.upsert({
    where: { provider: parsed.data.provider },
    create: { provider: parsed.data.provider, scope: parsed.data.scope, connected: true },
    update: { scope: parsed.data.scope, connected: true },
  });
  return res.status(201).json({ connection });
});

mcpRouter.delete("/connections/:provider", async (req, res) => {
  await prisma.mcpConnection.deleteMany({ where: { provider: req.params.provider } });
  return res.json({ deleted: true });
});

mcpRouter.get("/activity", async (_req, res) => {
  const activity = await prisma.mcpActivity.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return res.json({ activity });
});
