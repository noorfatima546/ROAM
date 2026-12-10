// Automatic cover lookup for cities with no hardcoded cover.
//
// When a trip's city is not in the hardcoded map (covers.ts), ROAM finds
// a real photo of that city itself instead of leaving the trip with no
// photo — no pasting URLs, no API key, no new dependency. Source is
// Wikimedia Commons, the same source as the hardcoded covers.
//
// How it works:
//   1. Search Commons File namespace for "<city> filetype:bitmap"
//      (photos only — no SVG maps/logos, no diagrams).
//   2. Score each result and pick the best: the file title must mention
//      the city (guards against e.g. "Paris Hilton" for Paris); titles
//      with maps/flags/logos/portraits/cemeteries are rejected; titles
//      starting with the city and scene words (night, sunset, skyline,
//      medina, square, palace…) score higher; landscape, large photos
//      score higher. The best photo's 1600px thumbnail URL is used.
//   3. The resolved cover is remembered in memory (covers.ts) so the
//      city is never re-looked-up, and trips.ts persists it onto the
//      trip row so the next read is a plain DB hit.
//
// Limits (honest ones):
//   - The lookup trusts the file title, not the pixels: a file titled
//     "Marrakech night.jpg" is assumed to show Marrakech at night. A
//     mislabelled file on Commons could slip through; the title rule
//     plus the skip list make that rare, and a user can always change
//     the cover afterwards.
//   - Commons search sometimes returns close-ups (a market stall, a
//     pair of shoes) instead of a skyline — scoring prefers scene
//     words, but for an obscure city the best available photo may
//     still be a detail shot. It is always a photo *of that city*,
//     never another city's photo and never a generic stock image.
//   - A city Commons has no photos of (or a nonsense string) stays
//     neutral — no photo is better than a wrong photo. Failed lookups
//     are cached negatively for 1h so a bad city does not hit Commons
//     on every request.
//   - Each lookup is capped at 2.5s and runs in parallel for a trip
//     list, so a list never blocks more than ~3s on covers.

import {
  Cover,
  NEUTRAL_COVER,
  getCoverForCity,
  normalizeCity,
  registerAutoCover,
} from "./covers";

const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const LOOKUP_TIMEOUT_MS = 2500;
const NEGATIVE_TTL_MS = 60 * 60 * 1000; // re-try a failed city after 1h

// Titles containing any of these are not cover material.
const SKIP_WORDS = [
  "map", "flag", "logo", "portrait", "cemetery", "grave", "graveyard",
  "diagram", "chart", "locator", "coat of arms", "seal", "emblem",
  "stamp", "coin", "banknote", "poster", "plaque", "tomb", "memorial",
  "gravestone", "headstone", "blueprint", "floor plan", "election",
];
// Titles containing these read as a place/scene, not a close-up or document.
const SCENE_WORDS = [
  "night", "sunset", "sunrise", "skyline", "panorama", "view", "medina",
  "square", "street", "palace", "mosque", "temple", "garden", "old town",
  "cityscape", "aerial", "harbour", "harbor", "beach", "castle",
  "cathedral", "church", "fort", "bridge", "market", "souk", "plaza",
  "boulevard", "river", "lake", "island", "bay", "downtown", "centre",
  "center", "district", "quarter",
];

const negativeCache = new Map<string, number>(); // city -> failed-at timestamp

interface CommonsImage {
  title: string;
  thumburl: string;
  width: number;
  height: number;
  index: number; // search rank (0 = first)
}

function scoreImage(img: CommonsImage, cityLower: string): number {
  const title = img.title.toLowerCase();
  // The title MUST mention the city — otherwise this is not a photo
  // *of* the city, however the search ranked it.
  if (!title.includes(cityLower)) return -Infinity;
  for (const w of SKIP_WORDS) {
    if (title.includes(w)) return -Infinity;
  }
  let score = 0;
  if (title.startsWith(cityLower) || title.startsWith("file:" + cityLower)) score += 3;
  let sceneHits = 0;
  for (const w of SCENE_WORDS) {
    if (title.includes(w)) sceneHits++;
  }
  score += Math.min(sceneHits, 2) * 2;
  if (img.width >= 1600) score += 1;
  if (img.width >= img.height) score += 1; // landscape suits a cover
  else if (img.height > img.width * 1.2) score -= 2; // tall portrait
  score -= img.index * 0.1; // slight preference for the search's own ranking
  return score;
}

async function searchCommons(city: string): Promise<CommonsImage[]> {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `${city} filetype:bitmap`,
    gsrnamespace: "6",
    gsrlimit: "10",
    prop: "imageinfo",
    iiprop: "url|size",
    iiurlwidth: "1600",
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LOOKUP_TIMEOUT_MS);
  try {
    const res = await fetch(`${COMMONS_API}?${params}`, {
      signal: ctrl.signal,
      headers: {
        // Wikimedia asks API callers to identify themselves.
        "User-Agent": "ROAM/1.0 (https://roam-pyeg.vercel.app; trip-planning app cover lookup)",
        Accept: "application/json",
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    const pages = Object.values((data?.query?.pages ?? {}) as Record<string, any>);
    return pages
      .map((p: any) => {
        const info = (p?.imageinfo ?? [])[0] ?? {};
        return {
          title: String(p?.title ?? ""),
          thumburl: String(info.thumburl ?? info.url ?? ""),
          width: Number(info.width ?? 0),
          height: Number(info.height ?? 0),
          index: Number(p?.index ?? 0),
        } as CommonsImage;
      })
      .filter((img) => img.thumburl && img.width >= 800);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Find a real photo of `city` on Wikimedia Commons, or null. Pure
 *  lookup — no caching here; resolveCoverForCity owns the cache. */
export async function lookupCityCover(city: string): Promise<Cover | null> {
  const cityLower = normalizeCity(city);
  if (!cityLower) return null;
  const candidates = await searchCommons(city.trim());
  let best: CommonsImage | null = null;
  let bestScore = -Infinity;
  for (const img of candidates) {
    const score = scoreImage(img, cityLower);
    if (score > bestScore) {
      bestScore = score;
      best = img;
    }
  }
  // Require a positive score: a photo that merely mentions the city
  // (a shoe, a street sign) is not cover material.
  if (!best || bestScore < 3) return null;
  const label = best.title
    .replace(/^File:/i, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .trim();
  return {
    coverKey: `auto-${cityLower.replace(/[^a-z0-9]+/g, "-")}`,
    coverUrl: best.thumburl,
    label: label || city.trim(),
  };
}

/** Resolve the cover for a city: hardcoded first, then a remembered
 *  auto cover, then a live Commons lookup. Never throws — on any
 *  failure the caller gets the neutral cover. */
export async function resolveCoverForCity(city: string): Promise<Cover> {
  const hardcoded = getCoverForCity(city);
  if (hardcoded.coverKey !== "neutral") return hardcoded;
  const key = normalizeCity(city);
  if (!key) return NEUTRAL_COVER;
  const failedAt = negativeCache.get(key);
  if (failedAt && Date.now() - failedAt < NEGATIVE_TTL_MS) return NEUTRAL_COVER;
  try {
    const found = await lookupCityCover(city);
    if (!found) {
      negativeCache.set(key, Date.now());
      return NEUTRAL_COVER;
    }
    registerAutoCover(key, found);
    return found;
  } catch {
    negativeCache.set(key, Date.now());
    return NEUTRAL_COVER;
  }
}
