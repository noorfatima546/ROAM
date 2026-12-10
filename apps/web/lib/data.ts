// Seed / fallback data mirroring the backend seed. Used when the API is
// unreachable so every page still renders; live API data is preferred.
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

export const TRIPS: Trip[] = [
  { id: "rome", title: "Rome with Sara", city: "Rome", country: "Italy", startDate: "2027-03-14", endDate: "2027-03-18", days: 5, budgetTotal: 800, budgetSpent: 312, budgetEstimated: 740, cover: COVERS.Rome, travellers: ["Noor", "Sara"], status: "Planning" },
  { id: "lisbon", title: "Lisbon slow weekend", city: "Lisbon", country: "Portugal", startDate: "2027-05-02", endDate: "2027-05-05", days: 4, budgetTotal: 600, budgetSpent: 0, budgetEstimated: 420, cover: COVERS.Lisbon, travellers: ["Noor"], status: "Draft" },
  { id: "kyoto", title: "Kyoto in autumn", city: "Kyoto", country: "Japan", startDate: "2027-10-12", endDate: "2027-10-16", days: 5, budgetTotal: 1400, budgetSpent: 0, budgetEstimated: 1180, cover: COVERS.Kyoto, travellers: ["Noor"], status: "Draft" },
  { id: "lahore", title: "Lahore food & forts", city: "Lahore", country: "Pakistan", startDate: "2027-02-10", endDate: "2027-02-13", days: 4, budgetTotal: 450, budgetSpent: 0, budgetEstimated: 310, cover: COVERS.Lahore, travellers: ["Noor"], status: "Idea" },
  { id: "porto", title: "Porto, slow & tasty", city: "Porto", country: "Portugal", startDate: "2027-12-10", endDate: "2027-12-20", days: 11, budgetTotal: 900, budgetSpent: 0, budgetEstimated: 770, cover: COVERS.Porto, travellers: ["Noor"], status: "Planning" },
];

