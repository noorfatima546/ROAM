// Shared data + the ONE cover system (hardcoded city covers + safeCover).
// There is no seed-trip / seed-place / seed-reminder data here any more:
// pages start empty and only ever show live API data (Wave 2, 10 Dec 2026).
// BUDDIES below is still the Discovery demo list — see its note.
export type Trip = {
  id: string; title: string; city: string; country: string;
  startDate: string; endDate: string; days: number;
  budgetTotal: number; budgetSpent: number; budgetEstimated: number;
  cover: string; travellers: string[]; status: string;
};
export type ItineraryEntry = {
  id: string; day: number; time: string; title: string; kind: string;
  durationMin?: number; walkMin?: number; cost?: number; notes?: string; place?: string;
};
export type Place = {
  id: string; name: string; city: string; category: string; price: string;
  rating: number; image: string; address?: string; cost?: number; tags: string[];
};

export const COVERS: Record<string, string> = {
  Rome: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=80", // Colosseum
  Lisbon: "https://images.unsplash.com/photo-1585208798174-6cedd86e019a?auto=format&fit=crop&w=1200&q=80", // Lisbon tram street
  Kyoto: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1200&q=80", // torii gates
  Lahore: "https://commons.wikimedia.org/wiki/Special:FilePath/Badshahi%20Mosque%20July%201%202005%20pic26%20by%20Ali%20Imran.jpg?width=1600", // Badshahi Mosque (Wikimedia, verified 200). The old Unsplash URL photo-1568495286054 returned 404 — never use it again.
  Porto: "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1200&q=80", // Dom Luís I bridge, Porto
  Munich: "https://commons.wikimedia.org/wiki/Special:FilePath/M%C3%BCnchen%20-%20Marienplatz.jpg?width=1600", // Marienplatz at night (Wikimedia, verified 200 + visually confirmed 9 Dec 2026).
  Uganda: "https://commons.wikimedia.org/wiki/Special:FilePath/Murchison%20Falls2.jpg?width=1600", // Murchison Falls, Uganda (Wikimedia, verified 200 + visually confirmed 9 Dec 2026).
  Kampala: "https://commons.wikimedia.org/wiki/Special:FilePath/Murchison%20Falls2.jpg?width=1600", // Same photo — the Uganda trip's places are all in Kampala.
  Berlin: "https://commons.wikimedia.org/wiki/Special:FilePath/Brandenburg%20Gate%20Berlin.jpg?width=1600", // Brandenburg Gate at night (Wikimedia, verified 200 + visually confirmed 9 Dec 2026).
  Brazil: "https://commons.wikimedia.org/wiki/Special:FilePath/Largo%20do%20Pelourinho%20Salvador%202019-9754%20(cropped).jpg?width=1600", // Pelourinho, Salvador — Noor's "brazil" trip is actually Salvador, Bahia (Wikimedia, verified 200 + visually confirmed 9 Dec 2026).
  Salvador: "https://commons.wikimedia.org/wiki/Special:FilePath/Largo%20do%20Pelourinho%20Salvador%202019-9754%20(cropped).jpg?width=1600", // Same photo as Brazil.
  // India — Taj Mahal, Agra (Wikimedia, verified 200 on 9 Dec 2026). Noor's
  // "india trip" had no photo because India had no entry here.
  India: "https://commons.wikimedia.org/wiki/Special:FilePath/Taj%20Mahal%2C%20Agra%2C%20India.jpg?width=1600",
  Agra: "https://commons.wikimedia.org/wiki/Special:FilePath/Taj%20Mahal%2C%20Agra%2C%20India.jpg?width=1600", // Same photo — the Taj Mahal is in Agra.
  // Delhi — India Gate, New Delhi (Wikimedia, verified 200 on 9 Dec 2026).
  // Delhi does NOT use the Taj Mahal photo — the Taj Mahal is in Agra.
  Delhi: "https://commons.wikimedia.org/wiki/Special:FilePath/India%20Gate%20in%20New%20Delhi%2003-2016.jpg?width=1600",
  // Jaipur — Hawa Mahal east facade, July 2022 (Wikimedia, verified 200 on 9 Dec 2026).
  Jaipur: "https://commons.wikimedia.org/wiki/Special:FilePath/East%20facade%20Hawa%20Mahal%20Jaipur%20from%20ground%20level%20(July%202022)%20-%20img%2001.jpg?width=1600",
  // Mumbai — Gateway of India (Wikimedia, verified 200 on 9 Dec 2026).
  // Noor's "bombay trip" had no photo because Mumbai had no entry here.
  Mumbai: "https://commons.wikimedia.org/wiki/Special:FilePath/Gateway%20of%20India%2C%20Mumbai.jpg?width=1600",
  Bombay: "https://commons.wikimedia.org/wiki/Special:FilePath/Gateway%20of%20India%2C%20Mumbai.jpg?width=1600", // Same photo — Bombay is the old name for Mumbai.
};
// Neutral placeholder for cities ROAM has no photo of — a generic travel
// flat-lay, never another city's photo.
export const NEUTRAL_COVER_URL = "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80";
export function coverFor(city: string) {
  // City names arrive in any case ("munich" from the API, "Munich" typed
  // by the user) — match case-insensitively.
  const key = Object.keys(COVERS).find((k) => k.toLowerCase() === city.trim().toLowerCase());
  return key ? COVERS[key] : NEUTRAL_COVER_URL;
}
// Known cover URLs and the city they belong to — frontend Unsplash URLs
// AND the backend's Wikimedia URLs (they differ per city, e.g. Rome is
// Unsplash Colosseum here but Wikimedia Colosseum in the API). A stored
// cover that belongs to a DIFFERENT city is wrong, however it got saved.
const COVER_OWNER: Record<string, string> = {
  [COVERS.Rome]: "rome",
  "https://commons.wikimedia.org/wiki/Special:FilePath/Colosseum%20in%20Rome%2C%20Italy%20-%20April%202007.jpg?width=1600": "rome",
  [COVERS.Lisbon]: "lisbon",
  "https://commons.wikimedia.org/wiki/Special:FilePath/Carris%20tram%2028%20Lisbon.jpg?width=1600": "lisbon",
  [COVERS.Kyoto]: "kyoto",
  "https://commons.wikimedia.org/wiki/Special:FilePath/KyotoFushimiInariLarge.jpg?width=1600": "kyoto",
  [COVERS.Lahore]: "lahore",
  [COVERS.Porto]: "porto",
  "https://commons.wikimedia.org/wiki/Special:FilePath/Puente%20Don%20Luis%20I%2C%20Oporto%2C%20Portugal%2C%202012-05-09%2C%20DD%2013.JPG?width=1600": "porto",
  [COVERS.Munich]: "munich",
  [COVERS.Uganda]: "uganda",
  [COVERS.Berlin]: "berlin",
  [COVERS.Brazil]: "brazil",
  // India/Agra share one URL (Taj Mahal) and Mumbai/Bombay share one
  // (Gateway of India) — the later entry wins the owner slot, which is
  // fine: safeCover falls back to the trip's own city cover, which is
  // the same photo either way.
  [COVERS.India]: "india",
  [COVERS.Agra]: "agra",
  [COVERS.Delhi]: "delhi",
  [COVERS.Jaipur]: "jaipur",
  [COVERS.Mumbai]: "mumbai",
  [COVERS.Bombay]: "bombay",
};
// A live trip's stored coverUrl can be stale or wrong (e.g. a Lahore trip
// saved with the old dead Unsplash URL, or a Rome Colosseum cover saved
// onto a Munich trip). Never trust a stored URL that is dead or belongs
// to another city — fall back to the trip's own city cover (or the neutral
// placeholder for cities with no photo) instead of showing a wrong city.
export function safeCover(url: string | null | undefined, city: string): string {
  if (!url || url.includes("photo-1568495286054")) return coverFor(city);
  const owner = COVER_OWNER[url];
  if (owner && owner !== city.trim().toLowerCase()) return coverFor(city);
  return url;
}

