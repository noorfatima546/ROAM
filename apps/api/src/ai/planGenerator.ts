// ROAM AI plan generator.
//
// Three paths, same contract (generateAiPlan returns AiPlanResponse),
// tried in order, per chunk:
//  1. Gemini (when GEMINI_API_KEY is set) — PRIMARY real LLM, free tier,
//     see geminiClient.ts. Server-side only; the key never reaches the
//     frontend. Noor chose Gemini on 9 Dec 2026 so ROAM stays free.
//  2. OpenAI (when OPENAI_API_KEY is set) — optional paid fallback LLM,
//     see openaiClient.ts. Kept because it was already integrated.
//  3. Offline fallback — deterministic, NO API key required, from a curated
//     per-city knowledge base. Used when no key is configured, or when an
//     LLM chunk fails (per chunk, so one bad chunk never loses the trip).
//     A Gemini 429 (free-tier daily limit) falls back here, never failing
//     the whole plan.
//
// Preference-first: the caller must collect the traveller's preferences
// (pace, interests, must-dos, avoids) BEFORE calling this. The generator
// then builds a day-by-day plan honouring those preferences.
//
// Reliability rules (the fix for the old "11-day trips time out" bug):
//  - trips are capped at 14 days; longer requests are rejected up front
//  - days are chunked into groups of at most 4 days and generated in
//    PARALLEL with Promise.all, so an 11-day Porto trip is 3 small chunks,
//    not one giant call
//  - a failed / blank chunk is retried ONCE (leaner for bad output,
//    once after a 2.5s backoff for HTTP/timeout errors); if it still
//    fails we fall back to the offline generator for that chunk, and
//    only throw a clear, typed error if even the offline chunk fails —
//    the route returns 502 { error: { code: "AI_PLAN_FAILED",
//    retryable: true } }. After assembly, any day that came back fully
//    generic while the rest of the trip used the LLM is re-attempted
//    once with the LLM (the Uganda Day 5 guard, 9 Dec 2026).
//
// City rule (the Lahore/Rome bug): a plan must only contain places in the
// requested destination city — never another city's places. The OpenAI
// prompt enforces this, and the offline fallback is city-matched by
// construction (per-city knowledge base, generic city-neutral pool otherwise).

import { z } from "zod";
import { callGeminiJson, getGeminiModel, isGeminiEnabled } from "./geminiClient";
import { callOpenAiJson, getOpenAiModel, isOpenAiEnabled } from "./openaiClient";
import { buildBudgetEstimate, resolveBudgets, type BudgetEstimate } from "../budgetEstimate";

export type Pace = "Relaxed" | "Balanced" | "Packed";

export interface TripPreferences {
  pace: Pace;
  interests: string[];
  /** Total budget for the WHOLE trip, including flights + hotel. The input
   *  Noor enters — never treated as a per-day amount. */
  totalBudget?: number | null;
  /** Kept for backward compatibility: derived from total ÷ days when a
   *  total is given; total = per-day x days when only this is given. */
  budgetPerDay?: number | null;
  style?: string | null;
  mornings?: string | null;
  food?: string | null;
  mustDos: string[];
  avoid: string[];
}

export interface AiPlanRequest {
  destination: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  preferences: TripPreferences;
}

export interface AiPlanDayEntry {
  time: string;
  title: string;
  place: string;
  durationMin: number;
  costEur: number;
  category: "coffee" | "sightseeing" | "food" | "activity" | "transport" | "stay" | "free-time" | "nightlife" | "shopping" | "other";
  notes?: string;
  walkToNext?: { minutes: number; metres: number } | null;
}

export type AiPlanDaySource = "gemini" | "openai" | "offline";

export interface AiPlanDay {
  date: string;
  entries: AiPlanDayEntry[];
  /** Which provider actually produced this day. Set by generateAiPlan
   *  (LLM chunks carry their provider; offline chunks carry "offline").
   *  Never present a day labelled "offline" as an AI plan — the
   *  frontend shows the honest offline line for those trips. */
  source?: AiPlanDaySource;
}

export interface AiSuggestedPlace {
  name: string;
  category: string;
  address?: string;
  cost?: string;
  why: string;
}

export interface AiPlanResponse {
  destination: string;
  startDate: string;
  endDate: string;
  days: AiPlanDay[];
  suggestedPlaces: AiSuggestedPlace[];
  /** Whole-plan source, honest by construction: "live" ONLY when every
   *  day came from an LLM (Gemini/OpenAI); "offline" when any day fell
   *  back to the offline guide. A generic offline day must never be
   *  presented as an AI plan. */
  source: "live" | "offline";
  /** Whole-trip budget estimate (Flights / Stay / Food / Transport /
   *  Sights / Other) that adds up to the total budget. Flights + Stay
   *  are an estimated allowance inside the total, not live prices. */
  budgetEstimate: BudgetEstimate;
}