export const ROME_DAY1: ItineraryEntry[] = [
  { id: "r1", day: 1, time: "09:00", title: "Sant'Eustachio Il Caffè", kind: "Coffee", durationMin: 45, walkMin: 0, cost: 4, notes: "Start slow — famous gran caffè near the Pantheon.", place: "Piazza di Sant'Eustachio, Rome" },
  { id: "r2", day: 1, time: "10:00", title: "Pantheon", kind: "Sight", durationMin: 90, walkMin: 5, cost: 5, notes: "Booked entry — go before the midday crowds.", place: "Piazza della Rotonda, Rome" },
  { id: "r3", day: 1, time: "12:30", title: "Roscioli Salumeria", kind: "Lunch", durationMin: 75, walkMin: 10, cost: 28, notes: "Carbonara + burrata. Sara's pick.", place: "Via dei Giubbonari, Rome" },
  { id: "r4", day: 1, time: "15:00", title: "Piazza Navona & gelato", kind: "Wander", durationMin: 90, walkMin: 8, cost: 6, notes: "Gelato at Gelateria del Teatro on the way back." },
  { id: "r5", day: 1, time: "19:30", title: "Dinner in Trastevere", kind: "Dinner", durationMin: 120, walkMin: 15, cost: 42, notes: "Trattoria Da Enzo — arrive early, no bookings." },
];
export const ROME_DAY2: ItineraryEntry[] = [
  { id: "r6", day: 2, time: "09:30", title: "Colosseum & Forum", kind: "Sight", durationMin: 180, walkMin: 10, cost: 18 },
  { id: "r7", day: 2, time: "13:00", title: "Lunch near Monti", kind: "Lunch", durationMin: 60, walkMin: 12, cost: 22 },
  { id: "r8", day: 2, time: "16:00", title: "Villa Borghese gardens", kind: "Wander", durationMin: 120, walkMin: 15, cost: 0 },
  { id: "r9", day: 2, time: "20:00", title: "Aperitivo in Monti", kind: "Drinks", durationMin: 90, walkMin: 10, cost: 16 },
];
export const ITINERARY: Record<string, ItineraryEntry[]> = {
  rome: [...ROME_DAY1, ...ROME_DAY2,
    { id: "r10", day: 3, time: "09:00", title: "Vatican Museums", kind: "Sight", durationMin: 180, walkMin: 10, cost: 20 },
    { id: "r11", day: 3, time: "13:30", title: "Prati lunch", kind: "Lunch", durationMin: 60, walkMin: 8, cost: 24 },
    { id: "r12", day: 3, time: "17:00", title: "Sunset at Janiculum Hill", kind: "Wander", durationMin: 90, walkMin: 20, cost: 0 },
    { id: "r13", day: 4, time: "10:00", title: "Testaccio Market", kind: "Food", durationMin: 120, walkMin: 10, cost: 15 },
    { id: "r14", day: 4, time: "13:00", title: "Farewell lunch", kind: "Lunch", durationMin: 90, walkMin: 5, cost: 30 },
  ],
  // Lisbon / Kyoto fallbacks — one distinct stop each (mirrors the backend
  // seed's AI plan; the live API returns the full plan with every day
  // covered). Never fall back to Rome here.
  lisbon: [
    { id: "l1", day: 1, time: "09:00", title: "Ride Tram 28 through Alfama", kind: "Sight", durationMin: 60, walkMin: 5, cost: 3, place: "Tram 28, Martim Moniz" },
    { id: "l2", day: 1, time: "11:00", title: "Wander Alfama's lanes", kind: "Sight", durationMin: 120, walkMin: 10, cost: 0, place: "Alfama" },
    { id: "l3", day: 1, time: "13:00", title: "Pastéis de Belém", kind: "Food", durationMin: 45, walkMin: 5, cost: 5, place: "Pastéis de Belém, Rua de Belém 84" },
    { id: "l4", day: 1, time: "15:00", title: "Belém Tower and Jerónimos Monastery", kind: "Sight", durationMin: 150, walkMin: 10, cost: 8, place: "Belém Tower" },
    { id: "l5", day: 2, time: "12:00", title: "Lunch at Time Out Market", kind: "Food", durationMin: 75, walkMin: 10, cost: 15, place: "Time Out Market, Mercado da Ribeira" },
    { id: "l6", day: 2, time: "17:00", title: "Sunset at Miradouro da Graça", kind: "Sight", durationMin: 60, walkMin: 10, cost: 0, place: "Miradouro da Graça" },
    { id: "l7", day: 2, time: "19:30", title: "Fado evening in Alfama", kind: "Food", durationMin: 150, walkMin: 10, cost: 35, place: "Alfama fado house" },
    { id: "l8", day: 3, time: "09:00", title: "Day trip to Sintra", kind: "Sight", durationMin: 300, walkMin: 10, cost: 25, place: "Sintra — Pena Palace" },
    { id: "l9", day: 3, time: "15:00", title: "LX Factory and street art", kind: "Sight", durationMin: 120, walkMin: 10, cost: 0, place: "LX Factory, Alcântara" },
    { id: "l10", day: 4, time: "10:00", title: "Coffee in Chiado", kind: "Coffee", durationMin: 45, walkMin: 5, cost: 4, place: "Chiado" },
  ],
  kyoto: [
    { id: "k1", day: 1, time: "08:00", title: "Fushimi Inari at sunrise", kind: "Sight", durationMin: 150, walkMin: 10, cost: 0, place: "Fushimi Inari Taisha" },
    { id: "k2", day: 1, time: "11:00", title: "Arashiyama bamboo grove", kind: "Sight", durationMin: 120, walkMin: 10, cost: 0, place: "Arashiyama Bamboo Grove" },
    { id: "k3", day: 1, time: "14:00", title: "Kinkaku-ji, the Golden Pavilion", kind: "Sight", durationMin: 90, walkMin: 10, cost: 4, place: "Kinkaku-ji" },
    { id: "k4", day: 2, time: "10:00", title: "Nishiki Market tasting walk", kind: "Food", durationMin: 90, walkMin: 10, cost: 12, place: "Nishiki Market" },
    { id: "k5", day: 2, time: "17:00", title: "Evening stroll in Gion", kind: "Sight", durationMin: 120, walkMin: 10, cost: 0, place: "Gion, Hanamikoji" },
    { id: "k6", day: 3, time: "09:00", title: "Kiyomizu-dera and Sannenzaka", kind: "Sight", durationMin: 150, walkMin: 10, cost: 4, place: "Kiyomizu-dera" },
    { id: "k7", day: 3, time: "13:00", title: "Philosopher's Path", kind: "Sight", durationMin: 90, walkMin: 10, cost: 0, place: "Philosopher's Path" },
    { id: "k8", day: 3, time: "15:00", title: "Tea ceremony", kind: "Food", durationMin: 60, walkMin: 10, cost: 25, place: "Camellia Tea House, Gion" },
    { id: "k9", day: 4, time: "12:00", title: "Ramen in central Kyoto", kind: "Food", durationMin: 60, walkMin: 10, cost: 10, place: "Kyoto ramen — Shijo" },
    { id: "k10", day: 4, time: "14:00", title: "Nijo Castle", kind: "Sight", durationMin: 120, walkMin: 10, cost: 8, place: "Nijo Castle" },
  ],
  // Lahore 10–13 Feb 2027 — mirrors the backend seed (Badshahi Mosque, Lahore
  // Fort, Food Street, Wazir Khan, Shalimar). Never fall back to Rome here.
  lahore: [
    { id: "lh1", day: 1, time: "09:00", title: "Badshahi Mosque at opening", kind: "Sight", durationMin: 90, walkMin: 0, cost: 0, notes: "One of the world's largest mosques — go early, dress modestly.", place: "Badshahi Mosque, Walled City, Lahore" },
    { id: "lh2", day: 1, time: "11:00", title: "Lahore Fort", kind: "Sight", durationMin: 150, walkMin: 5, cost: 3, notes: "Right next to the mosque; Sheesh Mahal is the highlight.", place: "Lahore Fort (Shahi Qila)" },
    { id: "lh3", day: 1, time: "17:30", title: "Food Street at the Fort", kind: "Food", durationMin: 90, walkMin: 5, cost: 8, notes: "Rooftop views of the mosque at sunset; Lahori barbecue.", place: "Fort Food Street" },
    { id: "lh4", day: 2, time: "09:00", title: "Wazir Khan Mosque", kind: "Sight", durationMin: 60, walkMin: 10, cost: 0, notes: "Tile-work masterpiece inside the Walled City.", place: "Wazir Khan Mosque, Delhi Gate" },
    { id: "lh5", day: 2, time: "11:30", title: "Anarkali Bazaar", kind: "Shopping", durationMin: 120, walkMin: 10, cost: 0, notes: "One of South Asia's oldest bazaars — textiles and street food.", place: "Anarkali Bazaar" },
    { id: "lh6", day: 2, time: "14:00", title: "Lahore Museum", kind: "Sight", durationMin: 120, walkMin: 10, cost: 2, notes: "Gandhara art and the Fasting Buddha.", place: "Lahore Museum, The Mall" },
    { id: "lh7", day: 3, time: "10:00", title: "Shalimar Gardens", kind: "Sight", durationMin: 90, walkMin: 10, cost: 1, notes: "Mughal terraced gardens — best in the morning.", place: "Shalimar Gardens" },
    { id: "lh8", day: 3, time: "17:00", title: "Minar-e-Pakistan and Greater Iqbal Park", kind: "Sight", durationMin: 60, walkMin: 10, cost: 0, notes: "Sunset views back toward the Fort.", place: "Minar-e-Pakistan" },
    { id: "lh9", day: 4, time: "09:00", title: "Lahori breakfast — halwa puri", kind: "Food", durationMin: 60, walkMin: 5, cost: 4, notes: "Halwa puri and lassi, the classic breakfast.", place: "Gawalmandi Food Street" },
  ],
  // Porto 10–20 Dec 2027 — Dom Luís I Bridge, Port wine cellar, Ribeira,
  // Livraria Lello. Same rule: never fall back to Rome.
  porto: [
    { id: "po1", day: 1, time: "09:00", title: "Coffee at Majestic Café", kind: "Coffee", durationMin: 45, walkMin: 0, cost: 5, notes: "Belle Époque café — Porto's grandest coffee stop.", place: "Majestic Café, Rua Santa Catarina 112" },
    { id: "po2", day: 1, time: "10:30", title: "Walk the Dom Luís I Bridge", kind: "Sight", durationMin: 60, walkMin: 10, cost: 0, notes: "Cross the top deck on foot for the classic Douro view.", place: "Dom Luís I Bridge" },
    { id: "po3", day: 1, time: "12:30", title: "Ribeira waterfront stroll", kind: "Sight", durationMin: 90, walkMin: 5, cost: 0, notes: "Colourful riverside houses, rabelo boats, cafés.", place: "Ribeira" },
    { id: "po4", day: 1, time: "15:00", title: "Port wine cellar tour and tasting", kind: "Sight", durationMin: 120, walkMin: 10, cost: 18, notes: "The must-do: a cellar tour across the river in Gaia.", place: "Taylor's Port Lodge, Vila Nova de Gaia" },
    { id: "po5", day: 2, time: "10:00", title: "Livraria Lello", kind: "Sight", durationMin: 60, walkMin: 10, cost: 8, notes: "The famous bookshop — book a timed ticket.", place: "Livraria Lello, Rua das Carmelitas 144" },
    { id: "po6", day: 2, time: "12:00", title: "Clérigos Tower", kind: "Sight", durationMin: 60, walkMin: 5, cost: 6, notes: "225 steps; the best panorama over Porto.", place: "Clérigos Tower" },
    { id: "po7", day: 2, time: "13:00", title: "Francesinha lunch", kind: "Food", durationMin: 75, walkMin: 10, cost: 12, notes: "Porto's legendary sandwich — come hungry.", place: "Café Santiago, Rua Passos Manuel" },
    { id: "po8", day: 3, time: "10:00", title: "São Bento station tiles", kind: "Sight", durationMin: 30, walkMin: 5, cost: 0, notes: "20,000 azulejo tiles telling Portugal's history.", place: "São Bento Station" },
    { id: "po9", day: 3, time: "11:00", title: "Bolhão Market", kind: "Food", durationMin: 90, walkMin: 10, cost: 0, notes: "Fresh produce, cheese and a francesinha nearby.", place: "Bolhão Market" },
    { id: "po10", day: 3, time: "15:00", title: "Douro river cruise", kind: "Sight", durationMin: 60, walkMin: 10, cost: 15, notes: "The classic 50-minute cruise under all six bridges.", place: "Six Bridges Cruise, Ribeira pier" },
  ],
};

