# ROAM — A little less planning.

**ROAM** is a collaborative, AI-assisted trip-planning web app. *"A plan, not a reservation."*

ROAM is a travel planner first. Travel Buddies (solo travel) is only one aspect of it.

## What it does

- **Day-by-day planning** — the main trip view: day pills/cards for each trip day, a vertical hour-by-hour timeline (time, duration, walk segments, cost). Add / edit / delete itinerary entries.
- **Trip Workspace** — invite friends / partner by name (Friend / Partner / Family / Travel buddy) as **Editor** (view + edit) or **Viewer** (view only). Roles switchable, members removable. Sara is Editor / Partner on the Rome trip.
- **Preference-first AI** — adding a new city: Step 1 where & when → Step 2 ROAM AI asks your preferences FIRST (pace, interests, budget/day, style, mornings, food, must-dos, things to avoid) → Step 3 AI suggests places + builds a day-by-day hourly itinerary for review / edit / regenerate, then Create. Long trips are generated in parallel chunks of max 4 days each, up to 14 days, with one retry per failed chunk and a clear error panel with "Try AI again" instead of silently failing. No external AI API key is needed to run locally — the generator is deterministic and offline.
- **Trip covers match the city** — Lahore = Badshahi Mosque, Porto = Dom Luís I bridge / Ribeira, Rome = Colosseum, Lisbon = tram, Kyoto = torii gates. Never a generic / wrong-city photo. Change cover photo: ROAM photo of that city, your own upload, or a labelled neutral cover.
- **Saved Places** — photos for each place, **Add to itinerary** with a day/time picker that actually inserts into the timeline.
- **Budget** — Rome: €800 total, €740 estimated, €312 spent, Noor €184 / Sara €128, with donut + bar graphics.
- **Travel Inbox** — simple 1-2-3: 1 Drop it in (paste an Instagram / TikTok / Maps link, write a note, upload a screenshot) → 2 Check it (editable draft; nothing becomes a Saved Place until you confirm) → 3 Save it.
- **Local transport, local activities (votable), local connections** inside each trip.
- **Bookings** — Stays via Booking.com + Flights via Skyscanner. Search is prefilled from the trip; ROAM saves the search and links out to the provider. **Live prices and payment happen on Booking.com / Skyscanner — ROAM never invents prices.** No partner API keys required.
- **Reminders & Calendar** — Reminders grouped Overdue / Today & tomorrow / This week / Later / Done, lead times, postpone, `.ics` export + Google Calendar link; Calendar month view with trip bars, day plans and reminders.
- **Travel Buddies** — Discovery (search / filters / compatibility %), Traveller Profile, Create Travel Request (4 steps), Search Results, My Connections (accept / decline — mutual only), Messages, Shared Planning, Profile Setup, Safety & Privacy. **Not a dating app. AI never connects or messages anyone without your approval.**
- **MCP Integrations** — ChatGPT / Claude / Gemini cards, Connect / Disconnect, Read only vs Read + write-with-approval, server `https://mcp.roam.app/v1`, 12 tools (8 read, 4 write-with-approval), Try-a-tool tester, activity log. Booking, payments, messaging and buddy connections are never exposed via MCP.
- **Delete trip** — on trip cards and in Trip settings (Danger zone), with confirmation: *"Delete this trip? This will remove its itinerary, saved places, budget, reminders and workspace — this can't be undone."*

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 14 (App Router, TypeScript) + Tailwind CSS — `apps/web/` |
| Backend | Node.js (TypeScript, Express) + Prisma — `apps/api/` |
| Database | Postgres via Prisma in production; SQLite file (`file:./dev.db`) for local dev, plus a built-in local JSON store fallback when the Prisma engine is unavailable (see `apps/api/README.md`) |
| Shared types | `packages/shared/` (`@roam/shared`) |

## Quick start

```bash
# 1. Install everything (from the repo root)
npm install

# 2. API — copy env, set up the DB, seed demo data
cd apps/api
cp .env.example .env
# Production / Postgres: set DATABASE_URL to your Postgres URL, then:
#   npx prisma generate && npx prisma db push
# Local dev (no Prisma engine needed): the API runs on its built-in local store.
npm run seed
npm run dev        # http://localhost:4000  (health: GET /api/health)

# 3. Web — in a second terminal
cd apps/web
cp .env.example .env   # NEXT_PUBLIC_API_URL=http://localhost:4000/api
npm run dev        # http://localhost:3000
```

Demo login: `noor.fatima@example.com` — the demo password is in `apps/api/README.md` / the seed script notes (local demo only; change it before any real deployment).

Seeded trips: Rome 14–18 Mar 2027 (Noor & Sara, €800), Lisbon 2–5 May 2027, Kyoto 12–16 Oct 2027, Lahore, Porto 10–20 Dec 2027 (11 days).

## Deploy

Target architecture: **Vercel (frontend) + Render (API) + Neon (Postgres)** — all free tiers. Full step-by-step checklist: [DEPLOY.md](DEPLOY.md).

**Status: prepared, not live yet** — the repo is ready for deployment, but there is no live URL: it needs Noor's GitHub / Vercel / Render / Neon accounts, a GitHub remote + push, and the API-side files (`render.yaml`, `apps/api/Dockerfile`, `apps/api/prisma/schema.postgres.prisma`) to be in place. See "Remaining blockers" in [DEPLOY.md](DEPLOY.md).

## Repo layout

```
roam/
  apps/web/        Next.js frontend (pages, components, lib/api.ts, lib/data.ts fallback)
  apps/api/        Express API (src/, prisma/schema.prisma, prisma/seed.ts)
  packages/shared/ Shared TypeScript types (@roam/shared)
  README.md        This file
  BUILD_NOTES.md   What works, what is stubbed, how it was verified
```

## Scripts (root)

```bash
npm run dev    # API + web together (concurrently)
npm run build  # shared -> api -> web
npm run seed   # seed the API database / local store
```

## Status

- **All frontend pages are live-wired to the API** (Inbox, Saved Places, Budget, Bookings, Reminders, Calendar, Travel Buddies, Connections, Messages, Integrations, Settings, plus My Trips / Trip Workspace / Create Trip). They load live data with seed fallback only if the API is unreachable, and actions persist through the API. Verified live 8 Dec 2026 — see [BUILD_NOTES.md](BUILD_NOTES.md).
- **Git:** local repo in `~/workspace/roam/` (branch `main`, no remote, nothing pushed). `.gitignore` covers `node_modules`, `.next`, `dist`, `.env`, `dev.db.json`.
- **Database:** Postgres via Prisma is the production model, but `prisma generate` cannot download engine binaries in this VM (ECONNRESET). Local dev runs on the built-in JSON store; for production run `npx prisma generate && npx prisma db push` with a Postgres `DATABASE_URL`.

## What is stubbed / not live yet

See [BUILD_NOTES.md](BUILD_NOTES.md) — in short: Booking.com / Skyscanner live inventory + checkout (link-out only, no partner API), full Instagram link scraping (honest prefill only), live Google Calendar sync (`.ics` export instead), and real external AI model calls (local deterministic generator instead — no key needed). The five missing backend endpoints found while wiring are now done and live-verified (8 Dec 2026): `PATCH /auth/me`, `PATCH /auth/me/notifications`, `POST/DELETE /trips/:id/budget/expenses`, report/block (`POST /buddies/:id/report|block|unblock`, `GET /buddies/blocked`), and two-way `GET /connections` (incoming + outgoing, accept/decline on incoming only).
