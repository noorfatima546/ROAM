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
  Lahore: "https://images.unsplash.com/photo-1568495286054-60c5a58d0c0e?auto=format&fit=crop&w=1200&q=80", // Badshahi Mosque area (fallback: Lahore cover)
  Porto: "https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1200&q=80", // Dom Luís I bridge, Porto
};
export function coverFor(city: string) {
  return COVERS[city] || "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200&q=80";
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
  lisbon: [
    { id: "l1", day: 1, time: "10:00", title: "Tram 28 ride", kind: "Sight", durationMin: 60, walkMin: 5, cost: 3 },
    { id: "l2", day: 1, time: "12:30", title: "Lunch in Alfama", kind: "Lunch", durationMin: 75, walkMin: 10, cost: 18 },
  ],
  kyoto: [
    { id: "k1", day: 1, time: "09:00", title: "Fushimi Inari torii gates", kind: "Sight", durationMin: 150, walkMin: 10, cost: 0 },
    { id: "k2", day: 1, time: "13:00", title: "Ramen in Gion", kind: "Lunch", durationMin: 60, walkMin: 15, cost: 12 },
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
