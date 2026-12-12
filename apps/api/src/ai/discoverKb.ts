// Offline destination knowledge base for Discover (budget-based
// destination discovery, PRODUCT_VISION.md pillar 1).
//
// When no LLM is available (no GEMINI_API_KEY / OPENAI_API_KEY, or both
// fail), these are the suggestions — real places with honest, rounded
// cost figures, not live prices. Every cost is per person:
//   transportPp  — return transport from Germany (cheapest sensible
//                   option: train, budget flight or bus), EUR
//   stayPpNight  — a bed in a budget stay / shared room, per night, EUR
//   dailySpendPp — food + activities + local transport, per day, EUR
// The route turns them into whole-trip costs:
//   total = travellers x (transportPp + nights x stayPpNight + days x dailySpendPp)
//   nights = days - 1 — a 4-day trip has 3 nights, you leave on the last
//   day. This is the one nights rule for ROAM: Discover, Create Trip
//   prefill and the budget split all price the same trip the same way.
// and always recomputes the total from the parts, so the numbers on the
// card add up. Costs are estimates for a budget trip — ROAM has no live
// flight/hotel pricing and must never present them as quotes.

export interface KbDestination {
  city: string;
  country: string;
  transportPp: number;
  stayPpNight: number;
  dailySpendPp: number;
  /** e.g. "~4h by train · 1h by flight" — from Germany. */
  travelTime: string;
  trainOk: boolean; // reachable by train in a reasonable time
  carOk: boolean; // sensible by car from Germany
  /** Short season note shown on the card. */
  weather: string;
  warm: boolean; // good pick when the user wants warm & sunny
  snowy: boolean; // good pick when the user wants cold / snowy
  cool: boolean; // good pick when the user wants cool / mild weather —
    // the mild-climate places (weather note says mild / cool), not the
    // warm-summer / cold-winter ones
  /** Lowercase tags matching the Discover interests list. */
  interests: string[];
  /** lively | relaxed | culture | beach | food | nature */
  atmospheres: string[];
  highlights: string[]; // exactly 3
  bestAreas: string[]; // 2-3
  /** One line on what the place feels like — used as a match reason. */
  why: string;
}

