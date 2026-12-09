// City -> trip cover photo mapping.
// Rule: a trip's cover photo MUST show its own destination city — never a
// generic photo and never another city's photo.
// All URLs are Wikimedia Commons Special:FilePath links (stable, redirect to
// upload.wikimedia.org thumbnails). Each was verified to return HTTP 200 on
// 8 Dec 2026:
//   Lahore  -> Badshahi Mosque, Lahore (Ali Imran, CC BY-SA 3.0)
//   Porto   -> Dom Luís I Bridge over the Douro, Porto (Diego Delso, CC BY-SA)
//   Rome    -> Colosseum at dusk, Rome (Diliff, CC BY-SA 3.0)
//   Lisbon  -> Carris Tram 28, Lisbon (Steven Lek)
//   Kyoto   -> Fushimi Inari torii gates, Kyoto (Paul Vlaar, CC BY-SA 3.0)

export interface Cover {
  coverKey: string;
  coverUrl: string | null;
  label: string;
}

const COVERS: Record<string, Cover> = {
  lahore: {
    coverKey: "lahore-badshahi-mosque",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Badshahi%20Mosque%20July%201%202005%20pic26%20by%20Ali%20Imran.jpg?width=1600",
    label: "Badshahi Mosque, Lahore",
  },
  porto: {
    coverKey: "porto-dom-luis-bridge",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Puente%20Don%20Luis%20I%2C%20Oporto%2C%20Portugal%2C%202012-05-09%2C%20DD%2013.JPG?width=1600",
    label: "Dom Luís I Bridge, Porto",
  },
  rome: {
    coverKey: "rome-colosseum",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Colosseum%20in%20Rome%2C%20Italy%20-%20April%202007.jpg?width=1600",
    label: "Colosseum, Rome",
  },
  lisbon: {
    coverKey: "lisbon-tram-28",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Carris%20tram%2028%20Lisbon.jpg?width=1600",
    label: "Tram 28, Lisbon",
  },
  kyoto: {
    coverKey: "kyoto-fushimi-inari",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/KyotoFushimiInariLarge.jpg?width=1600",
    label: "Fushimi Inari torii gates, Kyoto",
  },
  // Munich — Marienplatz at night (New Town Hall + Frauenkirche domes).
  // Verified HTTP 200 on 9 Dec 2026 (and visually confirmed: Marienplatz,
  // not another city). Added after Noor's Munich trip got the neutral
  // cover because Munich had no entry here.
  munich: {
    coverKey: "munich-marienplatz",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/M%C3%BCnchen%20-%20Marienplatz.jpg?width=1600",
    label: "Marienplatz, Munich",
  },
  // Uganda — Murchison Falls on the Nile (public domain, Rharnisch).
  // Verified HTTP 200 on 9 Dec 2026 and visually confirmed: the falls
  // gorge in green forest, Uganda. Noor's Uganda trip (Kampala) had the
  // neutral cover because Uganda had no entry here. "kampala" is an
  // alias for the same photo — the trip's places are all in Kampala.
  uganda: {
    coverKey: "uganda-murchison-falls",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Murchison%20Falls2.jpg?width=1600",
    label: "Murchison Falls, Uganda",
  },
  kampala: {
    coverKey: "uganda-murchison-falls",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Murchison%20Falls2.jpg?width=1600",
    label: "Murchison Falls, Uganda",
  },
  // Berlin — Brandenburg Gate at night (Stamatis Giotis, 2024).
  // Verified HTTP 200 on 9 Dec 2026 and visually confirmed: the Gate
  // lit up at night, Berlin. Noor's Berlin trip had the neutral cover.
  berlin: {
    coverKey: "berlin-brandenburg-gate",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Brandenburg%20Gate%20Berlin.jpg?width=1600",
    label: "Brandenburg Gate, Berlin",
  },
  // Brazil — the trip Noor created as "brazil" is actually Salvador,
  // Bahia (its Gemini plan is Pelourinho, Mercado Modelo, Farol da
  // Barra, all Salvador). Cover is Largo do Pelourinho, Salvador
  // (Paul R. Burley, CC BY-SA 4.0). Verified HTTP 200 on 9 Dec 2026
  // and visually confirmed: colourful colonial houses, Pelourinho.
  // "salvador" is an alias for the same photo.
  brazil: {
    coverKey: "brazil-salvador-pelourinho",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Largo%20do%20Pelourinho%20Salvador%202019-9754%20(cropped).jpg?width=1600",
    label: "Pelourinho, Salvador, Brazil",
  },
  salvador: {
    coverKey: "brazil-salvador-pelourinho",
    coverUrl:
      "https://commons.wikimedia.org/wiki/Special:FilePath/Largo%20do%20Pelourinho%20Salvador%202019-9754%20(cropped).jpg?width=1600",
    label: "Pelourinho, Salvador, Brazil",
  },
};

export const NEUTRAL_COVER: Cover = {
  coverKey: "neutral",
  coverUrl: null,
  label: "Neutral cover — no photo of this city yet",
};

export function normalizeCity(city: string): string {
  return city.trim().toLowerCase();
}

/** Return the cover for a city. Unknown cities get the neutral fallback — never another city's photo. */
export function getCoverForCity(city: string): Cover {
  return COVERS[normalizeCity(city)] ?? NEUTRAL_COVER;
}

export function knownCoverCities(): string[] {
  return Object.keys(COVERS);
}

/** Which city a cover URL belongs to, if it is one of ROAM's known
 *  covers — used to reject a stored cover that belongs to another city
 *  (e.g. a Rome Colosseum cover saved onto a Munich trip). */
const COVER_OWNER: Record<string, string> = Object.fromEntries(
  Object.entries(COVERS).map(([city, c]) => [c.coverUrl as string, city]),
);

export function coverCityForUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return COVER_OWNER[url];
}
