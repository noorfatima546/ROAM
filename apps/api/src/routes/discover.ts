// Discover — budget-based destination discovery (PRODUCT_VISION.md
// pillar 1). POST /api/discover, no auth: discovery is the front door,
// so a signed-out visitor gets suggestions too. A token, if present,
// is simply ignored.
//
// Provider order (same as AI planning): Gemini → OpenAI → offline KB.
// The LLM must return at least 3 valid suggestions, otherwise the next
// provider (then the offline KB) takes over — a partial LLM reply is
// never shown as a full result. `source` is the honest label of the
// generator that produced the suggestions: "gemini" | "openai" |
// "offline". Every cost is recomputed server-side from the per-person
// parts, so the card's numbers always add up:
//   transport = travellers x transportPp
//   stay      = travellers x nights x stayPpNight, where
//               nights = days - 1 (a 4-day trip Mar 14-17 has 3 nights —
//               you leave on the last day, you don't sleep there)
//   dailySpend= travellers x days x dailySpendPp
//   total     = transport + stay + dailySpend
// All prices are estimates — ROAM has no live flight/hotel pricing and
// never presents them as quotes.

import { Router } from "express";
import { z } from "zod";
import { callGeminiJson, isGeminiEnabled } from "../ai/geminiClient";
import { callOpenAiJson, isOpenAiEnabled } from "../ai/openaiClient";
import { DISCOVER_KB, KbDestination } from "../ai/discoverKb";
import { resolveCoverForCity } from "../coverLookup";

export const discoverRouter = Router();

const discoverSchema = z.object({
  departure: z.string().trim().min(1).max(80).default("Germany"),
  totalBudget: z.number().positive().max(20000),
  days: z.number().int().min(1).max(14),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  travellers: z.number().int().min(1).max(12).default(1),
  interests: z.array(z.string().trim().min(1).max(30)).max(10).default([]),
  atmosphere: z.enum(["lively", "relaxed", "culture", "beach", "food", "nature"]).optional(),
  pace: z.enum(["Relaxed", "Balanced", "Packed"]).default("Balanced"),
  transport: z.enum(["any", "flight", "train", "bus", "car"]).default("any"),
  weather: z.enum(["any", "warm", "cool", "cold"]).default("any"),
});

type DiscoverInput = z.infer<typeof discoverSchema>;

export interface DiscoverCosts {
  transport: number;
  stay: number;
  dailySpend: number;
  total: number;
  perPerson: number;
}

export interface DiscoverSuggestion {
  city: string;
  country: string;
  /** Real photo of the city, or null — the frontend shows its neutral
   *  placeholder then. Never another city's photo. */
  coverUrl: string | null;
  matchReasons: string[];
  costs: DiscoverCosts;
  weather: string;
  highlights: string[];
  bestAreas: string[];
  travelTime: string;
}

function stripCodeFences(text: string): string {
  const t = text.trim();
  if (!t.startsWith("```")) return t;
  return t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
}

/** Whole-trip costs from per-person parts. Single place that does the
 *  arithmetic, used by the LLM path and the offline path alike. */
function buildCosts(
  transportPp: number,
  stayPpNight: number,
  dailySpendPp: number,
  days: number,
  travellers: number,
): DiscoverCosts {
  const nights = Math.max(0, days - 1);
  const transport = Math.round(transportPp) * travellers;
  const stay = Math.round(stayPpNight) * nights * travellers;
  const dailySpend = Math.round(dailySpendPp) * days * travellers;
  const total = transport + stay + dailySpend;
  return { transport, stay, dailySpend, total, perPerson: Math.round(total / travellers) };
}

async function withCover(
  s: Omit<DiscoverSuggestion, "coverUrl">,
): Promise<DiscoverSuggestion> {
  const cover = await resolveCoverForCity(s.city);
  return { ...s, coverUrl: cover.coverUrl };
}

/* ------------------------------------------------------------------ */
/* Offline KB                                                          */
/* ------------------------------------------------------------------ */

interface ScoredKb {
  dest: KbDestination;
  score: number;
  reasons: string[];
  costs: DiscoverCosts;
}