export class AiPlanError extends Error {
  status: number;
  code: string;
  retryable: boolean;
  constructor(status: number, code: string, message: string, retryable = false) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

const MAX_DAYS = 14;
const MAX_CHUNK_DAYS = 4;

interface Stop {
  title: string;
  place: string;
  durationMin: number;
  costEur: number;
  category: AiPlanDayEntry["category"];
  notes?: string;
}

interface CityKB {
  stops: Stop[];
  suggested: AiSuggestedPlace[];
}

const ROME: CityKB = {
  stops: [
    { title: "Coffee at Sant'Eustachio Il Caffè", place: "Sant'Eustachio Il Caffè, Piazza di Sant'Eustachio 82", durationMin: 45, costEur: 4, category: "coffee", notes: "Classic Roman standing espresso — order at the counter." },
    { title: "Visit the Pantheon", place: "Pantheon, Piazza della Rotonda", durationMin: 90, costEur: 5, category: "sightseeing", notes: "Go early; the oculus light is best mid-morning." },
    { title: "Lunch at Roscioli Salumeria", place: "Roscioli Salumeria, Via dei Giubbonari 21", durationMin: 75, costEur: 28, category: "food", notes: "Deli-restaurant; book ahead, it fills up." },
    { title: "Colosseum and Roman Forum", place: "Colosseum, Piazza del Colosseo 1", durationMin: 180, costEur: 18, category: "sightseeing", notes: "Book a timed ticket — the Forum is included." },
    { title: "Wander Trastevere", place: "Trastevere", durationMin: 120, costEur: 0, category: "sightseeing", notes: "Cobbled lanes, Santa Maria in Trastevere, aperitivo at dusk." },
    { title: "Trevi Fountain and Piazza Navona", place: "Trevi Fountain", durationMin: 90, costEur: 0, category: "sightseeing", notes: "Trevi is quietest before 09:00; Navona for gelato." },
    { title: "Vatican Museums and St Peter's", place: "Vatican Museums", durationMin: 240, costEur: 20, category: "sightseeing", notes: "Sistine Chapel at the end — allow a full morning." },
    { title: "Villa Borghese gardens and gallery", place: "Villa Borghese", durationMin: 150, costEur: 15, category: "sightseeing", notes: "Gallery needs a timed booking; gardens are free." },
    { title: "Food walk in Testaccio", place: "Testaccio Market", durationMin: 120, costEur: 18, category: "food", notes: "Rome's foodie quarter — try supplì and trapizzino." },
    { title: "Aperitivo on Campo de' Fiori", place: "Campo de' Fiori", durationMin: 90, costEur: 12, category: "food", notes: "Morning market, evening aperitivo square." },
  ],
  suggested: [
    { name: "Pantheon", category: "sightseeing", address: "Piazza della Rotonda", cost: "€5", why: "Rome's best-preserved ancient temple — free to admire from outside, worth going in." },
    { name: "Roscioli Salumeria", category: "food", address: "Via dei Giubbonari 21", cost: "€28", why: "The deli lunch every Rome list mentions; book ahead." },
    { name: "Colosseum", category: "sightseeing", address: "Piazza del Colosseo 1", cost: "€18", why: "The icon — pair with the Forum on one ticket." },
    { name: "Trastevere", category: "sightseeing", address: "Trastevere", cost: "Free", why: "Evenings here beat the centre for food and atmosphere." },
  ],
};

const LISBON: CityKB = {
  stops: [
    { title: "Ride Tram 28 through Alfama", place: "Tram 28, Martim Moniz", durationMin: 60, costEur: 3, category: "transport", notes: "Board at Martim Moniz to get a seat; ride to Graça." },
    { title: "Wander Alfama's lanes", place: "Alfama", durationMin: 120, costEur: 0, category: "sightseeing", notes: "Lisbon's oldest quarter — viewpoints at Portas do Sol." },
    { title: "Pastéis de Belém", place: "Pastéis de Belém, Rua de Belém 84", durationMin: 45, costEur: 5, category: "food", notes: "The original custard tarts, warm from the oven." },
    { title: "Belém Tower and Jerónimos Monastery", place: "Belém Tower", durationMin: 150, costEur: 8, category: "sightseeing", notes: "Two icons side by side on the Tagus." },
    { title: "Lunch at Time Out Market", place: "Time Out Market, Mercado da Ribeira", durationMin: 75, costEur: 15, category: "food", notes: "Lisbon's best chefs under one roof." },
    { title: "Sunset at Miradouro da Graça", place: "Miradouro da Graça", durationMin: 60, costEur: 0, category: "sightseeing", notes: "Bring a drink; the view over the castle is the city's best." },
    { title: "Day trip to Sintra", place: "Sintra — Pena Palace", durationMin: 300, costEur: 25, category: "sightseeing", notes: "40 minutes by train from Rossio; Pena first, then the old town." },
    { title: "Fado evening in Alfama", place: "Alfama fado house", durationMin: 150, costEur: 35, category: "activity", notes: "Dinner + fado; book a small tasca, not a big show." },
    { title: "LX Factory and street art", place: "LX Factory, Alcântara", durationMin: 120, costEur: 0, category: "sightseeing", notes: "Converted industrial space — shops, books, brunch." },
    { title: "Coffee in Chiado", place: "Chiado", durationMin: 45, costEur: 4, category: "coffee", notes: "A Brasileira is the historic café; Chiado is Lisbon's elegant quarter." },
  ],
  suggested: [
    { name: "Tram 28", category: "transport", address: "Martim Moniz", cost: "€3", why: "The classic Lisbon ride through Alfama and Graça." },
    { name: "Pastéis de Belém", category: "food", address: "Rua de Belém 84", cost: "€5", why: "The original custard tart — worth the queue." },
    { name: "Belém Tower", category: "sightseeing", address: "Belém", cost: "€8", why: "Lisbon's riverside icon, next to Jerónimos Monastery." },
    { name: "Time Out Market", category: "food", address: "Mercado da Ribeira", cost: "€15", why: "One-stop tasting of Lisbon's best kitchens." },
  ],
};

const KYOTO: CityKB = {
  stops: [
    { title: "Fushimi Inari at sunrise", place: "Fushimi Inari Taisha", durationMin: 150, costEur: 0, category: "sightseeing", notes: "Go before 08:00 to walk the torii tunnels in peace." },
    { title: "Arashiyama bamboo grove", place: "Arashiyama Bamboo Grove", durationMin: 120, costEur: 0, category: "sightseeing", notes: "Early morning again; pair with Tenryu-ji temple." },
    { title: "Kinkaku-ji, the Golden Pavilion", place: "Kinkaku-ji", durationMin: 90, costEur: 4, category: "sightseeing", notes: "Best in morning light across the pond." },
    { title: "Nishiki Market tasting walk", place: "Nishiki Market", durationMin: 90, costEur: 12, category: "food", notes: "'Kyoto's kitchen' — pickles, tofu, skewers, sweets." },
    { title: "Evening stroll in Gion", place: "Gion, Hanamikoji", durationMin: 120, costEur: 0, category: "sightseeing", notes: "Historic geiko district; quiet, respectful walking after dusk." },
    { title: "Kiyomizu-dera and Sannenzaka", place: "Kiyomizu-dera", durationMin: 150, costEur: 4, category: "sightseeing", notes: "Wooden stage over the hillside; Sannenzaka lanes below." },
    { title: "Philosopher's Path", place: "Philosopher's Path", durationMin: 90, costEur: 0, category: "sightseeing", notes: "Canal-side walk past temples; lovely in any season." },
    { title: "Tea ceremony", place: "Camellia Tea House, Gion", durationMin: 60, costEur: 25, category: "activity", notes: "Book a small-group ceremony in advance." },
    { title: "Ramen in central Kyoto", place: "Kyoto ramen — Shijo", durationMin: 60, costEur: 10, category: "food", notes: "Counter ramen near Shijo-dori." },
    { title: "Nijo Castle", place: "Nijo Castle", durationMin: 120, costEur: 8, category: "sightseeing", notes: "Shogun's Kyoto residence; squeaking 'nightingale' floors." },
  ],
  suggested: [
    { name: "Fushimi Inari Taisha", category: "sightseeing", address: "68 Fukakusa Yabunouchicho, Fushimi", cost: "Free", why: "The thousand vermilion torii gates — Kyoto's defining walk." },
    { name: "Arashiyama Bamboo Grove", category: "sightseeing", address: "Arashiyama", cost: "Free", why: "Go early; it is magical before the crowds." },
    { name: "Nishiki Market", category: "food", address: "Nishiki-koji", cost: "€12", why: "Kyoto's kitchen — graze your way along it." },
    { name: "Gion", category: "sightseeing", address: "Hanamikoji, Gion", cost: "Free", why: "Kyoto's historic evening quarter." },
  ],
};

const LAHORE: CityKB = {
  stops: [
    { title: "Badshahi Mosque at opening", place: "Badshahi Mosque", durationMin: 90, costEur: 0, category: "sightseeing", notes: "One of the world's largest mosques — go early, dress modestly." },
    { title: "Lahore Fort", place: "Lahore Fort (Shahi Qila)", durationMin: 150, costEur: 3, category: "sightseeing", notes: "Right next to the mosque; Sheesh Mahal is the highlight." },
    { title: "Food Street at the Fort", place: "Fort Food Street", durationMin: 90, costEur: 8, category: "food", notes: "Rooftop views of the mosque at sunset; Lahori barbecue." },
    { title: "Wazir Khan Mosque", place: "Wazir Khan Mosque, Delhi Gate", durationMin: 60, costEur: 0, category: "sightseeing", notes: "Tile-work masterpiece inside the Walled City." },
    { title: "Shalimar Gardens", place: "Shalimar Gardens", durationMin: 90, costEur: 1, category: "sightseeing", notes: "Mughal terraced gardens — best in the morning." },
    { title: "Lahore Museum", place: "Lahore Museum, The Mall", durationMin: 120, costEur: 2, category: "sightseeing", notes: "Gandhara art and the Fasting Buddha." },
    { title: "Anarkali Bazaar", place: "Anarkali Bazaar", durationMin: 120, costEur: 0, category: "shopping", notes: "One of South Asia's oldest bazaars — textiles and street food." },
    { title: "Minar-e-Pakistan and Greater Iqbal Park", place: "Minar-e-Pakistan", durationMin: 60, costEur: 0, category: "sightseeing", notes: "Sunset views back toward the Fort." },
    { title: "Chai at a dhaba", place: "Lakshmi Chowk dhaba", durationMin: 45, costEur: 1, category: "coffee", notes: "Doodh patti and paratha — the Lahori breakfast." },
    { title: "Lahori breakfast — halwa puri", place: "Gawalmandi Food Street", durationMin: 60, costEur: 4, category: "food", notes: "Halwa puri and lassi, the classic Sunday breakfast." },
  ],
  suggested: [
    { name: "Badshahi Mosque", category: "sightseeing", address: "Walled City, Lahore", cost: "Free", why: "Lahore's icon — the trip's cover photo for a reason." },
    { name: "Lahore Fort", category: "sightseeing", address: "Shahi Qila", cost: "€3", why: "Sheesh Mahal and the ramparts, steps from the mosque." },
    { name: "Fort Food Street", category: "food", address: "Fort Road", cost: "€8", why: "Barbecue with a Badshahi Mosque view at sunset." },
    { name: "Wazir Khan Mosque", category: "sightseeing", address: "Delhi Gate", cost: "Free", why: "The Walled City's tile-work jewel." },
  ],
};

const PORTO: CityKB = {
  stops: [
    { title: "Coffee at Majestic Café", place: "Majestic Café, Rua Santa Catarina 112", durationMin: 45, costEur: 5, category: "coffee", notes: "Belle Époque café — Porto's grandest coffee stop." },
    { title: "Walk the Dom Luís I Bridge", place: "Dom Luís I Bridge", durationMin: 60, costEur: 0, category: "sightseeing", notes: "Cross the top deck on foot for the classic Douro view." },
    { title: "Ribeira waterfront stroll", place: "Ribeira", durationMin: 90, costEur: 0, category: "sightseeing", notes: "Colourful riverside houses, rabelo boats, cafés." },
    { title: "Port wine cellar tour and tasting", place: "Taylor's Port Lodge, Vila Nova de Gaia", durationMin: 120, costEur: 18, category: "activity", notes: "The must-do: a cellar tour across the river in Gaia." },
    { title: "Livraria Lello", place: "Livraria Lello, Rua das Carmelitas 144", durationMin: 60, costEur: 8, category: "sightseeing", notes: "The famous bookshop — book a timed ticket." },
    { title: "Clérigos Tower", place: "Clérigos Tower", durationMin: 60, costEur: 6, category: "sightseeing", notes: "225 steps; the best panorama over Porto." },
    { title: "Bolhão Market", place: "Bolhão Market", durationMin: 90, costEur: 0, category: "food", notes: "Fresh produce, cheese and a francesinha nearby." },
    { title: "Francesinha lunch", place: "Café Santiago, Rua Passos Manuel", durationMin: 75, costEur: 12, category: "food", notes: "Porto's legendary sandwich — come hungry." },
    { title: "São Bento station tiles", place: "São Bento Station", durationMin: 30, costEur: 0, category: "sightseeing", notes: "20,000 azulejo tiles telling Portugal's history." },
    { title: "Sunset at Foz do Douro", place: "Foz do Douro", durationMin: 90, costEur: 0, category: "sightseeing", notes: "Tram or bus to the river mouth; lighthouse and beach." },
    { title: "Serralves Museum and gardens", place: "Serralves, Rua D. João de Castro 210", durationMin: 150, costEur: 12, category: "sightseeing", notes: "Art deco villa, modern art and big gardens." },
    { title: "Douro river cruise", place: "Six Bridges Cruise, Ribeira pier", durationMin: 60, costEur: 15, category: "activity", notes: "The classic 50-minute cruise under all six bridges." },
    { title: "Architecture walk — Casa da Música", place: "Casa da Música, Boavista", durationMin: 90, costEur: 10, category: "sightseeing", notes: "Rem Koolhaas's concert hall; guided tours run daily." },
    { title: "Pastel de nata and coffee in Cedofeita", place: "Cedofeita", durationMin: 45, costEur: 4, category: "coffee", notes: "Porto's creative quarter — galleries and cafés." },
  ],
  suggested: [
    { name: "Taylor's Port Lodge", category: "activity", address: "Rua do Choupelo 250, Vila Nova de Gaia", cost: "€18", why: "The Port wine cellar must-do — tour and tasting across the Douro." },
    { name: "Dom Luís I Bridge", category: "sightseeing", address: "Ribeira — Vila Nova de Gaia", cost: "Free", why: "Walk the top deck for Porto's defining view." },
    { name: "Livraria Lello", category: "sightseeing", address: "Rua das Carmelitas 144", cost: "€8", why: "One of the world's most beautiful bookshops." },
    { name: "Ribeira", category: "sightseeing", address: "Ribeira waterfront", cost: "Free", why: "Colourful riverside houses and rabelo boats." },
  ],
};

const GENERIC: CityKB = {
  stops: [
    { title: "Coffee in the old town", place: "Old town café", durationMin: 45, costEur: 4, category: "coffee", notes: "Start slow — find the locals' café, not the tourist one." },
    { title: "Old town walking tour", place: "Old town", durationMin: 120, costEur: 0, category: "sightseeing", notes: "Get your bearings on foot first." },
    { title: "Main square and cathedral", place: "Main square", durationMin: 90, costEur: 0, category: "sightseeing", notes: "The city's meeting point for centuries." },
    { title: "Local food market lunch", place: "Central food market", durationMin: 75, costEur: 12, category: "food", notes: "Eat where the market traders eat." },
    { title: "City museum", place: "City museum", durationMin: 120, costEur: 8, category: "sightseeing", notes: "One museum, done properly, beats three rushed ones." },
    { title: "Viewpoint at sunset", place: "City viewpoint", durationMin: 60, costEur: 0, category: "sightseeing", notes: "Golden hour over the rooftops." },
    { title: "Neighbourhood food walk", place: "Food quarter", durationMin: 120, costEur: 15, category: "food", notes: "Small plates, several stops." },
    { title: "Park and riverside stroll", place: "Riverside park", durationMin: 90, costEur: 0, category: "sightseeing", notes: "A slow afternoon — the city at local pace." },
    { title: "Evening drinks in the old town", place: "Old town bars", durationMin: 120, costEur: 12, category: "nightlife", notes: "Bar-hop the old town after dark — never before the evening." },
  ],
  suggested: [
    { name: "Old town", category: "sightseeing", address: "City centre", cost: "Free", why: "Start here — the walkable heart of the city." },
    { name: "Central food market", category: "food", address: "City centre", cost: "€12", why: "The fastest way to taste a place." },
    { name: "City museum", category: "sightseeing", address: "City centre", cost: "€8", why: "One museum, done properly." },
  ],
};

const CITY_KB: Record<string, CityKB> = {
  rome: ROME,
  lisbon: LISBON,
  lisboa: LISBON,
  kyoto: KYOTO,
  lahore: LAHORE,
  porto: PORTO,
  oporto: PORTO,
};

function kbFor(city: string): CityKB {
  return CITY_KB[city.trim().toLowerCase()] ?? GENERIC;
}

function parseDate(s: string): Date | null {
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setUTCDate(c.getUTCDate() + n);
  return c;
}

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function dayCount(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
}

function entriesPerDay(pace: Pace, lean: boolean): number {
  const base = pace === "Relaxed" ? 3 : pace === "Packed" ? 5 : 4;
  return lean ? Math.max(2, base - 1) : base;
}

function startHour(pace: Pace, mornings?: string | null): number {
  if (mornings && /early/i.test(mornings)) return pace === "Relaxed" ? 9 : 8;
  return pace === "Relaxed" ? 10 : pace === "Packed" ? 8 : 9;
}

function isAvoided(stop: Stop, avoid: string[]): boolean {
  const hay = `${stop.title} ${stop.place} ${stop.category}`.toLowerCase();
  return avoid.some((a) => {
    const needle = a.trim().toLowerCase();
    if (!needle) return false;
    if (needle === "nightlife") return stop.category === "nightlife";
    return hay.includes(needle);
  });
}

function formatTime(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

// ---------------------------------------------------------------------------
// Must-do handling + plan sanitiser.
//
// The Munich bug (9 Dec 2026): Noor's must-do was the free-text sentence
// "i lke to party want to go to clubs". The LLM safety net pasted it
// verbatim as an 11:15 activity (title AND place, 120 min, "Must-do —
// added from your preferences"), and Gemini ALSO added "Late Night
// Clubbing" at 15:45 the same day — clubbing at 3:45pm, twice in one day.
// Rules from now on:
//  - A must-do is either a PLACE NAME (short, no sentence) or a THEME
//    (a sentence / preference). A theme is never an activity title or
//    place — it is honoured by scheduling a real venue for that theme.
//  - Nightlife (clubs/bars) is only ever scheduled at night (21:00+),
//    at most once per day. Sunset entries are only ever in the evening
//    (17:30+). Both are fixed here, not trusted to the model or the
//    offline rotation, which used to land "Viewpoint at sunset" at 12:15.
// ---------------------------------------------------------------------------

/** True when a must-do is a sentence/preference, not a place name. */
export function isThemeMustDo(mustDo: string): boolean {
  const s = mustDo.trim().toLowerCase();
  if (!s) return false;
  if (/^(i|we|my|i'd|i want|i like|i love|we want|we like)\b/.test(s)) return true;
  if (/\b(want to|would like to|like to|love to|keen to|hope to)\b/.test(s)) return true;
  if (s.split(/\s+/).length > 6) return true;
  return false;
}

function isNightlifeTheme(mustDo: string): boolean {
  return /club|party|nightlife|bar|dance|dancing|drink/i.test(mustDo);
}

function isNightlifeEntry(e: AiPlanDayEntry): boolean {
  // Category is the reliable signal. For titles, "club"/"nightlife" count
  // anywhere, but "bar"/"dancing" only in the TITLE — a café called
  // "Dancing Cup" is not nightlife (Uganda Day 2: "Late Breakfast and
  // Coffee" at Dancing Cup was wrongly classed as a club, which put it
  // in two re-time buckets at once).
  return (
    e.category === "nightlife" ||
    /club|nightlife/i.test(e.title) ||
    /club|nightlife/i.test(e.place || "") ||
    /bar|dancing/i.test(e.title)
  );
}

function isSunsetEntry(e: AiPlanDayEntry): boolean {
  return /sunset/i.test(e.title);
}

/** A morning meal — breakfast, or a morning coffee. These belong in the
 *  morning, never at night (Uganda Day 2: "Late Breakfast and Coffee"
 *  at 21:00). */
function isMorningMealEntry(e: AiPlanDayEntry): boolean {
  return /breakfast|morning/i.test(e.title);
}

/** Places from the generic offline pool — a day whose every entry is
 *  one of these is a generic day, not a real plan for the destination. */
const GENERIC_PLACES = new Set([
  "old town café",
  "old town",
  "main square",
  "central food market",
  "city museum",
  "city viewpoint",
  "food quarter",
  "riverside park",
  "old town bars",
]);

/** True when every entry on a day is a generic-pool entry. */
export function isGenericDay(day: AiPlanDay): boolean {
  return (
    day.entries.length > 0 &&
    day.entries.every((e) => GENERIC_PLACES.has((e.place || "").trim().toLowerCase()))
  );
}

/** Real nightlife venues for cities ROAM knows, for honouring a nightlife
 *  theme offline. Unknown cities fall back to the generic old-town bars
 *  stop — never an invented specific venue, never the raw sentence. */
const NIGHTLIFE_VENUES: Record<string, Stop> = {
  munich: { title: "Club night at Rote Sonne", place: "Rote Sonne, Maximiliansplatz 5, Munich", durationMin: 180, costEur: 15, category: "nightlife", notes: "Munich clubbing — doors late, go after 21:00." },
  berlin: { title: "Club night at Berghain", place: "Berghain, Am Wriezener Bahnhof, Berlin", durationMin: 180, costEur: 20, category: "nightlife", notes: "Berlin's famous club — queue late, dress down." },
};

/** Fix one day's entries in place: drop raw must-do sentences, dedupe,
 *  move nightlife to 21:00+ (max one per day) and sunset to 17:30+,
 *  then re-time the day sequentially without overlaps. */
function sanitiseDay(day: AiPlanDay, prefs: TripPreferences, startHour0: number): AiPlanDay {
  // Only THEME must-dos (sentences) count as "raw" here. A place-name
  // must-do (e.g. "Badshahi Mosque") legitimately equals an entry's place
  // — dropping those would delete the very stop the user asked for.
  const themeMustDos = (prefs.mustDos || []).map((m) => m.trim().toLowerCase()).filter((m) => isThemeMustDo(m));
  const isRawMustDo = (e: AiPlanDayEntry) => {
    const t = e.title.trim().toLowerCase();
    const p = (e.place || "").trim().toLowerCase();
    if (themeMustDos.includes(t) || themeMustDos.includes(p)) return true;
    if (/^(i|we)\b/.test(t) || /\b(want to|would like to|like to)\b/.test(t)) return true;
    return false;
  };
  // 1. Drop raw must-do sentences and exact duplicates (same place, same day).
  const seen = new Set<string>();
  let changed = false;
  let entries = day.entries.filter((e) => {
    if (isRawMustDo(e)) { changed = true; return false; }
    const key = `${e.title.trim().toLowerCase()}|${(e.place || "").trim().toLowerCase()}`;
    if (seen.has(key)) { changed = true; return false; }
    seen.add(key);
    return true;
  });
  // 2. Nightlife: at most one per day. Keep the first night-time one if
  // there is one; otherwise keep the first and move it to 21:00. Drop
  // the rest (the Munich duplicate: raw 11:15 + "Late Night Clubbing"
  // 15:45 the same day).
  const night = entries.filter(isNightlifeEntry);
  if (night.length > 1) {
    changed = true;
    const nightTime = night.find((e) => timeToMinutes(e.time) >= 20 * 60);
    const keep = nightTime ?? night[0];
    entries = entries.filter((e) => !isNightlifeEntry(e) || e === keep);
  }
  // Timing violations that force a re-time even with nothing dropped.
  // Nightlife before 20:00, sunset before 17:30, and — the Uganda bug —
  // a morning meal (breakfast / morning coffee) scheduled at night
  // (20:00+). A breakfast at 21:00 is wrong whatever the model said.
  if (
    entries.some((e) => isNightlifeEntry(e) && timeToMinutes(e.time) < 20 * 60) ||
    entries.some((e) => isSunsetEntry(e) && timeToMinutes(e.time) < 17 * 60 + 30) ||
    entries.some((e) => isMorningMealEntry(e) && timeToMinutes(e.time) >= 20 * 60)
  ) {
    changed = true;
  }
  // Nothing wrong with this day — keep the model's own times untouched.
  if (!changed) return day;
  // 3. Re-time: mis-timed morning meals go first at the day's start,
  // then normal entries run sequentially; sunset entries go last at
  // 17:30+, nightlife last at 21:00+. Buckets are assigned by
  // precedence (morning meal > nightlife > sunset > normal) so an
  // entry can never land in two buckets and be duplicated.
  const morningMeals: AiPlanDayEntry[] = [];
  const sunsets: AiPlanDayEntry[] = [];
  const nights: AiPlanDayEntry[] = [];
  const normal: AiPlanDayEntry[] = [];
  for (const e of entries) {
    if (isMorningMealEntry(e) && timeToMinutes(e.time) >= 20 * 60) morningMeals.push(e);
    else if (isNightlifeEntry(e)) nights.push(e);
    else if (isSunsetEntry(e)) sunsets.push(e);
    else normal.push(e);
  }
  let cursor = startHour0 * 60;
  const timed: AiPlanDayEntry[] = [];
  for (const e of morningMeals) {
    timed.push({ ...e, time: formatTime(cursor) });
    cursor += e.durationMin + 15;
  }
  for (const e of normal) {
    timed.push({ ...e, time: formatTime(cursor) });
    cursor += e.durationMin + 15;
  }
  for (const e of sunsets) {
    const t = Math.max(cursor, 17 * 60 + 30);
    timed.push({ ...e, time: formatTime(t) });
    cursor = t + e.durationMin + 15;
  }
  for (const e of nights) {
    const t = Math.max(cursor, 21 * 60);
    timed.push({ ...e, time: formatTime(t) });
    cursor = t + e.durationMin + 15;
  }
  // Entries were re-timed in order; keep the day sorted by time.
  // Spread the day (not just date/entries) so the per-day `source`
  // label survives sanitising.
  timed.sort((a, b) => a.time.localeCompare(b.time));
  return { ...day, entries: timed };
}

/** Sanitise every day of a finished plan. Exported for testing. */
export function sanitisePlanDays(days: AiPlanDay[], prefs: TripPreferences): AiPlanDay[] {
  const hour0 = startHour(prefs.pace, prefs.mornings);
  return days.map((d) => sanitiseDay(d, prefs, hour0));
}

/** Build one day's entries from a rotating slice of the city pool. */
function buildDay(
  date: string,
  dayIndex: number,
  kb: CityKB,
  prefs: TripPreferences,
  lean: boolean,
  mustDoQueue: string[],
  destination = "",
): AiPlanDay {
  const pace = prefs.pace;
  const count = entriesPerDay(pace, lean);
  const hour0 = startHour(pace, prefs.mornings);
  let cursor = hour0 * 60;

  // Rome Day 1 is fixed — the plan Noor already knows and loves.
  let stops: Stop[];
  if (kb === ROME && dayIndex === 0) {
    stops = [
      kb.stops[0],
      kb.stops[1],
      kb.stops[2],
      ...(pace === "Relaxed" ? [] : [kb.stops[3]]),
    ].slice(0, count === 3 ? 3 : count);
    // Fixed times for the first three, then continue from 15:00.
    const fixedTimes = [9 * 60, 10 * 60, 12 * 60 + 30];
    const entries: AiPlanDayEntry[] = stops.map((s, i) => ({
      time: formatTime(fixedTimes[i] ?? cursor),
      title: s.title,
      place: s.place,
      durationMin: s.durationMin,
      costEur: s.costEur,
      category: s.category,
      notes: s.notes,
      walkToNext: i < stops.length - 1 ? { minutes: 10, metres: 800 } : null,
    }));
    return { date, entries, source: "offline" as const };
  }

  const pool = kb.stops.filter((s) => !isAvoided(s, prefs.avoid));
  const usable = [...(pool.length > 0 ? pool : GENERIC.stops)];
  // Budget-aware ordering (offline path): the per-day figure here is
  // derived from the TOTAL trip budget (total ÷ days), so a small total
  // picks the cheap/free stops and a large total picks the pricier ones
  // — a €400 trip must not get the same €35-a-head plan as a €2000 one.
  // Middle budgets keep the KB's curated order.
  const perDay = prefs.budgetPerDay ?? null;
  if (perDay != null && perDay <= 50) usable.sort((a, b) => a.costEur - b.costEur);
  else if (perDay != null && perDay >= 120) usable.sort((a, b) => b.costEur - a.costEur);
  // Non-overlapping slices of the pool, one per day (offset = day * count),
  // so consecutive days don't repeat the same stops — the old offset of 2
  // shared 2 stops between every pair of days, and an 11-day trip repeated
  // the same stops almost daily. The pool only repeats once it is exhausted
  // (e.g. 10 stops / 4-per-day over 11 days), never within a day.
  const offset = (dayIndex * count) % usable.length;
  const picked: Stop[] = [];
  for (let i = 0; picked.length < count && i < usable.length * 2; i++) {
    const s = usable[(offset + i) % usable.length];
    if (!picked.includes(s)) picked.push(s);
  }

  // Must-dos go first on their day (one per day, starting Day 1). If the
  // must-do is already a known stop in this city's pool (e.g. "Ride Tram 28
  // through Alfama"), move that stop up instead of adding a second,
  // duplicate entry for the same place at €0 — that was producing
  // "Tram 28" twice on Day 1 of the Lisbon seed.
  const mustDo = mustDoQueue[dayIndex];
  if (mustDo) {
    const needle = mustDo.trim().toLowerCase();
    const known = usable.find((s) => {
      const hay = `${s.title} ${s.place}`.toLowerCase();
      return hay.includes(needle) || needle.includes(s.title.toLowerCase());
    });
    if (known) {
      const at = picked.indexOf(known);
      if (at >= 0) picked.splice(at, 1);
      picked.splice(1, 0, known);
    } else if (isThemeMustDo(mustDo)) {
      // A sentence / preference, not a place — NEVER paste it verbatim as
      // an activity (the Munich 11:15 bug). Honour it as a theme: a
      // nightlife theme gets one real venue for this city (or the generic
      // old-town bars stop), scheduled at night by the sanitiser (21:00+);
      // any other theme is honoured through the interests / food logic,
      // not by inventing an entry.
      if (isNightlifeTheme(mustDo) && !picked.some((p) => p.category === "nightlife")) {
        const nightStop =
          NIGHTLIFE_VENUES[destination.trim().toLowerCase()] ??
          usable.find((s) => s.category === "nightlife") ??
          GENERIC.stops.find((s) => s.category === "nightlife")!;
        // Replace the last daytime pick, don't push-then-pop (pop would
        // remove the night stop just added and the theme would vanish).
        if (picked.length >= count) picked[count - 1] = nightStop;
        else picked.push(nightStop);
      }
    } else {
      // A short place name the KB does not know: add it as a named stop
      // with the text as the place — it is a place, not a sentence.
      const md: Stop = {
        title: mustDo,
        place: mustDo,
        durationMin: 120,
        costEur: 0,
        category: "activity",
        notes: "Must-do — added from your preferences.",
      };
      picked.splice(1, 0, md);
      if (picked.length > count) picked.pop();
    }
  }

  // Food interest: make sure there is a food stop each day — but never by
  // duplicating a food stop that is already in the day's picks.
  const wantsFood =
    prefs.interests.some((i) => /food|eat|cuisine|restaurant/i.test(i)) || /food/i.test(prefs.food ?? "");
  if (wantsFood && !picked.some((p) => p.category === "food")) {
    // Rotate the food stop by day, instead of always inserting the first
    // food stop in the pool — that was putting Bolhão Market on almost
    // every Porto day (and Pastéis de Belém on most Lisbon days).
    const foodStops = usable.filter((s) => s.category === "food" && !picked.includes(s));
    const foodStop = foodStops.length ? foodStops[dayIndex % foodStops.length] : undefined;
    // Replace the last daytime pick — never a nightlife venue added for a
    // must-do theme (the old picked[2] = foodStop overwrote the Rote Sonne
    // club just added for Noor's party theme, so Day 1 lost it entirely).
    if (foodStop && picked.length > 1) {
      const replaceIdx = picked.length - 1 - [...picked].reverse().findIndex((p) => p.category !== "nightlife");
      if (replaceIdx >= 0) picked[replaceIdx] = foodStop;
    }
  }

  // Tight total budget: the day's activities must fit in the on-ground
  // share of the per-day allowance (about half the total goes to flights
  // + hotel). If the picks cost more than that, swap the priciest pick
  // for the cheapest unused stop from the same city — a €400 trip gets
  // free sights and cheap eats, not the €35 dinner show. Must-dos and
  // nightlife theme venues are never swapped out.
  const perDayBudget = prefs.budgetPerDay ?? null;
  if (perDayBudget != null) {
    const allowance = Math.max(10, perDayBudget * 0.5);
    for (let round = 0; round < 3; round++) {
      const dayCost = picked.reduce((sum, s) => sum + s.costEur, 0);
      if (dayCost <= allowance) break;
      const priciestIdx = picked
        .map((s, i) => ({ s, i }))
        .filter(({ s }) => s.costEur > 0 && s.category !== "nightlife" && !(s.notes || "").includes("Must-do"))
        .sort((a, b) => b.s.costEur - a.s.costEur)[0]?.i;
      if (priciestIdx == null) break;
      const cheap = usable
        .filter((s) => !picked.includes(s) && s.costEur < picked[priciestIdx].costEur)
        .sort((a, b) => a.costEur - b.costEur)[0];
      if (!cheap) break;
      picked[priciestIdx] = cheap;
    }
  }

  const entries: AiPlanDayEntry[] = picked.map((s, i) => {
    const entry: AiPlanDayEntry = {
      time: formatTime(cursor),
      title: s.title,
      place: s.place,
      durationMin: s.durationMin,
      costEur: s.costEur,
      category: s.category,
      notes: s.notes,
      walkToNext: i < picked.length - 1 ? { minutes: 10 + ((i * 5) % 10), metres: 700 + i * 150 } : null,
    };
    cursor += s.durationMin + 15; // 15 min buffer / walk between stops
    return entry;
  });
  return { date, entries, source: "offline" as const };
}

/** Generate one chunk (<=4 days) with the offline generator. Throws if blank. */
async function generateOfflineChunk(
  dayIndexes: number[],
  start: Date,
  kb: CityKB,
  prefs: TripPreferences,
  lean: boolean,
  mustDoQueue: string[],
  destination = "",
): Promise<AiPlanDay[]> {
  // Async boundary so chunks genuinely run in parallel via Promise.all.
  await Promise.resolve();
  const days = dayIndexes.map((idx) => buildDay(iso(addDays(start, idx)), idx, kb, prefs, lean, mustDoQueue, destination));
  const blank = days.some((d) => d.entries.length === 0);
  if (blank) throw new Error("blank chunk");
  return days;
}

// ---------------------------------------------------------------------------
// OpenAI path
// ---------------------------------------------------------------------------

const ENTRY_CATEGORIES = [
  "coffee",
  "sightseeing",
  "food",
  "activity",
  "transport",
  "stay",
  "free-time",
  "nightlife",
  "shopping",
  "other",
] as const;

const llmEntrySchema = z.object({
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "time must be HH:MM"),
  title: z.string().min(1).max(120),
  place: z.string().min(1).max(200),
  durationMin: z.number().int().min(15).max(360),
  costEur: z.number().min(0).max(500),
  category: z.enum(ENTRY_CATEGORIES),
  notes: z.string().max(300).optional(),
});

const llmChunkSchema = z.object({
  days: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        entries: z.array(llmEntrySchema).min(1).max(6),
      }),
    )
    .min(1),
});

