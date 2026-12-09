import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";

export const inboxRouter = Router();
inboxRouter.use(authMiddleware);

// Honest prefill: we only fill in fields for places we actually know.
// Anything else stays blank / needs-review — we never invent an address,
// a price or a place name from a link we cannot identify.
const KNOWN_PLACES: { match: RegExp; fields: { name: string; city: string; category: string; address?: string; cost?: string; notes?: string; photoUrl?: string } }[] = [
  { match: /roscioli/i, fields: { name: "Roscioli Salumeria", city: "Rome", category: "food", address: "Via dei Giubbonari 21, Rome", cost: "€28", notes: "Deli-restaurant in Rome — book ahead.", photoUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Colosseum%20in%20Rome%2C%20Italy%20-%20April%202007.jpg?width=1200" } },
  { match: /pantheon/i, fields: { name: "Pantheon", city: "Rome", category: "sightseeing", address: "Piazza della Rotonda, Rome", cost: "€5", notes: "Ancient temple with the famous oculus." } },
  { match: /sant.?eustachio/i, fields: { name: "Sant'Eustachio Il Caffè", city: "Rome", category: "coffee", address: "Piazza di Sant'Eustachio 82, Rome", cost: "€4", notes: "Classic Roman standing espresso." } },
  { match: /badshahi/i, fields: { name: "Badshahi Mosque", city: "Lahore", category: "sightseeing", address: "Walled City, Lahore", cost: "Free", notes: "Lahore's icon — go early, dress modestly.", photoUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Badshahi%20Mosque%20July%201%202005%20pic26%20by%20Ali%20Imran.jpg?width=1200" } },
  { match: /livraria lello|lello/i, fields: { name: "Livraria Lello", city: "Porto", category: "sightseeing", address: "Rua das Carmelitas 144, Porto", cost: "€8", notes: "Famous bookshop — book a timed ticket." } },
  { match: /taylor'?s|port wine cellar/i, fields: { name: "Taylor's Port Lodge", city: "Porto", category: "activity", address: "Rua do Choupelo 250, Vila Nova de Gaia", cost: "€18", notes: "Port wine cellar tour and tasting." } },
  { match: /tram 28/i, fields: { name: "Tram 28", city: "Lisbon", category: "transport", address: "Martim Moniz, Lisbon", cost: "€3", notes: "Classic ride through Alfama and Graça." } },
  { match: /fushimi inari/i, fields: { name: "Fushimi Inari Taisha", city: "Kyoto", category: "sightseeing", address: "68 Fukakusa Yabunouchicho, Fushimi, Kyoto", cost: "Free", notes: "Thousand vermilion torii gates — go before 08:00." } },
];

function prefill(sourceUrl: string | undefined, text: string | undefined) {
  const hay = `${sourceUrl ?? ""} ${text ?? ""}`;
  const hit = KNOWN_PLACES.find((k) => k.match.test(hay));
  return hit ? hit.fields : null;
}

inboxRouter.get("/", async (req: AuthRequest, res) => {
  const { status } = req.query as Record<string, string | undefined>;
  const items = await prisma.inboxItem.findMany({
    where: { userId: req.userId, ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
  });
  return res.json({ items });
});

inboxRouter.post("/", async (req: AuthRequest, res) => {
  const parsed = z.object({
    sourceType: z.enum(["link", "note", "screenshot"]),
    sourceUrl: z.string().optional(),
    text: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const { sourceType, sourceUrl, text } = parsed.data;
  if (!sourceUrl && !text) return res.status(400).json({ error: { message: "Provide sourceUrl or text" } });
  const known = prefill(sourceUrl, text);
  const item = await prisma.inboxItem.create({
    data: {
      sourceType, sourceUrl, text, userId: req.userId,
      status: "needs-review",
      name: known?.name ?? null,
      city: known?.city ?? null,
      category: known?.category ?? null,
      address: known?.address ?? null,
      cost: known?.cost ?? null,
      notes: known ? known.notes ?? null : "We couldn't identify this place from the link/text — please fill in the details and confirm.",
      photoUrl: known?.photoUrl ?? null,
    },
  });
  return res.status(201).json({ item, prefilled: Boolean(known) });
});

inboxRouter.post("/:id/confirm", async (req: AuthRequest, res) => {
  const item = await prisma.inboxItem.findFirst({ where: { id: req.params.id, userId: req.userId } });
  if (!item) return res.status(404).json({ error: { message: "Inbox item not found" } });
  // Allow the user to correct fields at confirm time.
  const overrides = z.object({
    name: z.string().optional(), city: z.string().optional(), category: z.string().optional(),
    address: z.string().optional(), cost: z.string().optional(), notes: z.string().optional(),
    photoUrl: z.string().optional(), tripId: z.string().optional(),
  }).safeParse(req.body ?? {});
  const o = overrides.success ? overrides.data : {};
  const name = o.name ?? item.name;
  const city = o.city ?? item.city;
  if (!name || !city) {
    return res.status(400).json({ error: { message: "Name and city are required before confirming — please fill them in." } });
  }
  const place = await prisma.savedPlace.create({
    data: { name, city, category: o.category ?? item.category ?? "other", address: o.address ?? item.address, cost: o.cost ?? item.cost, notes: o.notes ?? item.notes, photoUrl: o.photoUrl ?? item.photoUrl, tripId: o.tripId ?? null, userId: req.userId },
  });
  const updated = await prisma.inboxItem.update({ where: { id: item.id }, data: { status: "saved", name, city } });
  return res.json({ item: updated, place });
});

inboxRouter.delete("/:id", async (req: AuthRequest, res) => {
  await prisma.inboxItem.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  return res.json({ deleted: true });
});
