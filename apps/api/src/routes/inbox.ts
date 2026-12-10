import { Router } from "express";
import { z } from "zod";
import { authMiddleware, AuthRequest } from "../auth";
import { prisma } from "../db";
import { callGeminiJson, isGeminiEnabled } from "../ai/geminiClient";
import { callOpenAiJson, isOpenAiEnabled } from "../ai/openaiClient";

export const inboxRouter = Router();
inboxRouter.use(authMiddleware);

// Honest prefill: we only fill in fields for places we actually know.
// Anything else stays blank / needs-review — we never invent an address,
// a price or a place name from a link we cannot identify.
//
// Two sources, in order:
//  1. Known-place keyword match (instant, no LLM call) — the place name
//     is in the link slug or the pasted text.
//  2. LLM extraction (Gemini free tier, then OpenAI) — the model may ONLY
//     use information actually present in the link URL or the pasted text.
//     It cannot fetch Instagram/TikTok: a bare reel link carries no place
//     information at all (just an opaque shortcode), so for those the LLM
//     must say "not identified" and the draft stays blank for Noor to fill
//     in. We never invent details.
const KNOWN_PLACES: { match: RegExp; fields: { name: string; city: string; category: string; address?: string; cost?: string; notes?: string; photoUrl?: string } }[] = [
  { match: /roscioli/i, fields: { name: "Roscioli Salumeria", city: "Rome", category: "food", address: "Via dei Giubbonari 21, Rome", cost: "€28", notes: "Deli-restaurant in Rome — book ahead.", photoUrl: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80" } },
  { match: /pantheon/i, fields: { name: "Pantheon", city: "Rome", category: "sightseeing", address: "Piazza della Rotonda, Rome", cost: "€5", notes: "Ancient temple with the famous oculus." } },
  { match: /sant.?eustachio/i, fields: { name: "Sant'Eustachio Il Caffè", city: "Rome", category: "coffee", address: "Piazza di Sant'Eustachio 82, Rome", cost: "€4", notes: "Classic Roman standing espresso." } },
  { match: /badshahi/i, fields: { name: "Badshahi Mosque", city: "Lahore", category: "sightseeing", address: "Walled City, Lahore", cost: "Free", notes: "Lahore's icon — go early, dress modestly.", photoUrl: "https://commons.wikimedia.org/wiki/Special:FilePath/Badshahi%20Mosque%20July%201%202005%20pic26%20by%20Ali%20Imran.jpg?width=1200" } },
  { match: /livraria lello|lello/i, fields: { name: "Livraria Lello", city: "Porto", category: "sightseeing", address: "Rua das Carmelitas 144, Porto", cost: "€8", notes: "Famous bookshop — book a timed ticket." } },
  { match: /taylor'?s|port wine cellar/i, fields: { name: "Taylor's Port Lodge", city: "Porto", category: "activity", address: "Rua do Choupelo 250, Vila Nova de Gaia", cost: "€18", notes: "Port wine cellar tour and tasting." } },
  { match: /tram 28/i, fields: { name: "Tram 28", city: "Lisbon", category: "transport", address: "Martim Moniz, Lisbon", cost: "€3", notes: "Classic ride through Alfama and Graça." } },
  { match: /fushimi inari/i, fields: { name: "Fushimi Inari Taisha", city: "Kyoto", category: "sightseeing", address: "68 Fukakusa Yabunouchicho, Fushimi, Kyoto", cost: "Free", notes: "Thousand vermilion torii gates — go before 08:00." } },
  { match: /camellia/i, fields: { name: "Camellia Tea House", city: "Kyoto", category: "activity", address: "Gion, Kyoto", cost: "€25", notes: "Tea ceremony — book a small-group ceremony in advance." } },
  // The rest of the seed's Rome day plan (seed.ts Rome itinerary) — same
  // honest details as the seed, so a pasted link naming one of these
  // prefills instead of staying blank.
  { match: /colosseum|roman forum/i, fields: { name: "Colosseum and Roman Forum", city: "Rome", category: "sightseeing", address: "Piazza del Colosseo 1, Rome", cost: "€18", notes: "Timed ticket — the Forum is included." } },
  { match: /vatican|st peter'?s/i, fields: { name: "Vatican Museums and St Peter's", city: "Rome", category: "sightseeing", address: "Viale Vaticano, Rome", cost: "€20", notes: "Book a timed entry — allow a full morning." } },
  { match: /trevi/i, fields: { name: "Trevi Fountain", city: "Rome", category: "sightseeing", address: "Piazza di Trevi, Rome", cost: "Free", notes: "Go early — it gets crowded by mid-morning." } },
  { match: /trastevere/i, fields: { name: "Trastevere", city: "Rome", category: "sightseeing", address: "Piazza di Santa Maria in Trastevere, Rome", cost: "Free", notes: "Wander the lanes — best in the late afternoon." } },
  { match: /testaccio/i, fields: { name: "Testaccio Market", city: "Rome", category: "food", address: "Via Aldo Manuzio 66, Rome", cost: "€18", notes: "Food walk — mornings are best." } },
  { match: /villa borghese/i, fields: { name: "Villa Borghese", city: "Rome", category: "sightseeing", address: "Piazzale Napoleone 1, Rome", cost: "€15", notes: "Gardens are free; the gallery needs a timed ticket." } },
  { match: /campo de'? fiori/i, fields: { name: "Campo de' Fiori", city: "Rome", category: "food", address: "Piazza Campo de' Fiori, Rome", cost: "€12", notes: "Morning market, then coffee in the square." } },
  { match: /piazza navona/i, fields: { name: "Piazza Navona", city: "Rome", category: "sightseeing", address: "Piazza Navona, Rome", cost: "Free", notes: "Baroque square — good for an evening stroll." } },
  { match: /gelateria del teatro/i, fields: { name: "Gelateria del Teatro", city: "Rome", category: "food", address: "Via di San Simone 70, Rome", cost: "€6", notes: "Gelato near Piazza Navona." } },
];

const KNOWN_CATEGORIES = ["food", "coffee", "sightseeing", "activity", "transport", "stay", "other"] as const;

const llmExtractionSchema = z.object({
  identified: z.boolean(),
  name: z.string().optional(),
  city: z.string().optional(),
  category: z.string().optional(),
  address: z.string().optional(),
  cost: z.string().optional(),
  notes: z.string().optional(),
});

function prefill(sourceUrl: string | undefined, text: string | undefined) {
  const hay = `${sourceUrl ?? ""} ${text ?? ""}`;
  const hit = KNOWN_PLACES.find((k) => k.match.test(hay));
  return hit ? hit.fields : null;
}

/** Stock photo for a known place by name + city (used at confirm time). */
function knownPhotoFor(name: string, city: string): string | null {
  const n = name.trim().toLowerCase();
  const c = city.trim().toLowerCase();
  const hit = KNOWN_PLACES.find((k) => k.fields.name.toLowerCase() === n && k.fields.city.toLowerCase() === c);
  return hit?.fields.photoUrl ?? null;
}

// Screenshots are stored on the item as a data URL (local JSON store only
// — the API body limit is 1mb, so anything larger is rejected). A data URL
// is review-only: it is never copied onto a Saved Place at confirm time.
const MAX_SCREENSHOT_DATA_URL_CHARS = 900_000;

/** Words in a URL path that could carry a place name (slug words, not an opaque shortcode). */
function urlHasUsableWords(sourceUrl: string | undefined): boolean {
  if (!sourceUrl) return false;
  try {
    const path = new URL(sourceUrl).pathname;
    return path.split(/[^a-zA-Z]+/).some((w) => w.length >= 4 && !/^[a-z0-9]{8,}$/i.test(w) && !/^(reel|reels|post|p|watch|video|share)$/i.test(w));
  } catch {
    return /[a-z]{4,}/i.test(sourceUrl);
  }
}

/**
 * Ask the LLM to extract a place from what the user actually pasted.
 * The model is told explicitly it cannot fetch the link and must only use
 * information present in the URL/text. Returns null when nothing can be
 * identified — never invented details. Throws nothing; any LLM failure
 * just means "not identified".
 */
async function extractWithLlm(sourceUrl: string | undefined, text: string | undefined): Promise<{ name: string; city: string; category: string; address?: string; cost?: string; notes?: string } | null> {
  const prompt = `Extract a travel place from what a user pasted into a travel inbox. You CANNOT fetch or open any link — you only have the link URL and the pasted text below. Use ONLY information actually present there. An Instagram/TikTok link on its own (e.g. instagram.com/reel/<shortcode>) carries NO place information — the shortcode is opaque — so if the text does not name a place, answer identified=false. NEVER invent a place name, address, city or cost. If the text names a place (e.g. "Roscioli in Rome, Via dei Giubbonari 21"), extract it. If the text only describes a place without naming it, answer identified=false.

Link: ${sourceUrl ?? "(none)"}
Text: ${text ?? "(none)"}

Reply with JSON only, exactly this shape:
{"identified": true|false, "name": "place name or null", "city": "city or null", "category": "food|coffee|sightseeing|activity|transport|stay|other", "address": "address or null", "cost": "cost or null", "notes": "one short note or null"}`;

  let raw: string | null = null;
  try {
    if (isGeminiEnabled()) raw = await callGeminiJson([{ role: "system", content: "You extract travel places from pasted links and notes. Reply with JSON only. Never invent details." }, { role: "user", content: prompt }], 15_000);
    else if (isOpenAiEnabled()) raw = await callOpenAiJson([{ role: "system", content: "You extract travel places from pasted links and notes. Reply with JSON only. Never invent details." }, { role: "user", content: prompt }], 15_000);
  } catch {
    return null;
  }
  if (!raw) return null;
  const parsed = llmExtractionSchema.safeParse(JSON.parse(raw));
  if (!parsed.success || !parsed.data.identified) return null;
  const d = parsed.data;
  const name = (d.name ?? "").trim();
  const city = (d.city ?? "").trim();
  if (!name || !city) return null;
  // Reject sentence-like "names" (a must-do sentence, not a place) and
  // anything implausibly long for a place name.
  if (name.split(/\s+/).length > 8 || /\b(i like|i want|want to|go to|looking for)\b/i.test(name)) return null;
  const category = (d.category ?? "other").toLowerCase();
  return {
    name, city,
    category: (KNOWN_CATEGORIES as readonly string[]).includes(category) ? category : "other",
    address: (d.address ?? "").trim() || undefined,
    cost: (d.cost ?? "").trim() || undefined,
    notes: (d.notes ?? "").trim() || undefined,
  };
}

/** Find an existing Saved Place for this user by name + city (case-insensitive). */
async function findExistingPlace(userId: string, name: string, city: string) {
  const places = await prisma.savedPlace.findMany({ where: { userId } });
  const n = name.trim().toLowerCase();
  const c = city.trim().toLowerCase();
  return places.find((p: any) => String(p.name).trim().toLowerCase() === n && String(p.city).trim().toLowerCase() === c) ?? null;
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
    // Screenshot upload: the image itself, as a data URL. AI cannot read
    // the image — the item is saved with the user's typed details, and
    // the data URL is only the card thumbnail (never copied to a Saved
    // Place at confirm time). Capped well under the 1mb JSON body limit.
    photoUrl: z.string().optional(),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  const { sourceType, sourceUrl, text, photoUrl } = parsed.data;
  if (!sourceUrl && !text && !photoUrl) return res.status(400).json({ error: { message: "Provide sourceUrl, text, or a screenshot" } });
  if (photoUrl?.startsWith("data:") && photoUrl.length > MAX_SCREENSHOT_DATA_URL_CHARS) {
    return res.status(400).json({ error: { message: "Screenshot is too large — please use a smaller image (under 500 KB)." } });
  }
  const known = prefill(sourceUrl, text);
  let fields = known;
  let extraction: "known" | "llm" | "none" = known ? "known" : "none";
  if (!fields && (text?.trim() || urlHasUsableWords(sourceUrl))) {
    // The pasted text (or link slug) may name a place the keyword list
    // does not know — let the LLM read it. A bare opaque reel link skips
    // this: there is nothing for the LLM to read, so it would only guess.
    fields = await extractWithLlm(sourceUrl, text);
    if (fields) extraction = "llm";
  }
  const item = await prisma.inboxItem.create({
    data: {
      sourceType, sourceUrl, text, userId: req.userId,
      status: "needs-review",
      name: fields?.name ?? null,
      city: fields?.city ?? null,
      category: fields?.category ?? null,
      address: fields?.address ?? null,
      cost: fields?.cost ?? null,
      notes: fields
        ? fields.notes ?? null
        : sourceType === "screenshot"
          ? "Screenshots can't be read — please type the place name and city below and confirm."
          : "We couldn't identify this place from the link — Instagram links don't include the place name, so please type the place name and city below and confirm.",
      // The user's own screenshot wins as the card thumbnail; otherwise
      // use the known place's photo, if it has one.
      photoUrl: photoUrl ?? (fields && "photoUrl" in fields ? (fields as any).photoUrl ?? null : null),
    },
  });
  return res.status(201).json({ item, prefilled: Boolean(fields), extraction });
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
  // Dedup: confirming the same place twice (or confirming an item that
  // was already saved, e.g. the seeded Camellia Tea House) must not
  // create a second Saved Place — reuse the existing one.
  const existing = await findExistingPlace(req.userId as string, name, city);
  // A screenshot data URL is review-only — it never becomes the Saved
  // Place's photo. A known place gets its stock photo instead; anything
  // else gets no photo (the frontend falls back to the city cover).
  const itemPhoto = o.photoUrl ?? item.photoUrl;
  const placePhotoUrl = itemPhoto?.startsWith("data:")
    ? (o.photoUrl?.startsWith("data:") ? null : (knownPhotoFor(name, city) ?? null))
    : (itemPhoto ?? null);
  const place = existing ?? await prisma.savedPlace.create({
    data: { name, city, category: o.category ?? item.category ?? "other", address: o.address ?? item.address, cost: o.cost ?? item.cost, notes: o.notes ?? item.notes, photoUrl: placePhotoUrl, tripId: o.tripId ?? null, userId: req.userId },
  });
  const updated = await prisma.inboxItem.update({ where: { id: item.id }, data: { status: "saved", name, city } });
  return res.json({ item: updated, place, alreadySaved: Boolean(existing) });
});

inboxRouter.delete("/:id", async (req: AuthRequest, res) => {
  await prisma.inboxItem.deleteMany({ where: { id: req.params.id, userId: req.userId } });
  return res.json({ deleted: true });
});