function scoreKb(input: DiscoverInput): DiscoverSuggestion[] {
  const interests = input.interests.map((i) => i.toLowerCase());
  const scored: ScoredKb[] = DISCOVER_KB.map((dest) => {
    const costs = buildCosts(dest.transportPp, dest.stayPpNight, dest.dailySpendPp, input.days, input.travellers);
    let score = 0;
    const reasons: string[] = [];
    // Budget fit — the point of Discover.
    if (costs.total <= input.totalBudget) {
      score += 4;
      reasons.push(`€${costs.total} total — fits your €${input.totalBudget} budget`);
    } else if (costs.total <= input.totalBudget * 1.2) {
      score += 2;
      reasons.push(`€${costs.total - input.totalBudget} over your €${input.totalBudget} budget`);
    } else if (costs.total <= input.totalBudget * 1.5) {
      reasons.push(`€${costs.total - input.totalBudget} over your €${input.totalBudget} budget`);
    } else {
      score -= 3;
      reasons.push(`€${costs.total - input.totalBudget} over your €${input.totalBudget} budget`);
    }
    // Interests actually entered.
    const matched = interests.filter((i) => dest.interests.includes(i));
    score += Math.min(matched.length, 3);
    if (matched.length > 0) {
      const names = matched.slice(0, 3).map((m) => m[0].toUpperCase() + m.slice(1));
      reasons.push(`Great for ${names.join(" and ").toLowerCase()}`);
    }
    // Atmosphere.
    if (input.atmosphere && dest.atmospheres.includes(input.atmosphere)) {
      score += 2;
    }
    // Transport preference.
    if (input.transport === "train") score += dest.trainOk ? 1 : -2;
    if (input.transport === "car") score += dest.carOk ? 1 : -2;
    if (input.transport === "bus") score += dest.transportPp <= 70 ? 1 : 0;
    // Weather preference.
    if (input.weather === "warm" && dest.warm) score += 1;
    if (input.weather === "cold" && dest.snowy) score += 1;
    if (input.weather === "cool" && dest.cool) score += 1;
    reasons.push(dest.why);
    return { dest, score, reasons: reasons.slice(0, 3), costs };
  });
  // Never return an empty list: if everything is far over budget, the
  // cheapest three still show, honestly labelled as over budget.
  const affordable = scored.filter((s) => s.costs.total <= input.totalBudget * 2);
  const pool = affordable.length >= 3 ? affordable : [...scored].sort((a, b) => a.costs.total - b.costs.total).slice(0, 3);
  return pool
    .sort((a, b) => b.score - a.score || a.costs.total - b.costs.total)
    .slice(0, 5)
    .map((s) => ({
      city: s.dest.city,
      country: s.dest.country,
      coverUrl: null, // resolved below, in parallel
      matchReasons: s.reasons,
      costs: s.costs,
      weather: s.dest.weather,
      highlights: s.dest.highlights,
      bestAreas: s.dest.bestAreas,
      travelTime: s.dest.travelTime,
    }));
}

async function offlineDiscover(input: DiscoverInput): Promise<DiscoverSuggestion[]> {
  const suggestions = scoreKb(input);
  return Promise.all(suggestions.map(withCover));
}

/* ------------------------------------------------------------------ */
/* LLM path (Gemini, then OpenAI)                                      */
/* ------------------------------------------------------------------ */

const llmSuggestionSchema = z.object({
  city: z.string().trim().min(1).max(60),
  country: z.string().trim().min(1).max(60),
  transportPp: z.number().positive().max(2000),
  stayPpNight: z.number().positive().max(1000),
  dailySpendPp: z.number().positive().max(1000),
  travelTime: z.string().trim().min(1).max(120),
  weather: z.string().trim().min(1).max(200),
  highlights: z.array(z.string().trim().min(1).max(120)).min(3).max(5),
  bestAreas: z.array(z.string().trim().min(1).max(80)).min(1).max(4),
  matchReasons: z.array(z.string().trim().min(1).max(160)).min(1).max(4),
});

const llmResponseSchema = z.object({
  suggestions: z.array(llmSuggestionSchema).min(3).max(5),
});