export const DISCOVER_KB: KbDestination[] = [
  {
    city: "Prague", country: "Czechia",
    transportPp: 60, stayPpNight: 35, dailySpendPp: 35,
    travelTime: "~4h by train · 1h by flight",
    trainOk: true, carOk: true,
    weather: "Mild springs, warm summers, cold winters with Christmas markets",
    warm: true, snowy: true, cool: true,
    interests: ["history", "architecture", "food", "nightlife", "photography"],
    atmospheres: ["lively", "culture", "food"],
    highlights: ["Old Town Square & Astronomical Clock", "Charles Bridge at sunrise", "Prague Castle & St Vitus Cathedral"],
    bestAreas: ["Old Town", "Malá Strana"],
    why: "Fairytale old town, cheap beer, easy on foot",
  },
  {
    city: "Budapest", country: "Hungary",
    transportPp: 70, stayPpNight: 30, dailySpendPp: 30,
    travelTime: "~2h by flight · 8h by train",
    trainOk: true, carOk: true,
    weather: "Warm summers, cold winters — thermal baths are best in winter",
    warm: true, snowy: true, cool: false,
    interests: ["food", "history", "architecture", "nightlife", "photography"],
    atmospheres: ["lively", "culture", "food"],
    highlights: ["Széchenyi Thermal Baths", "Ruin bars of the Jewish Quarter", "Buda Castle & Fisherman's Bastion"],
    bestAreas: ["Pest centre", "Buda Castle district"],
    why: "Thermal baths by day, ruin bars by night — and very affordable",
  },
  {
    city: "Krakow", country: "Poland",
    transportPp: 60, stayPpNight: 28, dailySpendPp: 28,
    travelTime: "~1.5h by flight · 8h by train",
    trainOk: true, carOk: true,
    weather: "Cold snowy winters, warm summers — best May to September",
    warm: true, snowy: true, cool: false,
    interests: ["history", "architecture", "food", "museums"],
    atmospheres: ["culture", "food", "relaxed"],
    highlights: ["Rynek Główny — Europe's largest medieval square", "Wawel Castle & Cathedral", "Kazimierz, the old Jewish quarter"],
    bestAreas: ["Old Town", "Kazimierz"],
    why: "One of Europe's cheapest city breaks, with a beautiful old town",
  },
  {
    city: "Lisbon", country: "Portugal",
    transportPp: 90, stayPpNight: 40, dailySpendPp: 40,
    travelTime: "~3h by flight",
    trainOk: false, carOk: false,
    weather: "Mild all year — 300 days of sun, warm summers",
    warm: true, snowy: false, cool: true,
    interests: ["food", "history", "architecture", "beaches", "photography", "local life"],
    atmospheres: ["lively", "culture", "food", "beach", "relaxed"],
    highlights: ["Tram 28 through Alfama", "Belém Tower & Pastéis de Belém", "Sunset at Miradouro da Graça"],
    bestAreas: ["Alfama", "Bairro Alto"],
    why: "Sun, hills, trams and seafood — Europe's sunniest capital",
  },
  {
    city: "Porto", country: "Portugal",
    transportPp: 85, stayPpNight: 35, dailySpendPp: 35,
    travelTime: "~2.5h by flight",
    trainOk: false, carOk: false,
    weather: "Mild and sunny most of the year, cooler than Lisbon",
    warm: true, snowy: false, cool: true,
    interests: ["food", "history", "architecture", "photography", "local life"],
    atmospheres: ["culture", "food", "relaxed"],
    highlights: ["Dom Luís I Bridge & the Ribeira", "Port wine cellars in Vila Nova de Gaia", "Livraria Lello bookshop"],
    bestAreas: ["Ribeira", "Cedofeita"],
    why: "Smaller and slower than Lisbon, with port wine and river views",
  },
  {
    city: "Barcelona", country: "Spain",
    transportPp: 100, stayPpNight: 45, dailySpendPp: 45,
    travelTime: "~2h by flight",
    trainOk: false, carOk: false,
    weather: "Warm and sunny most of the year, hot in July and August",
    warm: true, snowy: false, cool: false,
    interests: ["architecture", "food", "beaches", "nightlife", "museums", "photography"],
    atmospheres: ["lively", "culture", "beach", "food"],
    highlights: ["Sagrada Família", "Gothic Quarter & El Born", "Barceloneta beach"],
    bestAreas: ["Gothic Quarter", "Gràcia"],
    why: "Gaudí, tapas and the beach in one walkable city",
  },
  {
    city: "Amsterdam", country: "Netherlands",
    transportPp: 80, stayPpNight: 55, dailySpendPp: 50,
    travelTime: "~4h by train · 1h by flight",
    trainOk: true, carOk: true,
    weather: "Cool and changeable — best May to September",
    warm: false, snowy: false, cool: true,
    interests: ["museums", "history", "architecture", "food", "photography"],
    atmospheres: ["lively", "culture", "relaxed"],
    highlights: ["Canals of the Jordaan by bike", "Rijksmuseum & Van Gogh Museum", "Vondelpark picnic"],
    bestAreas: ["Jordaan", "De Pijp"],
    why: "Canals, bikes and world-class museums — pricier, but easy by train",
  },
  {
    city: "Vienna", country: "Austria",
    transportPp: 50, stayPpNight: 45, dailySpendPp: 45,
    travelTime: "~4h by train · 1h by flight",
    trainOk: true, carOk: true,
    weather: "Cold winters with Christmas markets, warm summers",
    warm: true, snowy: true, cool: false,
    interests: ["history", "architecture", "museums", "food", "local life"],
    atmospheres: ["culture", "food", "relaxed"],
    highlights: ["Schönbrunn Palace & gardens", "Coffee houses of the Innere Stadt", "Naschmarkt food market"],
    bestAreas: ["Innere Stadt", "Neubau"],
    why: "Imperial palaces and coffee houses, an easy train from Germany",
  },
  {
    city: "Ljubljana", country: "Slovenia",
    transportPp: 70, stayPpNight: 35, dailySpendPp: 35,
    travelTime: "~6h by train · 1.5h by flight",
    trainOk: true, carOk: true,
    weather: "Warm summers, cold winters — green and quiet in spring",
    warm: true, snowy: false, cool: false,
    interests: ["nature", "food", "history", "photography", "local life"],
    atmospheres: ["relaxed", "nature", "food"],
    highlights: ["Ljubljana Castle above the old town", "Day trip to Lake Bled", "Central Market along the river"],
    bestAreas: ["Old Town", "Metelkova"],
    why: "A small green capital — calm, cheap, and Lake Bled is an hour away",
  },
  {
    city: "Athens", country: "Greece",
    transportPp: 120, stayPpNight: 35, dailySpendPp: 35,
    travelTime: "~3.5h by flight",
    trainOk: false, carOk: false,
    weather: "Hot dry summers, mild winters — best April to June and September",
    warm: true, snowy: false, cool: true,
    interests: ["history", "museums", "food", "architecture", "photography"],
    atmospheres: ["culture", "food", "beach"],
    highlights: ["The Acropolis & Parthenon", "Plaka and Anafiotika streets", "Sunset at Cape Sounion"],
    bestAreas: ["Plaka", "Koukaki"],
    why: "Ancient history on a budget, with tavernas on every corner",
  },
];