function entriesPerDayCount(pace: Pace, lean: boolean): number {
  return entriesPerDay(pace, lean);
}

function buildChunkPrompt(
  destination: string,
  chunkDates: string[],
  prefs: TripPreferences,
  lean: boolean,
): { system: string; user: string } {
  const count = entriesPerDayCount(prefs.pace, lean);
  const hour0 = startHour(prefs.pace, prefs.mornings);
  const system = [
    "You are ROAM AI, a careful travel planner. You build day-by-day, hour-by-hour trip itineraries.",
    "RULES — follow all of them:",
    `1. Every place you suggest MUST be a real place in ${destination} itself — the destination city/area only. NEVER suggest places from any other city or country. If you are unsure a place is in ${destination}, do not include it.`,
    "2. Reply with JSON ONLY — no markdown, no code fences, no extra text. The JSON object has one key, \"days\": an array with one object per requested date, in date order. Each day: {\"date\": \"YYYY-MM-DD\", \"entries\": [...]}.",
    "3. Each entry: {\"time\": \"HH:MM\" (24h), \"title\": short human title, \"place\": real place name + area/address, \"durationMin\": realistic minutes (15-360), \"costEur\": realistic cost in EUR (0 if free), \"category\": one of coffee|sightseeing|food|activity|transport|stay|free-time|nightlife|shopping|other, \"notes\": one short practical tip}.",
    `4. ${count} entries per day, starting around ${String(hour0).padStart(2, "0")}:00, times strictly increasing within a day, no overlapping entries, and leave realistic gaps between stops.`,
    "5. Honour the traveller's preferences exactly: pace, interests, travel style, mornings, food preferences, must-dos (include every must-do, one per day starting Day 1), and things to avoid (never include an avoided category or place).",
    "6. BUDGET — the total budget is for the WHOLE trip, including flights and hotel. It is NOT a per-day amount: do NOT spend the total every day. First reserve a realistic share of the total for flights + hotel for this destination, then keep the day activities' costs within what is left, about the per-day allowance shown. On a small total, pick free sights, markets and cheap eats; on a large total you may pick pricier restaurants and tickets. Keep costs realistic for the destination. Do not invent opening hours, prices that are wildly off, or places that do not exist. Do NOT add flights or hotel as itinerary entries — they live in the budget split, not the day plan.",
    "7. Must-dos that are PLACE NAMES go in as that place. Must-dos that are a SENTENCE or a preference (e.g. 'I like to party, want to go to clubs') must NEVER be copied as an entry title or place — treat them as a theme instead: schedule ONE real venue for that theme in the destination city (a real club/bar for a party theme), category nightlife, at 21:00 or later. Never schedule clubs or bars before 20:00, and never schedule the same theme twice in one day.",
    "8. Sunset or viewpoint entries belong in the evening (17:30 or later) — never at midday.",
  ].join("\n");
  const user = JSON.stringify({
    destination,
    dates: chunkDates,
    tripDays: chunkDates.length,
    budget: {
      // TOTAL for the whole trip, including flights + hotel — never a
      // per-day amount. perDayEur is only the derived daily allowance
      // after reserving flights + hotel from the total.
      totalBudgetEur: prefs.totalBudget ?? null,
      perDayEur: prefs.budgetPerDay ?? null,
    },
    preferences: {
      pace: prefs.pace,
      interests: prefs.interests,
      budgetPerDayEur: prefs.budgetPerDay ?? null,
      style: prefs.style ?? null,
      mornings: prefs.mornings ?? null,
      food: prefs.food ?? null,
      mustDos: prefs.mustDos,
      avoid: prefs.avoid,
    },
  });
  return { system, user };
}