// Generic avatar photo for a traveller with no photo — one constant,
// shared by Discovery, Results, Profile, Connections and Messages
// (Wave 2 dedup: it was copy-pasted into all five).
export const FALLBACK_PHOTO = "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80";

// BUDDIES is still the Discovery demo list: Travel Buddies profiles have
// no seed-free offline mode yet (removing it would empty Discovery when
// the API is down). Flagged for Noor's decision — see BUILD_NOTES.md.
export const BUDDIES = [
  { id: "b1", name: "Maya Chen", age: 29, from: "London, UK", trips: 14, rating: 4.9, match: 92, tags: ["Slow travel", "Food", "Museums"], bio: "Slow mornings, long lunches, one big sight a day. Planning a Lisbon long weekend in May.", photo: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80", destination: "Lisbon", dates: "7–10 May 2027" },
  { id: "b2", name: "Jonas Weber", age: 31, from: "Berlin, DE", trips: 22, rating: 4.8, match: 88, tags: ["Hiking", "Photography", "Trains"], bio: "Train-first traveller. Looking for a hiking buddy in the Dolomites this summer.", photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80", destination: "Dolomites", dates: "Jun 2027" },
  { id: "b3", name: "Priya Nair", age: 27, from: "Manchester, UK", trips: 9, rating: 5.0, match: 86, tags: ["Food", "Markets", "Budget"], bio: "Street-food hunter. Kyoto in cherry-blossom season — happy to share a guesthouse.", photo: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=400&q=80", destination: "Kyoto", dates: "2–9 Apr 2027" },
  { id: "b4", name: "Sofia Rossi", age: 30, from: "Milan, IT", trips: 18, rating: 4.9, match: 84, tags: ["Art", "Slow travel", "Wine"], bio: "Art-history nerd, slow pace, always up for a gallery and a glass of something local.", photo: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80", destination: "Rome", dates: "Mar 2027" },
  { id: "b5", name: "Tom Okafor", age: 28, from: "Dublin, IE", trips: 11, rating: 4.7, match: 81, tags: ["Surf", "Hostels", "Music"], bio: "Surf in the morning, live music at night. Portugal coast, flexible dates.", photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80", destination: "Lisbon", dates: "May 2027" },
  { id: "b6", name: "Aisha Khan", age: 26, from: "Birmingham, UK", trips: 7, rating: 4.9, match: 79, tags: ["Food", "History", "Photography"], bio: "First time in Lahore — would love a local-knowledge buddy for food and forts.", photo: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80", destination: "Lahore", dates: "Nov 2027" },
  { id: "b7", name: "Lucas Meyer", age: 33, from: "Zurich, CH", trips: 26, rating: 4.8, match: 77, tags: ["Trains", "Mountains", "Budget"], bio: "Interrail veteran. Porto to Lisbon by train, slow and cheap.", photo: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=400&q=80", destination: "Porto", dates: "Sep 2027" },
  { id: "b8", name: "Elena Petrova", age: 29, from: "Edinburgh, UK", trips: 13, rating: 4.9, match: 75, tags: ["Museums", "Cafés", "Walking"], bio: "Walking tours and café stops. Rome in March, open to sharing a day plan.", photo: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=80", destination: "Rome", dates: "14–18 Mar 2027" },
];

export const MCP_TOOLS = ["list_trips","get_trip","get_itinerary","list_saved_places","get_budget","list_reminders","list_inbox","search_buddies","add_to_itinerary","create_reminder","save_inbox_item","draft_day_plan"];
export const USER = { name: "Noor Fatima", firstName: "Noor", city: "London", currency: "EUR", language: "English", style: "Relaxed", email: "noor.fatima@example.com" };