function buildDiscoverPrompt(input: DiscoverInput): { system: string; user: string } {
  const system = [
    "You are ROAM, a personal travel assistant. Suggest real destinations that fit the traveller's budget.",
    "Rules:",
    "- Only real cities. Never invent a place, and never suggest a city you cannot place on a map.",
    "- Costs are honest budget estimates in EUR, per person: return transport (cheapest sensible option from the departure), stay per night (budget stay), daily spend (food + activities + local transport). Never present them as live or bookable prices.",
    "- Every suggestion must be reachable from the departure by the requested transport where possible.",
    "- Match reasons must be specific to what the traveller asked for (their budget, interests, atmosphere) — no generic praise.",
    "- Reply with JSON only, exactly this shape: {\"suggestions\": [{\"city\": \"…\", \"country\": \"…\", \"transportPp\": 0, \"stayPpNight\": 0, \"dailySpendPp\": 0, \"travelTime\": \"~4h by train\", \"weather\": \"…\", \"highlights\": [\"…\", \"…\", \"…\"], \"bestAreas\": [\"…\"], \"matchReasons\": [\"…\", \"…\"]}]}.",
  ].join("\n");
  const user = [
    `Departure: ${input.departure}.`,
    `Total budget: €${input.totalBudget} for ${input.travellers} ${input.travellers === 1 ? "traveller" : "travellers"}, ${input.days} days${input.startDate ? ` starting ${input.startDate}` : ""}.`,
    `Interests: ${input.interests.length ? input.interests.join(", ") : "none given"}.`,
    `Atmosphere: ${input.atmosphere ?? "no preference"}. Pace: ${input.pace}.`,
    `Transport: ${input.transport === "any" ? "any" : input.transport}. Preferred weather: ${input.weather === "any" ? "no preference" : input.weather}.`,
    `Suggest 3 to 5 destinations. Prefer places whose total (transport + stay x nights (one fewer than days) + daily spend x days, per person) fits the budget; if a place is slightly over, say so in its match reasons — never shrink the costs to fit.`,
  ].join("\n");
  return { system, user };
}

async function llmDiscover(
  input: DiscoverInput,
): Promise<{ source: "gemini" | "openai"; suggestions: DiscoverSuggestion[] } | null> {
  const { system, user } = buildDiscoverPrompt(input);
  const attempts: { name: "gemini" | "openai"; enabled: boolean; call: () => Promise<string> }[] = [
    {
      name: "gemini",
      enabled: isGeminiEnabled(),
      call: () => callGeminiJson([{ role: "system", content: system }, { role: "user", content: user }]),
    },
    {
      name: "openai",
      enabled: isOpenAiEnabled(),
      call: () => callOpenAiJson([{ role: "system", content: system }, { role: "user", content: user }]),
    },
  ];
  for (const attempt of attempts) {
    if (!attempt.enabled) continue;
    try {
      const raw = await attempt.call();
      const parsed = llmResponseSchema.safeParse(JSON.parse(stripCodeFences(raw)));
      if (!parsed.success) {
        console.warn(`[discover] ${attempt.name} returned an invalid response, falling through`);
        continue;
      }
      // Recompute every total from the parts — never trust the model's
      // arithmetic — then sort by budget fit (fits first, then cheapest).
      const suggestions: DiscoverSuggestion[] = parsed.data.suggestions.map((s) => ({
        city: s.city,
        country: s.country,
        coverUrl: null, // resolved below, in parallel
        matchReasons: s.matchReasons.slice(0, 3),
        costs: buildCosts(s.transportPp, s.stayPpNight, s.dailySpendPp, input.days, input.travellers),
        weather: s.weather,
        highlights: s.highlights.slice(0, 3),
        bestAreas: s.bestAreas.slice(0, 3),
        travelTime: s.travelTime,
      }));
      suggestions.sort((a, b) => {
        const aFits = a.costs.total <= input.totalBudget ? 0 : 1;
        const bFits = b.costs.total <= input.totalBudget ? 0 : 1;
        return aFits - bFits || a.costs.total - b.costs.total;
      });
      console.log(`[discover] provider=${attempt.name} suggestions=${suggestions.length}`);
      return { source: attempt.name, suggestions: await Promise.all(suggestions.map(withCover)) };
    } catch (err) {
      // Timeout / HTTP error / bad key: move to the next provider (then
      // offline). Never fail the whole request for one provider.
      console.warn(`[discover] ${attempt.name} failed: ${err instanceof Error ? err.message : err}`);
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Route                                                               */
/* ------------------------------------------------------------------ */

discoverRouter.post("/", async (req, res) => {
  const parsed = discoverSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: { message: parsed.error.issues.map((i) => i.message).join(", ") } });
  }
  const input = parsed.data;
  try {
    const llm = await llmDiscover(input);
    if (llm) return res.json({ source: llm.source, suggestions: llm.suggestions });
    const suggestions = await offlineDiscover(input);
    console.log(`[discover] provider=offline suggestions=${suggestions.length}`);
    return res.json({ source: "offline", suggestions });
  } catch (err) {
    console.error("[discover] failed", err);
    return res.status(502).json({ error: { message: "Couldn't find destinations right now — try again in a minute." } });
  }
});