function stripCodeFences(text: string): string {
  const t = text.trim();
  const fenced = t.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
  return fenced ? fenced[1].trim() : t;
}

/** Parse + strictly validate one LLM chunk's JSON. Shared by the Gemini
 *  and OpenAI paths — same prompt, same schema, same must-do safety net.
 *  Throws on any problem (the caller retries leaner or falls back). */
function validateLlmChunk(
  raw: string,
  provider: string,
  dayIndexes: number[],
  start: Date,
  destination: string,
  prefs: TripPreferences,
  lean: boolean,
  mustDoQueue: string[],
): AiPlanDay[] {
  const chunkDates = dayIndexes.map((idx) => iso(addDays(start, idx)));
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFences(raw));
  } catch {
    throw new Error(`${provider} returned invalid JSON`);
  }
  const result = llmChunkSchema.safeParse(parsed);
  if (!result.success) {
    throw new Error(`${provider} returned an invalid plan structure: ${result.error.issues[0]?.message ?? "unknown"}`);
  }
  // The chunk must cover exactly the requested dates, once each.
  const gotDates = result.data.days.map((d) => d.date).sort();
  if (gotDates.length !== chunkDates.length || gotDates.some((d, i) => d !== [...chunkDates].sort()[i])) {
    throw new Error("OpenAI returned the wrong dates for this chunk");
  }
  const days: AiPlanDay[] = result.data.days
    .map((d) => {
      const entries = [...d.entries]
        .sort((a, b) => a.time.localeCompare(b.time))
        .map((e, i, arr) => {
          // Must-dos: the model was asked to include them; if it missed one
          // for this day, splice it in from the queue like the offline path.
          const entry: AiPlanDayEntry = {
            time: e.time,
            title: e.title,
            place: e.place,
            durationMin: e.durationMin,
            costEur: e.costEur,
            category: e.category,
            notes: e.notes,
            walkToNext: i < arr.length - 1 ? { minutes: 10, metres: 800 } : null,
          };
          return entry;
        });
      // Honest labelling: this day came from whichever LLM produced
      // this chunk — the top-level source is derived from these.
      return { date: d.date, entries, source: (provider === "Gemini" ? "gemini" : "openai") as AiPlanDaySource };
    })
    .sort((a, b) => a.date.localeCompare(b.date));

  // Must-do safety net: if a queued must-do for a day in this chunk is
  // missing from the LLM's entries, add it (one per day, starting Day 1)
  // — but ONLY when it is a place name. A sentence / preference must-do
  // (e.g. "i lke to party want to go to clubs") must never be pasted
  // verbatim as a title/place (the Munich 11:15 bug): the prompt already
  // asked the model to honour it as a theme with a real night venue, and
  // the plan sanitiser fixes any daytime clubbing afterwards.
  for (const day of days) {
    const dayIndex = dayIndexes[chunkDates.indexOf(day.date)];
    const mustDo = mustDoQueue[dayIndex];
    if (!mustDo || isThemeMustDo(mustDo)) continue;
    const needle = mustDo.trim().toLowerCase();
    const present = day.entries.some(
      (e) => e.title.toLowerCase().includes(needle) || e.place.toLowerCase().includes(needle),
    );
    if (!present && day.entries.length > 1) {
      day.entries.splice(1, 0, {
        time: day.entries[0].time,
        title: mustDo,
        place: mustDo,
        durationMin: 120,
        costEur: 0,
        category: "activity",
        notes: "Must-do — added from your preferences.",
        walkToNext: { minutes: 10, metres: 800 },
      });
      // Re-time the day so entries still run in order without overlaps.
      let cursor = startHour(prefs.pace, prefs.mornings) * 60;
      for (const e of day.entries) {
        e.time = formatTime(cursor);
        cursor += e.durationMin + 15;
      }
    }
  }
  if (days.some((d) => d.entries.length === 0)) throw new Error(`blank chunk from ${provider}`);
  return days;
}