export const PLACES: Place[] = [
  { id: "p1", name: "Pantheon", city: "Rome", category: "Sight", price: "€5", rating: 4.9, image: COVERS.Rome, address: "Piazza della Rotonda", cost: 5, tags: ["Iconic", "History"] },
  { id: "p2", name: "Sant'Eustachio Il Caffè", city: "Rome", category: "Coffee", price: "€4", rating: 4.8, image: "https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=800&q=80", address: "Piazza di Sant'Eustachio", cost: 4, tags: ["Coffee", "Local favourite"] },
  { id: "p3", name: "Roscioli Salumeria", city: "Rome", category: "Food", price: "€€", rating: 4.8, image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80", address: "Via dei Giubbonari", cost: 28, tags: ["Pasta", "Book ahead"] },
  { id: "p4", name: "Fushimi Inari Shrine", city: "Kyoto", category: "Sight", price: "Free", rating: 4.9, image: COVERS.Kyoto, address: "Fushimi Ward", cost: 0, tags: ["Iconic", "Sunrise"] },
  { id: "p5", name: "Badshahi Mosque", city: "Lahore", category: "Sight", price: "Free", rating: 4.9, image: COVERS.Lahore, address: "Walled City, Lahore", cost: 0, tags: ["Iconic", "History"] },
  { id: "p6", name: "Tram 28", city: "Lisbon", category: "Sight", price: "€3", rating: 4.7, image: COVERS.Lisbon, address: "Alfama, Lisbon", cost: 3, tags: ["Iconic", "Views"] },
];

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

export const INBOX_ITEMS = [
  { id: "i1", source: "Instagram link", title: "Roscioli Salumeria — Rome", category: "Food", status: "Needs review", detail: "AI extracted: pasta deli & restaurant, Via dei Giubbonari, ~€28. Confidence 92%.", image: "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=800&q=80" },
  { id: "i2", source: "Screenshot", title: "Gelateria del Teatro", category: "Food", status: "Needs review", detail: "AI extracted: gelato, near Piazza Navona, ~€6. Confidence 88%.", image: "https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80" },
  { id: "i3", source: "Note", title: "Pantheon", category: "Sight", status: "Saved", detail: "Confirmed and saved to Saved Places · Rome.", image: COVERS.Rome },
];

export const REMINDERS = [
  { id: "rem1", title: "Book Pantheon entry tickets", trip: "Rome with Sara", due: "2027-02-20", group: "Overdue", lead: "2 weeks before" },
  { id: "rem2", title: "Check passport expiry", trip: "Kyoto in spring", due: "2027-03-01", group: "Today & tomorrow", lead: "1 month before" },
  { id: "rem3", title: "Pay guesthouse deposit — Lisbon", trip: "Lisbon slow weekend", due: "2027-03-05", group: "This week", lead: "1 week before" },
  { id: "rem4", title: "Download offline maps — Rome", trip: "Rome with Sara", due: "2027-03-10", group: "Later", lead: "3 days before" },
  { id: "rem5", title: "Confirm Trastevere dinner", trip: "Rome with Sara", due: "2027-02-15", group: "Done", lead: "Done" },
];

export const MCP_TOOLS = ["list_trips","get_trip","get_itinerary","list_saved_places","get_budget","list_reminders","list_inbox","search_buddies","add_to_itinerary","create_reminder","save_inbox_item","draft_day_plan"];
export const USER = { name: "Noor Fatima", firstName: "Noor", city: "London", currency: "EUR", language: "English", style: "Relaxed", email: "noor@example.com" };
