# ROAM API

Collaborative, AI-assisted trip planning. Tagline: *"A little less planning."* / *"A plan, not a reservation."*

Express + TypeScript + Prisma. No external API keys are required to run locally.

## Run

```bash
cd apps/api
cp .env.example .env        # PORT=4000, DATABASE_URL, JWT_SECRET
npm install
npx prisma generate
npx prisma db push          # creates SQLite dev.db (local dev)
npm run seed                # demo data (see below)
npm run dev                 # tsx watch on http://localhost:4000
```

Other scripts: `npm run build` (tsc), `npm start` (node dist/index.js), `npm run typecheck`.

## Database

- **Local dev (default):** SQLite, `DATABASE_URL="file:./dev.db"` in `.env`. `prisma db push` creates it; no server needed.
- **Production:** Postgres. Set `DATABASE_URL="postgresql://user:password@host:5432/roam?schema=public"` and change `provider` in `prisma/schema.prisma` from `"sqlite"` to `"postgresql"`, then run `npx prisma migrate dev` (or `prisma db push`).

### Local dev without Prisma engine

The API runs on a local JSON store (`dev.db.json`, via `src/store.ts`) when the Prisma client is not generated; for production, run `prisma generate && prisma db push` with Postgres and the same schema. No engine binaries are downloaded for local dev — `src/db.ts` tries the generated Prisma client first and falls back to the file-backed store when it cannot be constructed. The store implements the Prisma subset the routes use (findMany/findUnique/findFirst/create/update/updateMany/delete/deleteMany/upsert/count, `where` with `AND`/`OR`, comparisons, `contains`, relation filters like `members: { some: … }`, `include`, and nested `members`/`budget` creates). `/api/health` reports which backend is active as `dbMode` (`"prisma"` or `"local-store"`). Delete `dev.db.json` and re-run `npm run seed` to reset local data.

## Demo login

Seeded user: **noor.fatima@example.com** — password is the demo password shared with the project owner (see seed task handoff); it is intentionally not printed here beyond this note. Sara (`sara@example.com`) is Editor/Partner on the Rome trip.

Seeded data: Rome 14–18 Mar 2027 (€800 total, €740 est, €312 spent, Noor €184 / Sara €128; Day 1 exactly 09:00 Sant'Eustachio, 10:00 Pantheon, 12:30 Roscioli), Lisbon 2–5 May 2027, Kyoto 12–16 Oct 2027, Lahore, Porto 10–20 Dec 2027 (11 days, Relaxed, Food + Architecture, Port wine cellar must-do, no nightlife), 8 saved places with photos, inbox items, 11 reminders, 8 travel buddies.

## API

Base: `http://localhost:4000/api`. Auth: `Authorization: Bearer <token>` (JWT, from register/login). Errors are always `{ error: { message, code?, retryable? } }`.

| Method | Route | Notes |
|---|---|---|
| GET | `/api/health` | `{ status: "ok" }` |
| POST | `/api/auth/register` | name, email, password (bcrypt) |
| POST | `/api/auth/login` | email, password |
| GET | `/api/auth/me` | current user |
| GET/POST | `/api/trips` | list (owned + member), create (cover auto-matched to city) |
| GET/DELETE | `/api/trips/:id` | DELETE removes trip + itinerary/members/comments/reminders |
| POST | `/api/trips/:id/members` | invite (Editor/Viewer, Friend/Partner/Family/TravelBuddy) |
| PATCH/DELETE | `/api/trips/:id/members/:memberId` | change role / remove |
| POST | `/api/trips/:id/cover` | `{ coverKey \| coverUrl }` — cover must match the city |
| GET/POST | `/api/trips/:id/itinerary` | day-by-day timeline entries |
| DELETE | `/api/itinerary/:id` | remove entry (edit = delete + re-add from the Trip page) |
| GET/POST | `/api/places` | saved places (with photos) |
| POST | `/api/places/:id/add-to-itinerary` | `{ tripId, date, time }` — inserts into the timeline |
| GET/PUT | `/api/trips/:id/budget` | total / estimated / spent / per-category / splits |
| GET/POST | `/api/inbox` | Travel Inbox; POST prefills only from known places, otherwise needs-review |
| POST | `/api/inbox/:id/confirm` | creates a Saved Place, marks item saved |
| DELETE | `/api/inbox/:id` | |
| GET/POST | `/api/reminders?tripId=` | |
| PATCH/DELETE | `/api/reminders/:id` | status / dueDate |
| GET | `/api/reminders/export.ics` | iCalendar download |
| GET | `/api/calendar?month=YYYY-MM` | trips + itinerary + reminders in the month |
| GET | `/api/buddies/discovery?destination&dates` | traveller discovery |
| GET | `/api/buddies/:id` | traveller profile |
| POST | `/api/buddies/:id/interested` | creates a *pending* connection request only |
| GET | `/api/connections` | |
| POST | `/api/connections/:id/accept` / `decline` | |
| GET/POST | `/api/messages?with=` | messaging requires an accepted connection |
| POST/GET | `/api/travel-requests` | |
| POST | `/api/bookings/search` | `{ type: stays\|flights, destination, checkIn, checkOut, adults }` — returns prefilled Booking.com + Skyscanner URLs and the saved search. **No fake prices or availability.** |
| GET | `/api/bookings/searches` | |
| POST | `/api/ai/plan` | preference-first AI plan (see below) |
| POST | `/api/ai/trips/:id/plan-with-ai` | same, and saves the plan into the trip's itinerary |
| GET | `/api/mcp/tools` | 12 tools: 8 read, 4 write-with-approval |
| POST | `/api/mcp/run` | `{ tool, args }` — read tools run for real; write tools return `{ status: "needs-approval", proposal }` |
| GET/POST/DELETE | `/api/mcp/connections` | provider ChatGPT \| Claude \| Gemini, scope read-only \| read-write |
| GET | `/api/mcp/activity` | MCP activity log |

## AI plan generator (`src/ai/planGenerator.ts`)

Deterministic and offline — no API key, no network. `generateAiPlan({ destination, startDate, endDate, preferences })` where preferences include `pace` (Relaxed/Balanced/Packed), `interests` (≥2 required), `mustDos`, `avoid`.

- Trips capped at **14 days** (longer → 400).
- Days are chunked into groups of **max 4** and generated in **parallel** (`Promise.all`), so an 11-day trip is 3 small chunks, not one giant call.
- A failed/blank chunk is retried **once** with a leaner plan (fewer entries); if it still fails the route returns **502** `{ error: { code: "AI_PLAN_FAILED", message, retryable: true } }`.
- City knowledge base: Rome, Lisbon, Kyoto, Lahore, Porto + a generic fallback. Covers are city-matched in `src/covers.ts` (Lahore = Badshahi Mosque, Porto = Dom Luís I Bridge, Rome = Colosseum, Lisbon = Tram 28, Kyoto = Fushimi Inari torii gates; unknown cities get a neutral cover, never another city's photo).
- Preferences are respected: Relaxed = 10:00 starts, 2–3 entries/day; Packed = 08:00 starts, 4–5 entries; must-dos are included; `avoid` entries (e.g. nightlife) are excluded; a food interest adds food stops.

## Covers (`src/covers.ts`)

`getCoverForCity(city)` returns `{ coverKey, coverUrl, label }`. All URLs are Wikimedia Commons `Special:FilePath` links verified to return HTTP 200 on 8 Dec 2026. Unknown cities return the neutral fallback (`coverUrl: null`).