/** Generate one chunk (<=4 days) with Gemini. Validates strictly; throws on any problem. */
async function generateGeminiChunk(
  dayIndexes: number[],
  start: Date,
  destination: string,
  prefs: TripPreferences,
  lean: boolean,
  mustDoQueue: string[],
): Promise<AiPlanDay[]> {
  const chunkDates = dayIndexes.map((idx) => iso(addDays(start, idx)));
  const { system, user } = buildChunkPrompt(destination, chunkDates, prefs, lean);
  const raw = await callGeminiJson([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  return validateLlmChunk(raw, "Gemini", dayIndexes, start, destination, prefs, lean, mustDoQueue);
}

/** Generate one chunk (<=4 days) with OpenAI. Validates strictly; throws on any problem. */
async function generateOpenAiChunk(
  dayIndexes: number[],
  start: Date,
  destination: string,
  prefs: TripPreferences,
  lean: boolean,
  mustDoQueue: string[],
): Promise<AiPlanDay[]> {
  const chunkDates = dayIndexes.map((idx) => iso(addDays(start, idx)));
  const { system, user } = buildChunkPrompt(destination, chunkDates, prefs, lean);
  const raw = await callOpenAiJson([
    { role: "system", content: system },
    { role: "user", content: user },
  ]);
  return validateLlmChunk(raw, "OpenAI", dayIndexes, start, destination, prefs, lean, mustDoQueue);
}

/** Derive suggested places from generated days (first distinct places). */
function suggestedFromDays(days: AiPlanDay[]): AiSuggestedPlace[] {
  const seen = new Set<string>();
  const out: AiSuggestedPlace[] = [];
  for (const day of days) {
    for (const e of day.entries) {
      const key = e.place.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: e.title,
        category: e.category,
        address: e.place,
        cost: e.costEur === 0 ? "Free" : `€${e.costEur}`,
        why: e.notes ?? `A stop on your day-by-day plan.`,
      });
      if (out.length >= 4) return out;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Orchestrator — same signature / return shape as before.
// ---------------------------------------------------------------------------

interface NormalizedRequest {
  destination: string;
  start: Date;
  end: Date;
  nDays: number;
  prefs: TripPreferences;
  kb: CityKB;
}

function validateRequest(req: AiPlanRequest): NormalizedRequest {
  const destination = (req.destination || "").trim();
  if (!destination) throw new AiPlanError(400, "AI_PLAN_INVALID", "Destination is required.");
  const start = parseDate(req.startDate);
  const end = parseDate(req.endDate);
  if (!start || !end) throw new AiPlanError(400, "AI_PLAN_INVALID", "startDate and endDate must be YYYY-MM-DD dates.");
  if (end < start) throw new AiPlanError(400, "AI_PLAN_INVALID", "endDate must be on or after startDate.");
  const nDays = dayCount(start, end);
  if (nDays > MAX_DAYS) {
    throw new AiPlanError(
      400,
      "AI_PLAN_TOO_LONG",
      `Trips are capped at ${MAX_DAYS} days — this trip is ${nDays} days. Shorten it or split it into two trips.`,
    );
  }
  const prefs = req.preferences;
  if (!prefs || !Array.isArray(prefs.interests) || prefs.interests.length < 2) {
    throw new AiPlanError(
      400,
      "AI_PLAN_NEEDS_PREFERENCES",
      "Tell us at least 2 interests before generating a plan (e.g. Food and Architecture).",
    );
  }
  const pace: Pace = prefs.pace === "Packed" || prefs.pace === "Relaxed" ? prefs.pace : "Balanced";
  // Total budget is the input; per-day is derived from it (total ÷ days).
  // Old clients that only send budgetPerDay still work: total = per-day x days.
  const { totalBudgetEur, budgetPerDayEur } = resolveBudgets(prefs.totalBudget, prefs.budgetPerDay, nDays);
  const normPrefs: TripPreferences = {
    pace,
    interests: prefs.interests,
    totalBudget: totalBudgetEur,
    budgetPerDay: budgetPerDayEur,
    style: prefs.style ?? null,
    mornings: prefs.mornings ?? null,
    food: prefs.food ?? null,
    mustDos: prefs.mustDos ?? [],
    avoid: prefs.avoid ?? [],
  };
  return { destination, start, end, nDays, prefs: normPrefs, kb: kbFor(destination) };
}

export async function generateAiPlan(req: AiPlanRequest): Promise<AiPlanResponse> {
  const { destination, start, nDays, prefs, kb } = validateRequest(req);
  const mustDoQueue = prefs.mustDos;

  // Chunk days into groups of max 4 and generate them in PARALLEL.
  const indexes = Array.from({ length: nDays }, (_, i) => i);
  const chunks: number[][] = [];
  for (let i = 0; i < indexes.length; i += MAX_CHUNK_DAYS) chunks.push(indexes.slice(i, i + MAX_CHUNK_DAYS));

  // Provider order: Gemini (free tier, primary) → OpenAI (optional,
  // paid) → offline KB (always). Per chunk, so one bad chunk never
  // loses the trip, and a Gemini 429 (free-tier daily limit) just falls
  // back to the next provider / offline for those days.
  const useGemini = isGeminiEnabled();
  const useOpenAi = isOpenAiEnabled();
  if (useGemini) {
    console.log(`[ai] provider=gemini model=${getGeminiModel()} destination=${destination} days=${nDays}`);
  } else if (useOpenAi) {
    console.log(`[ai] provider=openai model=${getOpenAiModel()} destination=${destination} days=${nDays}`);
  } else {
    console.log(`[ai] provider=offline (no GEMINI_API_KEY or OPENAI_API_KEY) destination=${destination} days=${nDays}`);
  }

  // Try the configured LLMs in order for one chunk. Returns null when
  // every provider failed for that chunk (the caller then falls back to
  // the offline generator for it).
  //
  // Uganda Day 5 (9 Dec 2026): a 5-day trip is chunked [0-3] + [4]. The
  // first chunk got a real Gemini plan; the last, single-day chunk fell
  // back to the generic offline pool — so Day 5 was "Central food
  // market / City museum / City viewpoint" while Days 1-4 were real
  // Kampala places. The old code gave HTTP/timeout errors NO retry at
  // all, so a transient failure on one parallel chunk (free-tier rate
  // limit, a slow response, a 1-day-chunk hiccup) silently degraded
  // exactly that day, with nothing distinguishing it in the logs.
  // Two fixes: (1) an HTTP/timeout failure is retried once after a
  // short backoff before moving on — a 429/timeout often clears in
  // seconds, and one extra call is far cheaper than a generic day;
  // (2) the generic-day guard below re-attempts any day that came
  // back fully generic while the rest of the trip used the LLM.
  const llmProviders = [
    ...(useGemini
      ? ([
          [
            "Gemini",
            (chunk: number[], lean: boolean) =>
              generateGeminiChunk(chunk, start, destination, prefs, lean, mustDoQueue),
          ] as const,
        ] as const)
      : []),
    ...(useOpenAi
      ? ([
          [
            "OpenAI",
            (chunk: number[], lean: boolean) =>
              generateOpenAiChunk(chunk, start, destination, prefs, lean, mustDoQueue),
          ] as const,
        ] as const)
      : []),
  ] as const;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function attemptLlmChunk(chunk: number[]): Promise<AiPlanDay[] | null> {
    for (const [name, generate] of llmProviders) {
      try {
        const llmDays = await generate(chunk, false);
        llmUsed = true;
        return llmDays;
      } catch (err) {
        const msg = (err as Error).message;
        const badOutput = /invalid JSON|invalid plan structure|wrong dates|blank chunk/i.test(msg);
        if (badOutput) {
          // Retry once, leaner, for bad output.
          try {
            const retryDays = await generate(chunk, true);
            llmUsed = true;
            return retryDays;
          } catch (retryErr) {
            console.warn(
              `[ai] ${name} chunk failed for ${destination} (${(retryErr as Error).message}); trying the next provider / offline fallback. First error: ${msg}`,
            );
          }
        } else {
          // HTTP / timeout error: retry once after a short backoff —
          // a free-tier 429 or a slow response often clears in seconds.
          // Only then move on to the next provider.
          console.warn(
            `[ai] ${name} chunk failed for ${destination} (${msg}); retrying once after a backoff.`,
          );
          await sleep(2500);
          try {
            const retryDays = await generate(chunk, false);
            llmUsed = true;
            return retryDays;
          } catch (retryErr) {
            console.warn(
              `[ai] ${name} chunk retry failed for ${destination} (${(retryErr as Error).message}); trying the next provider / offline fallback.`,
            );
          }
        }
      }
    }
    return null;
  }

  let days: AiPlanDay[];
  let llmUsed = false;
  try {
    const results = await Promise.all(
      chunks.map(async (chunk) => {
        const llmDays = await attemptLlmChunk(chunk);
        if (llmDays) return llmDays;
        // Fall back to the offline generator for this chunk — never fail
        // the whole trip for one bad chunk, and never show another city's
        // plan: the offline chunk is city-matched.
        try {
          return await generateOfflineChunk(chunk, start, kb, prefs, false, mustDoQueue, destination);
        } catch {
          // Retry once, leaner (fewer entries per day).
          return await generateOfflineChunk(chunk, start, kb, prefs, true, mustDoQueue, destination);
        }
      }),
    );
    days = results.flat().sort((a, b) => a.date.localeCompare(b.date));
  } catch (err) {
    throw new AiPlanError(
      502,
      "AI_PLAN_FAILED",
      `Could not generate a plan for ${destination} — please try again. (${err instanceof Error ? err.message : "unknown error"})`,
      true,
    );
  }
  if (days.length !== nDays || days.some((d) => d.entries.length === 0)) {
    throw new AiPlanError(502, "AI_PLAN_FAILED", `Could not generate a complete plan for ${destination} — please try again.`, true);
  }

  // Generic-day guard: if the LLM was used for the trip but one day came
  // back fully generic (every entry from the offline generic pool — the
  // Uganda Day 5 symptom), re-attempt that day alone with the LLM once
  // before accepting it. A single-day re-attempt is cheap, and it is
  // what the last chunk should have produced in the first place. If it
  // fails again, keep the offline day — never fail the whole trip.
  if (llmUsed) {
    for (let i = 0; i < days.length; i++) {
      if (!isGenericDay(days[i])) continue;
      const dayIndex = Math.round(
        (parseDate(days[i].date)!.getTime() - start.getTime()) / 86400000,
      );
      console.warn(
        `[ai] generic day detected for ${destination} on ${days[i].date}; re-attempting with the LLM.`,
      );
      const retry = await attemptLlmChunk([dayIndex]);
      if (retry && retry.length === 1 && !isGenericDay(retry[0])) {
        days[i] = retry[0];
        console.log(`[ai] generic day recovered for ${destination} on ${days[i].date}`);
      }
    }
    days.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Final pass over EVERY finished plan (LLM or offline): drop raw
  // must-do sentences, dedupe, move nightlife to 21:00+ (max one/day)
  // and sunset entries to 17:30+, re-timing each day. This is the guard
  // that makes the Munich 11:15 / 15:45 clubbing bugs impossible even
  // when the model itself returns them.
  days = sanitisePlanDays(days, prefs);
  if (days.some((d) => d.entries.length === 0)) {
    throw new AiPlanError(502, "AI_PLAN_FAILED", `Could not generate a complete plan for ${destination} — please try again.`, true);
  }

  const suggestedPlaces = llmUsed ? suggestedFromDays(days) : kb.suggested;

  // Whole-trip budget estimate: the planned activities grouped by
  // category, plus a Flights + Stay allowance from what is left of the
  // TOTAL budget. The breakdown adds up to the total; flights/stay are
  // an estimate, never live prices.
  const budgetEstimate = buildBudgetEstimate(
    prefs.totalBudget ?? null,
    nDays,
    days.flatMap((d) => d.entries),
  );

  return {
    destination,
    startDate: req.startDate,
    endDate: req.endDate,
    days,
    suggestedPlaces,
    // Honest whole-plan label: "live" only when EVERY day came from an
    // LLM; any offline day makes the whole plan "offline" so the
    // frontend never presents a generic day as an AI plan.
    source: days.every((d) => d.source === "gemini" || d.source === "openai") ? "live" : "offline",
    budgetEstimate,
  };
}
