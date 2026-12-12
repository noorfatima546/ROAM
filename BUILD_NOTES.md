# ROAM — Build notes (real codebase, 8 Dec 2026)

Noor approved starting the real frontend + backend after the AI fix was confirmed ("i think it is fixed now lets start front end nd back end").

## What was built

Monorepo in `~/workspace/roam/` — npm workspaces: `apps/web` (Next.js 14 App Router + Tailwind), `apps/api` (Node/Express/TypeScript + Prisma), `packages/shared` (`@roam/shared` types).

Design: background `#F7F8FA`, navy `#172B4D` (sparingly, mainly primary buttons), accent `#5478A5`, text `#667085`, Inter (system-ui fallback, no build-time font fetch), white cards 16–20px radius with soft shadows, pill tags/buttons. Sidebar 240px: PLAN — Overview, My Trips, Travel Inbox, Saved Places, Budget, Bookings, Reminders, Calendar, Integrations; CONNECT — Travel Buddies, My Connections, Messages; bottom Settings + Noor's profile.

## What works (verified)

- **API builds + seeds + runs locally with no external keys.** `cd apps/api && npm run build` (tsc exit 0), `npm run seed` (exit 0, idempotent), `npm run start` on port 4000.
- **Auth:** register/login with bcrypt + JWT; demo login `noor.fatima@example.com` / `roam-demo-123` (local demo only).
- **Trips CRUD + Delete with confirmation** — delete cascades itinerary/members/comments/reminders/budget; verified create → add entry → delete → GET 404.
- **Day-by-day planning** — Rome Day 1 exactly 09:00 Sant'Eustachio Il Caffè, 10:00 Pantheon, 12:30 Roscioli Salumeria; add/edit/delete entries.
- **AI plan generation (the bug Noor reported)** — preference-first Create Trip (Step 1 where & when → Step 2 preferences FIRST, min 2 interests → Step 3 review/edit/regenerate → Create). Generation chunks in parallel, max 4 days per chunk, up to 14 days, one retry per failed/blank chunk, clear `AI_PLAN_FAILED` error with "Try AI again". **Verified live:** Porto 10–20 Dec 2027 → 11 days × 3 entries/day, Port wine cellar present, 0 nightlife entries; Lahore 10–13 Feb 2027 → 4 days starting "Badshahi Mosque at opening". The generator is deterministic and offline — no AI API key needed.
- **City-matched covers** — Lahore = Badshahi Mosque (Wikimedia Commons, HTTP 200 verified), Porto = Dom Luís I bridge/Ribeira, Rome = Colosseum, Lisbon = tram, Kyoto = torii gates. Never another city's photo; unknown cities get a labelled neutral cover. Change-cover option (ROAM photo / upload / neutral). Verified: a created Lahore trip got coverKey `lahore-badshahi-mosque`.
- **Saved Places** — 8 places with photos; Add to itinerary with day/time picker inserts into the timeline (verified via API).
- **Budget** — Rome €800 total / €740 est / €312 spent / Noor €184 / Sara €128, donut + bars.
- **Travel Inbox 1-2-3** — Drop it in → Check it → Save it; nothing becomes a Saved Place until confirmed.
- **Local transport / votable activities / local connections** inside each trip.
- **Bookings** — POST `/bookings/search` returns prefilled Booking.com + Skyscanner URLs (verified for Rome stays and Lahore flights). No fake prices.
- **Reminders & Calendar** — 11 seeded reminders, grouped views, `.ics` export; Calendar month view with trip bars + reminders.
- **Travel Buddies (9 screens)** — Discovery, Profile, Create Travel Request (4 steps), Search Results, My Connections (mutual accept/decline only), Messages, Shared Planning, Profile Setup, Safety & Privacy. AI never connects/messages without approval.
- **MCP Integrations** — ChatGPT / Claude / Gemini connect/disconnect, Read only vs Read+write-with-approval, server `https://mcp.roam.app/v1`, 12 tools (8 read, 4 write-with-approval), Try-a-tool tester, activity log. Booking/payments/messaging/buddy connections are never exposed via MCP. Verified: `GET /mcp/tools` returns 12 tools.
- **Frontend builds** — `npm run build` (Next) exit 0, 19/19 pages; `npx tsc --noEmit` exit 0. Root `npm run build` (shared → api → web) exit 0.
- **Frontend ↔ API wiring (live — all pages)** — `apps/web/lib/api.ts` matches the backend contract (wrapped `{ trips }`/`{ trip }`/`{ entries }` envelopes, correct endpoints). Every page now loads live data with seed fallback only if the API is unreachable (with a visible "showing saved data" note), and every action persists through the API: My Trips list (loads live trips, deletes via API), Trip Workspace (loads live trip + itinerary, add/delete entries via API, delete trip via API), Create Trip (fixed `POST /ai/plan` payload shape, persists trip + itinerary entries, navigates to the new trip), Inbox (add / confirm-with-edits / discard), Saved Places (add place, Add to itinerary with day/time picker), Budget (per-trip load; Add expense via `PUT /trips/:id/budget`), Bookings (search + saved searches), Reminders (create / done / delete / postpone, `.ics` export), Calendar (month view from live trips + itinerary + reminders), Travel Buddies (Discovery search, Profile, 4-step Create Travel Request, Search Results, Connections accept/decline), Messages (send, only to accepted connections), Integrations (MCP connect/disconnect, Try-a-tool, activity log), Settings (live profile via `GET /auth/me`). Demo auto-login (`ensureDemoSession`) signs in as the seeded demo user when no token is stored.
- **Live-wiring verification (8 Dec 2026, after wiring)** — root `npm run build` exit 0, web 19/19 pages, `tsc` clean. Against the live API as `noor.fatima@example.com`: Inbox add of an Instagram Roscioli link prefilled correctly and Confirm created the Saved Place; Places Add-to-itinerary put Pantheon on Rome Day 2 at 09:00; Budget PUT moved Rome spent 312 → 322 (then restored to 312); Reminder create → PATCH done; Buddy interest → accept → message send (to Sarah) all worked; MCP `list_trips` returned live trips including Lahore with coverKey `lahore-badshahi-mosque`; Calendar `?month=2027-03` returned Rome + reminders; Bookings search returned prefilled Booking.com + Skyscanner URLs. All test rows were removed afterwards and the seed re-run: trips 5, reminders 11, inbox 4, places 8, Rome budget €312, Sarah messages 2, Rome Day 1 09:00 / 10:00 / 12:30 intact.
- **Git** — local repo initialised in `~/workspace/roam/` (branch `main`, initial commit `c8d6fb3`, 68 files; wiring work committed as a second commit). `.gitignore` covers `node_modules`, `.next`, `dist`, `.env`, `dev.db.json` — no secrets committed. No remote configured, nothing pushed.
- **Missing endpoints added (8 Dec 2026, Noor approved)** — all five gaps from the previous section are now real endpoints, with matching Prisma schema + JSON-store support + shared types + frontend wiring:
  - `PATCH /auth/me` — name, home city, currency, language, travelStyle, pace, interests, budgetPerDay, bio, avatarUrl; email change to another user's email → 409. New `User` fields: `travelStyle`, `pace`, `interests` (JSON), `budgetPerDay`, `bio`, `avatarUrl`, `notifications` (JSON). Settings page is now editable with saved feedback.
  - `POST /trips/:id/budget/expenses` + `DELETE /trips/:id/budget/expenses/:expenseId` — new `BudgetExpense` model (label, amount > 0, category Stay|Food|Transport|Sights|Other, payer, date?, note?); creates/deletes adjust `Budget.spent` and `perCategory`; `GET /trips/:id/budget` now returns `{budget, expenses}`. Budget page uses POST (PUT workaround removed) with per-expense delete.
  - Report/block — `POST /buddies/:id/report` (→ 201 `{report}`, status `pending-review`, profile never auto-deleted), `POST /buddies/:id/block` (idempotent), `POST /buddies/:id/unblock`, `GET /buddies/blocked`. Blocked travellers are hidden from Discovery and return 403 on interest / message / accept-decline. Traveller Profile page has a real report form, Block/Unblock, and a Blocked travellers list with Unblock. (There is no separate Safety & Privacy page — that UI lives on the Traveller Profile page.)
  - `PATCH /auth/me/notifications` — emailReminders, push, reminderLeadTime (`same-day` | `1-day` | `3-days` | `1-week`), tripUpdates, buddyMessages, weeklyDigest; partial merge, returns `{user, notifications}`. Settings notifications section wired to it. Defaults for a user with no stored prefs: all on, lead time `1-day`.
  - `GET /connections` fixed — returns both directions, newest first, with `direction: incoming|outgoing` and serialised traveller. Incoming is modelled with `fromTravellerId`/`toUserId` on `Connection` (seeded: Tom → Noor, pending, alongside outgoing Sarah accepted and Marco pending). Accept/decline act only on incoming pending requests (outgoing → 404); messaging works with an accepted connection in either direction, still 403 to blocked travellers. My Connections page now has Incoming / Outgoing sections, Accept/Decline only on incoming pending.
- **Missing-endpoints live verification (8 Dec 2026)** — root `npm run build` exit 0, web 19/19 pages, `tsc` clean. Against the live API as `noor.fatima@example.com`: PATCH /auth/me set travelStyle Relaxed / pace Slow mornings / interests Food+Architecture / budgetPerDay 80 / bio (returned in full user); email change to sara@example.com → 409; expense POST €10 Food moved Rome spent €312 → €322, DELETE returned it to €312; report on Tom → 201 `pending-review`; block Tom → Tom absent from Discovery and message → 403, blocked list showed Tom, unblock → `{blocked:false}`; notifications PATCH set emailReminders false / lead `3-days`; GET /connections showed incoming pending Tom, outgoing pending Marco, outgoing accepted Sarah; accept incoming Tom → accepted, message to Tom → 201, accept on outgoing Marco → 404. All test rows removed afterwards and the seed re-run: 5 trips, Rome budget €312, 0 expenses, 0 reports, 0 blocks, 11 reminders, 4 inbox, 8 places, 2 Sarah messages, Rome Day 1 09:00 / 10:00 / 12:30 intact, Tom incoming pending restored. Note: the first seed run's Tom connection was lost because the API process running at the time held stale in-memory store data and overwrote `dev.db.json` on its next save — always stop the API before re-seeding, then restart it.

## What is stubbed / not live yet

- **Booking.com / Skyscanner live inventory + checkout** — link-out only (prefilled search URLs). Needs partner/affiliate API access; ROAM never invents prices.
- **Full Instagram link scraping** — Inbox prefill is honest: known places get real details, unknown links get a best guess from the link's own words with blanks to complete; screenshots need manual details.
- **Live Google Calendar sync** — `.ics` export + Google Calendar link instead; no live sync.
- **External AI model calls** — the plan generator is a deterministic offline knowledge-base generator (Rome/Lisbon/Kyoto/Lahore/Porto + generic fallback), not a hosted LLM. It respects pace/interests/must-dos/avoid and the 4-day chunking rule, but it is not ChatGPT/Claude/Gemini itself. The MCP page is the bridge for those assistants.
- **Prisma engine (local dev only)** — `prisma generate` / `prisma db push` cannot download engine binaries in this VM (ECONNRESET from `binaries.prisma.sh`). The API therefore runs locally on a built-in JSON store (`apps/api/src/store.ts`, `apps/api/dev.db.json`, Node built-ins only) when the generated Prisma client is absent; `src/db.ts` dynamically loads the real Prisma client if it exists. **The Prisma schema (`prisma/schema.prisma`) is unchanged and is the production model** — for production Postgres, run `npx prisma generate && npx prisma db push`. The local store is single-process JSON: no concurrent-write safety, no real Postgres semantics.
- **Missing backend endpoints** — none of the five gaps found while wiring remain: profile update, dedicated add-expense, report/block, notification preferences, and two-way connections are all implemented and live-verified (see "Missing endpoints added" above). `PUT /trips/:id/budget` still exists for whole-budget updates.
- **Local JSON store** — single-process JSON (`apps/api/dev.db.json`): no concurrent-write safety, no real Postgres semantics. `apps/api/.env` holds a dev-only JWT secret — change it before any real deployment. Git repo is local only (no remote, nothing pushed).

## Deployment prep (8 Dec 2026)

Prepared for production deployment (Vercel + Render + Neon), not yet live — see [DEPLOY.md](DEPLOY.md) for the full checklist:
- `apps/web/vercel.json` — `{"framework":"nextjs"}`; Vercel project Root Directory is `apps/web`. No `vercel.json` at the repo root (it would conflict).
- `apps/web/.env.example` and root `.env.example` — placeholders only; `NEXT_PUBLIC_API_URL` must be the Render API URL + `/api` in Vercel.
- `scripts/generate-jwt-secret.mjs` — `node scripts/generate-jwt-secret.mjs` prints a 64-char hex secret to paste as `JWT_SECRET` in Render.
- Web build verified: `npm run build` in `apps/web` exit 0, 19/19 pages.
- No hardcoded `localhost:4000` API base outside the local-dev fallback in `apps/web/lib/api.ts`.
- **Prisma-blocked status:** `prisma generate` cannot download engine binaries in this VM (ECONNRESET), so the Postgres schema has not been validated here — first real validation happens on Render/Neon.
- **Remaining blockers:** Noor's GitHub/Vercel/Render/Neon accounts; GitHub remote + push (repo still local-only, branch `main`); API-side files (`render.yaml`, `apps/api/Dockerfile`, `apps/api/prisma/schema.postgres.prisma`, `prisma:generate:postgres` / `prisma:push:postgres` scripts) landed in the repo during prep and were verified present — see DEPLOY.md; no change-password endpoint in the API, so the demo password cannot be changed from the app — register a real account before sharing the live link.
- **Render Free fix (9 Dec 2026):** Render rejected the first `render.yaml` — `preDeployCommand` is **not supported on the Free plan**. Fixed: `preDeployCommand` removed entirely. `buildCommand` is now `npm install --include=dev && npx prisma generate --schema prisma/schema.postgres.prisma && npm run build`; `startCommand` is `sh start-prod.sh` (`apps/api/start-prod.sh`, executable), which — only when `DATABASE_URL` is a Postgres URL — runs `prisma db push` + the idempotent seed, then `exec node dist/index.js`. Local dev is unaffected (`npm run dev`, JSON store, never this script). Also fixed the same day: Noor's GitHub repo `https://github.com/noorfatima546/ROAM` contained **only `render.yaml`** (single-file web upload) — Render cannot build from that. DEPLOY.md now has a "push the FULL repo" section with the exact commands (`git remote add origin https://github.com/noorfatima546/ROAM.git`, then `git push -u origin main`); that push replaces the single-file upload. No push was made from here — Noor must run it herself (no GitHub credentials here).

## Dependency upgrade (9 Dec 2026)

- **Next.js 14.2.18 → 14.2.35** (exact pin in `apps/web/package.json`, lockfile updated; `next` 14.2.35, `@next/swc-*` 14.2.33 as pinned by Next 14.2.35 itself, `@next/env` 14.2.35). Latest patched 14.2.x per npm dist-tag `next-14`. Fixes the Dec 11 2025 RSC issues (CVE-2025-55183 source-code exposure, CVE-2025-55184 / CVE-2025-67779 DoS) and, since 14.2.18 predates 14.2.25, the middleware auth bypass CVE-2025-29927. The old lockfile flagged 14.2.18 as deprecated for the Dec 11 2025 security update. Note: 14.x is unsupported for the Oct/Nov 2026 RCE fixes (those shipped only on 15.5/16.x) — a move to Next 15/16 is a separate, breaking decision, not done here. `npm audit` could not run in this VM (registry policy blocks the audit POST endpoint, 403 `policy_denied`); no npm config warning was reproduced in `npm install` or `npm run build` (no `.npmrc` exists). Verified: root `npm run build` exit 0, web 19/19 pages, API `tsc` clean, `GET /health` ok.

## Lahore-shows-Italy fix + AI failure diagnosis (9 Dec 2026)

**Bug reported live:** opening Lahore showed an Italy itinerary, and AI was still not working on the live site.

**Root causes (frontend only — the backend was correct):**
- Trip Workspace (`apps/web/app/trips/[id]/page.tsx`) defaulted to `TRIPS[0]` (Rome) for any id that didn't match a seed id — live trip ids are cuid() strings, so every live trip fell back to Rome — and `ITINERARY[seedTrip.id] || ITINERARY.rome` fell back to Rome's entries because `ITINERARY` had no `lahore`/`porto` keys. The API-failure `catch` swallowed the error silently, so an unreachable API left the user on Rome's plan with no warning. Rome-only sections (Sara as Editor, Metro A/B + Leonardo Express, Trastevere votes, Elena Petrova) were hardcoded for every trip.
- Create Trip (`apps/web/app/trips/new/page.tsx`) defaulted must-dos to "Pantheon, Colosseum" and, on AI failure, substituted a hardcoded Rome plan (Pantheon / Sant'Eustachio / Roscioli, 09:00/10:00/12:30) that the Create button then **saved** into the new trip — so a new Lahore trip literally got an Italy itinerary persisted.
- Create Trip also ignored the result of `ensureDemoSession()`: if the demo login failed live, `generateAiPlan` ran unauthenticated and `/ai/plan` always 401'd ("Missing auth token"), which used to trigger the Rome fallback above. All other pages already checked that return value; only Create Trip didn't.

**Fix:**
- `apps/web/lib/data.ts`: added correct `lahore` (Badshahi Mosque 09:00, Lahore Fort 11:00, Food Street 17:30; Wazir Khan 11 Feb 09:00; Shalimar Gardens 12 Feb 10:00, matching the backend seed) and `porto` (Dom Luís I Bridge, Port wine cellar, Ribeira, Livraria Lello) itineraries.
- Trip page: seed fallback only when the URL id actually matches a seed trip id; initial state is loading/empty, never Rome. Live-trip API failure now shows a clear "Couldn't load this trip — API unreachable, try again" state (or a warning banner when showing a matched seed trip's own plan). People/votes/comments/transport/connections are city-matched (Sara only on Rome; Lahore transport, votes and connections are Lahore's, or an honest empty state).
- Create Trip: must-dos default is empty with a city-aware hint (Lahore → Badshahi Mosque). On AI failure there is **no** fallback plan — error + "Try AI again" stays on preferences, plus a "Create an empty trip instead" option. `ensureDemoSession()` failure now throws a clear message (Render free tier asleep ~50s, or demo account not seeded live) instead of calling AI unauthenticated.
- Budget page: only the two Rome example placeholders ("Lunch near the Pantheon") made generic; its budget data was already per-selected-trip, so no Rome-data leak there. Calendar seed already used `ITINERARY[t.id] || []` and now picks up the new Lahore/Porto keys automatically.

**Verification:** root `npm run build` exit 0, web 19/19 pages, API `tsc` clean. Local API: `POST /ai/plan` Lahore → 4 days, first entry Badshahi Mosque, zero Rome/Italy places; generic city (Marrakech) → 3-day city-neutral plan, zero Rome places; `POST /ai/trips/:id/plan-with-ai` Lahore → Lahore plan, first entries Badshahi Mosque / Lahore Fort / Food Street; unauthenticated `/ai/plan` → 401 "Missing auth token" (the live failure mode). Local seed re-run after testing so dev.db.json is back to the 5-entry Lahore seed.

**Live AI diagnosis (not a code bug — needs Noor to check on Render/Vercel):** the backend AI generator works locally for Lahore and generic cities. Most likely live causes, in order: (1) Render free tier asleep — first request after ~15 min idle takes ~50s to wake, and the frontend's demo-login/AI fetch can time out or fail during that window; (2) demo login failing on the live DB — if the Render start script's seed didn't run (e.g. Prisma generate/push failed), `noor.fatima@example.com` doesn't exist in Neon, so every AI call 401s; (3) `NEXT_PUBLIC_API_URL` baked at Vercel build time pointing at localhost or a wrong/old Render URL (changing it requires a Vercel redeploy); (4) `CORS_ORIGIN` on Render not exactly matching the Vercel URL (no trailing slash, no `/api`) — browser blocks the AI call even though `/health` works. Also: the shared live URL `https://roam-pyeg-pzfvj79oa-roam-234a.vercel.app` returns Vercel "Protected Deployment" to anonymous visitors — Deployment Protection is on, so the site can't be opened or verified without a Vercel login, and that link can't be shared publicly; use the production domain or turn Deployment Protection off for production in Vercel Settings. Protection itself does **not** break AI calls (they go straight to Render), but it does block live verification. To diagnose further Noor should send: the Vercel URL, the Render API URL, and the exact error text shown in the red error box when AI fails.

**If a Lahore trip was already created live with Rome entries saved:** delete that trip (trip card ⋯ menu or Trip settings → Danger zone) and recreate it — or open it and use "Plan with ROAM AI" to replace the AI-suggested entries. The saved Rome entries are data, not code, so the fix alone won't rewrite them.

## Figma-style design pass (9 Dec 2026)

Noor: "the style is bold again i need figma like design". One type system in `apps/web/app/globals.css`: base body text is now muted #667085 at 15px (was dark navy #172B4D everywhere); headings are navy #172B4D, semibold (600), never bold — `.page-title` 30px, `.section-title` 20px, `.card-title` 16px, base h1/h2/h3/h4 + `strong`/`b` capped at 600. All 33 `font-bold` uses removed (grep-verified, 0 left in app/components); every page h1 is now `.page-title`, section h2s `.section-title`, card h2s `.card-title`; body copy unified to `text-roam-muted` (was mixed `text-slate-600` / `text-roam-muted`); Sidebar wordmark semibold, inactive links muted, active item still soft blue #EEF2F7 + navy. Budget/overview numbers are semibold navy. No layout, feature, data, route or copy changes; colours unchanged (#F7F8FA / #172B4D / #667085 / #5478A5). Verified: root build exit 0, web 19/19 pages, compiled CSS contains 0 `font-weight:700`, production server returned 200 with `page-title` on / and /trips. One deliberate exception: the red "Couldn't load this trip" h1 stays `text-2xl font-semibold text-red-800` (semibold, not bold) so it keeps its error colour.

## B2C launch audit + Phase 1 auth fixes (9 Dec 2026)

Noor: forget B2B, focus on B2C first. Full audit of the repo + live services, then the decision-independent fixes. No B2B, no payments, no in-app booking checkout, no real LLM — those decisions are still pending with Noor.

### Live state verified 9 Dec 2026 (01:22–01:25 UTC, by curl)
- **Vercel is PUBLIC now:** `GET https://roam-pyeg-pzfvj79oa-roam-234a.vercel.app/` returns HTTP 200 with the real ROAM app HTML and zero Vercel-login/SSO markers. Earlier the same URL returned the Vercel "Protected Deployment" login page, so Deployment Protection was on then and is off now (or the earlier check hit a protected preview). Noor should still confirm in Vercel: Project → Settings → Deployment Protection → Vercel Authentication Off for production, then redeploy if she changes it. Nothing in the repo depends on protection being on.
- **Render API is on the WRONG database — critical blocker:** `GET https://roam-api-cng6.onrender.com/health` and `/api/health` both return `{"status":"ok","service":"roam-api","dbMode":"local-store"}`. `dbMode` is decided in `apps/api/src/db.ts`: Postgres is used ONLY when `DATABASE_URL` starts with `postgres://` or `postgresql://`; anything else falls back to the file-backed JSON store (`apps/api/dev.db.json` inside the container). On Render Free the container filesystem is ephemeral, so **every restart/redeploy wipes ALL live data — real users' accounts and trips included — and the next start re-seeds only the demo data**. The API also never runs `prisma db push` in this mode (`start-prod.sh` skips DB setup unless `DATABASE_URL` is Postgres), so the Neon tables may not even exist yet.
  - **Fix (Noor, Render dashboard — no code change):** in Neon, copy the **pooled** connection string (`postgresql://<user>:<password>@<host>/<db>?sslmode=require`); in Render → `roam-api` → Environment, set `DATABASE_URL` to it, save, and wait for redeploy. Then verify `GET /health` returns `dbMode":"prisma"`. Also confirm `CORS_ORIGIN` is exactly the Vercel origin (`https://roam-pyeg-pzfvj79oa-roam-234a.vercel.app`, no trailing slash, no `/api`) and `JWT_SECRET` is set (Render `generateValue: true` in `render.yaml` covers it). Do NOT launch B2C until `/health` says `prisma` — until then every account created live can vanish on the next Render sleep/wake cycle.
  - Note the seed runs on every API start in Postgres mode: it only upserts Noor/Sara and Noor's 5 demo trips, so real users' data is untouched — but it DOES reset the demo trips/budgets to the known state each start, and re-creates the demo user if deleted. Before launch, change the demo password (see below) and consider disabling the demo seed in production (needs a `SEED_DEMO=false` flag — not built yet).
- **Render Free sleeps:** ~15 min idle → first request takes ~50 s to wake. Verified live: `/health` answered in ~2 s this time (warm), but cold starts will time out some frontend fetches. No code fix; upgrade to paid Render or accept the delay (the app shows "showing saved data" fallbacks meanwhile).
- **`NEXT_PUBLIC_API_URL` is baked at Vercel build time.** If it still points at `localhost:4000` or an old Render URL, the live site's API calls fail in the browser and every page silently shows seed data. After any change, redeploy in Vercel (Deployments → Redeploy). The live site currently loads, but whether its API calls reach `roam-api-cng6.onrender.com` still needs a logged-in browser check (the demo auto-login is now localhost-gated — see below).

### B2C launch checklist (prioritised)
**Must-have before real users:**
- [ ] **Render on Postgres** — `DATABASE_URL` = pooled Neon string (above); verify `/health` → `dbMode":"prisma"`. BLOCKED on Noor (Render dashboard). Without this, launch is unsafe.
- [x] **Change password** — done in Phase 1 (below).
- [x] **Sign-in / sign-up UI** — done in Phase 1: `/login` (was missing entirely; every page auto-logged visitors in as the demo user). Pages still fall back to seed data when signed out — see should-have.
- [x] **Demo auto-login gated to localhost** — done in Phase 1: `ensureDemoSession()` no longer signs production visitors in as Noor.
- [ ] **Demo account secured** — change the demo password via Settings → Password & security (the password `roam-demo-123` is public in this repo's docs) or delete/disable the demo account before sharing the link. Needs Noor (1 minute in the app). The seed never resets passwords, so the change survives re-seeds.
- [ ] **Email provider for password reset** — BLOCKED on Noor's choice (Resend / SendGrid / other). The token machinery is built (below) but no email can be sent until a provider + sender domain + API key are configured. Then one small send step in `POST /auth/forgot-password` (marked TODO in `auth.ts`).
- [ ] **Terms of Service + Privacy Policy pages** — none exist (no terms/privacy anywhere in the app). Needed before collecting real users' data (esp. Travel Buddies messaging + location-ish profile data). Legal copy is Noor's decision; the pages are a small build once copy exists.
- [ ] **Verify the live checklist end-to-end in a browser** — 5 trips, Rome Day 1 09:00/10:00/12:30, Lahore cover = Badshahi Mosque, Porto AI plan, AI plan for a new city, login as a new real account (not demo). Blocked on the Postgres fix + a browser session.
**Should-have (soon after launch):**
- [ ] **Auth-gate the app pages** — signed-out visitors currently see Noor's seed trips as "saved data" instead of being asked to sign in. Next step: redirect to `/login` when no token and the API is reachable; keep seed fallback only for API-down. Also move auth pages (`/login`, `/forgot-password`, `/reset-password`) into a route group without the sidebar.
- [ ] **Account deletion** (`DELETE /auth/me`, GDPR erasure) — not built; no endpoint exists.
- [ ] **Email verification on sign-up** — none; anyone can register with any email. Needs the same email provider as reset.
- [ ] **Session revocation on password change** — JWTs are stateless 30-day tokens; changing a password does not log out other sessions. Needs token versioning (`tokenVersion` on User, checked in `authMiddleware`).
- [ ] **Mobile layout** — sidebar is fixed 240px with `ml-[240px]` on main; no responsive/mobile nav. Works on desktop 1440px; phones get a cramped layout.
- [ ] **Rate limiting beyond auth** — Phase 1 added a small in-memory limiter to login/forgot/reset only (resets on process restart). API-wide limiting / WAF still missing.
**Later (needs Noor's decisions — NOT built):**
- [ ] **Real LLM for AI planning** — current planner is a deterministic offline knowledge base for Rome / Lisbon / Kyoto / Lahore / Porto (+ generic fallback: city-neutral "old town / main square / riverside" plan for any other city, honest but thin). A real LLM needs a provider + key (OpenAI / Anthropic / Gemini), a cost model, a prompt that keeps the preference-first flow + 4-day chunking, and the offline generator kept as fallback.
- [ ] **In-app booking / payments** — current Bookings is prefilled Booking.com + Skyscanner link-out with no live prices (honest, no fake data). In-app booking needs partner/affiliate API access (Booking.com Connectivity / Skyscanner API — no connector exists, both need commercial approval) and a payments decision (free vs paid plans, Stripe etc.). No booking or payment code was touched.
- [ ] **Live calendar sync** — `.ics` export + Google Calendar link only; no Google/Apple sync. Needs OAuth + provider choice.
- [ ] **Real Instagram scraping for Travel Inbox** — honest prefill for 8 known places only; unknown links get blanks to complete. Real scraping needs a provider (Instagram API / scraping service) + ToS check.
- [ ] **B2B** — explicitly out of scope for this phase.

### Phase 1 — what was built (9 Dec 2026)
- **Change password:** `PATCH /auth/me/password` (`apps/api/src/auth.ts`) — auth required, current-password check (wrong → 401), new password min 8, rejects same-as-current, invalidates outstanding reset tokens. Wired into Settings → new "Password & security" card, plus a Sign out button there. Existing JWTs stay valid until expiry (documented limitation).
- **Forgot / reset password (token machinery, no fake email):** `PasswordResetToken` model added to `prisma/schema.prisma` + `schema.postgres.prisma` (hash-only storage, 1h expiry, single-use, cascade on user delete) and to the local JSON store (`src/store.ts` MODELS). `POST /auth/forgot-password` always returns the same generic message (no account enumeration), creates a SHA-256-hashed single-use token for existing users, and **sends nothing** — no email provider is configured, and the code says so (TODO marks the exact send step). `POST /auth/reset-password` verifies hash + expiry + unused, sets the new password, marks the token used. Frontend: `/forgot-password` (honest amber notice that email delivery isn't connected yet) and `/reset-password?token=…`. `prisma validate`/`generate` could NOT run in this VM (ECONNRESET — same engine-download block as before), so the new model is validated by the local-store path + `tsc` only; first real Postgres validation happens on Render.
- **Sign-in / sign-up UI:** new `/login` page (Sign in / Create account tabs, uses existing `POST /auth/login` + `/auth/register`). There was no auth UI at all before.
- **Demo auto-login gated:** `ensureDemoSession()` (`apps/web/lib/api.ts`) now only attempts the demo login when the API base is localhost/127.0.0.1. In production it returns false without trying — visitors are no longer silently signed in as Noor with a public password. Local dev is unaffected.
- **Sidebar no longer hardcodes Noor:** the profile block now shows the signed-in user's name (via `GET /auth/me`, refreshes on `roam:auth-changed`) or a Sign in link when signed out, plus Sign out.
- **Small in-memory rate limiter** (`auth.ts`): login 20/15 min per IP, forgot 5/h per email + 20/h per IP, reset 10/h per IP → 429. Best-effort only (resets on restart).
- **Docs:** `DEPLOY.md` Step 6/7 + remaining-blockers updated (change-password and `/login` now exist; reset-by-email still needs a provider).
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web **22/22 pages** (19 + login/forgot-password/reset-password), API `tsc --noEmit` exit 0. Live API tests: register → login → change password (wrong current 401, short new 400, correct 200) → old password login 401 / new password login 200 → unauthenticated change 401. Forgot: existing and unknown emails both return the same generic 200; exactly 1 token row created (64-char hash, 1h expiry), re-request replaces it; 6th rapid request → 429. Reset (known-token row inserted test-only via the store): wrong token 400, short password 400, valid token 200, reuse 400, old password 401 / new password 200, token marked used. Demo login still works locally (200). Web prod server: `/login`, `/forgot-password`, `/reset-password`, `/settings`, `/` all 200. Test users + token rows removed afterwards and the seed re-run (5 trips, 11 reminders, 8 places, demo login intact). Note: an earlier smoke test 404'd the new pages because a stale Next server (PID 9696, from 01:16) was squatting on port 3100 serving the pre-Phase-1 build; killed it and re-verified against a fresh server.
- **Deliberately NOT built:** B2B anything; payments/billing; in-app booking checkout; real LLM integration; email sending (no provider — faking it would be worse than the honest notice); account deletion; email verification; session revocation; auth-gating pages; terms/privacy copy; any Vercel/Render/Neon setting changes.

## How to run + test

```bash
npm install                 # from ~/workspace/roam
cd apps/api && cp .env.example .env && npm run seed && npm run dev   # :4000
cd apps/web && cp .env.example .env && npm run dev                    # :3000
# or from the root: npm run dev (both together)
npm run build               # shared -> api -> web, must exit 0
```

Smoke tests (API running, demo login first — see README):
- `GET /api/health` → `{status:"ok", dbMode:"local-store"}` (local dev; production must say `"prisma"`)
- `PATCH /api/auth/me/password` (Bearer token, `{currentPassword, newPassword}`) → `{"message":"Password changed"}`; old password then fails login, new one works
- `POST /api/auth/forgot-password` → always the same generic message; `POST /api/auth/reset-password` with a valid token → password reset, token single-use
- `POST /api/ai/plan` Porto 10–20 Dec 2027 → 11 days; Lahore → 4 days, first entry Badshahi Mosque
- `GET /api/trips` → 5 trips; Rome itinerary Day 1 = 09:00 / 10:00 / 12:30
- `GET /api/mcp/tools` → 12 tools
- `POST /api/bookings/search` → Booking.com / Skyscanner prefilled URLs

### OpenAI integration for AI planning (9 Dec 2026)
- **Real LLM, server-side only:** `apps/api/src/ai/openaiClient.ts` (new) calls `POST https://api.openai.com/v1/chat/completions` with the built-in Node fetch — no new npm dependency. Key from `OPENAI_API_KEY` only, model from `OPENAI_MODEL` (default `gpt-4o-mini`); the key is never logged and never reaches the frontend. `generateAiPlan()` signature and return shape are unchanged, so the frontend and `routes/ai.ts` needed no changes.
- **Prompt + validation:** system prompt enforces city-matched places only (never another city's places — the Lahore/Rome bug), preference-first inputs (pace, interests, budget/day, style, mornings, food, must-dos, avoids), day-by-day hour-by-hour entries with realistic times/durations/costs in EUR, JSON-only output. Responses are validated with zod (strict schema: dates, HH:MM times, duration 15–360 min, cost 0–500 EUR, category enum); bad JSON/structure is retried once leaner, then falls back per chunk.
- **Chunking kept:** ≤4 days per OpenAI call, parallel, max 14 days. Per-chunk timeout 30s. Retry only for bad LLM output — timeout/HTTP errors (bad key, rate limit) skip the retry and go straight to the offline chunk, so a dead key costs ~7s total, not 60s.
- **Fallback:** no key, or an OpenAI chunk failure, falls back to the existing offline generator for that chunk (city-matched by construction). Server logs `[ai] provider=openai|offline` and per-chunk fallback warnings. Suggested places come from the offline KB when fully offline, or are derived from the generated days when OpenAI was used.
- **Docs/env:** `OPENAI_API_KEY` / `OPENAI_MODEL` added to `apps/api/.env.example` (placeholders only) and `render.yaml` (sync:false env vars), plus DEPLOY.md Step 3b with the enable steps and the Marrakech test, and a Step 7 checklist item. Cost is per-plan on Noor's OpenAI account (gpt-4o-mini, cents per trip).
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web 22/22 pages, API `tsc --noEmit` clean. Without a key: Lahore → 4 days, Badshahi Mosque first, zero Rome words; Marrakech → 3-day generic plan, zero Rome words; Porto 10–20 Dec → 11 days x 3 entries, no nightlife. With a deliberately invalid key (`sk-test-invalid-key`): OpenAI returned HTTP 401, fallback completed in 7s with the correct Lahore plan. **The successful OpenAI path was NOT tested live — no valid key exists in this VM and none was shared; do not claim a real LLM plan was verified until Noor sets a real key on Render and runs the Marrakech test in DEPLOY.md Step 3b.**
- **Deliberately not built:** B2B, payments/billing, in-app booking checkout, email sending; no Vercel/Render/Neon setting changes.

## Stale live Vercel + vague seed plans (9 Dec 2026)

Live browser check (02:42 CET) reproduced Noor's bug on the *live* site even
though main already contained the Lahore fix: Overview said "Showing saved
data — connect the ROAM API", My Trips alternated between the 5 seed trips
and the 6 live trips, Lahore first rendered as Rome (Colosseum cover,
Pantheon/Roscioli) then flipped to the Lahore itinerary but kept the Rome
cover, and Create Trip still had Rome defaults. Root causes:
- Vercel deployment was stale / NEXT_PUBLIC_API_URL wrong: with the env var
  unset/wrong the frontend defaults to http://localhost:4000/api, so the
  browser cannot reach the API at all and every page falls back to seed
  data. DEPLOY.md now has a "Verify the live deployment" section (Step 4):
  check the Deployments tab commit SHA against GitHub main, redeploy, and
  set NEXT_PUBLIC_API_URL=https://roam-api-cng6.onrender.com/api.
- The frontend Lahore cover URL in lib/data.ts was a dead Unsplash photo
  (HTTP 404, verified) — replaced with the verified Badshahi Mosque
  Wikimedia URL used by the backend covers.ts. New safeCover() guard in
  lib/data.ts replaces a stored dead/wrong cover URL with the trip city's
  own cover (used by My Trips, Trip page, Overview, Budget, Places).
- Stale-state flashes: Trip page now resets cover/people/votes/comments on
  every id change (Next.js reuses the component Rome -> Lahore); My Trips
  starts empty with a loading state instead of the seed trips; Overview is
  now a client component loading live trips/budget/reminders (it used to be
  static seed data with a permanent "Showing saved data" banner).
- Sparse seeds: Lahore had 5 entries/Day 4 empty, Lisbon 4, Kyoto 3.
  seed.ts now generates full AI plans for Lahore, Lisbon and Kyoto (like
  Porto already did) via a shared insertPlan() helper — Lahore 16 entries /
  4 days, Lisbon 16 / 4 days, Kyoto 20 / 5 days, Porto 34 / 11 days, Rome
  unchanged (hand-written Figma Day 1). Offline generator fixed too:
  non-overlapping day slices, must-dos that match a known stop are moved
  up instead of duplicated, food stops rotate by day (was Bolhão Market
  on almost every Porto day). No same-day duplicates in any seed plan.
- Verified locally: root build 22/22 pages, API tsc clean; seed re-run;
  live API Lahore itinerary 16 entries / 4 days, 0 Rome words; AI Lahore
  plan 4 days / 16 entries / €37. Live Vercel still needs Noor to check
  Deployments + NEXT_PUBLIC_API_URL (see DEPLOY.md) — code alone cannot
  redeploy Vercel, and the live Render API is still dbMode local-store
  (DATABASE_URL / Neon fix outstanding).

## Gemini free tier as primary LLM (9 Dec 2026)

- **Why:** Noor wants ROAM free. OpenAI has no permanent free tier and
  requires a payment method (gpt-4o-mini $0.15/1M input, $0.60/1M output
  — ~$0.002 per trip plan). Gemini (Google AI Studio) has a free tier
  with no credit card, so it is now the primary LLM; OpenAI is kept as
  an optional fallback, offline KB as the last fallback.
- **New client:** `apps/api/src/ai/geminiClient.ts` — server-side only,
  built-in Node fetch to
  `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`,
  auth via `x-goog-api-key` header (key never in the URL/logs/frontend),
  `responseMimeType: "application/json"`, 30s timeout. Key from
  `GEMINI_API_KEY` only, model from `GEMINI_MODEL` (default
  `gemini-2.5-flash`). No new npm dependency.
- **Provider order (per chunk):** Gemini → OpenAI → offline. The LLM
  chunk parse/validation (zod schema, dates, HH:MM, duration 15–360,
  cost 0–500, category enum, must-do safety net, city-matched prompt)
  is now shared (`validateLlmChunk`) by both LLM paths. Retry-once-
  leaner applies only to bad LLM output; timeout/HTTP errors (bad key,
  Gemini 429 daily-limit, network) skip the retry and move to the next
  provider / offline — a 429 never fails the whole trip. Server logs
  `[ai] provider=gemini|openai|offline`. `generateAiPlan()` signature
  and return shape are unchanged.
- **Docs/env:** `GEMINI_API_KEY` / `GEMINI_MODEL` added to
  `apps/api/.env.example` (placeholders), `render.yaml` (sync:false),
  DEPLOY.md Step 3b (now Gemini-first, with the AI Studio link and the
  Marrakech test) and Step 7 checklist. OpenAI section kept as a
  fallback note in DEPLOY.md.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0,
  web 22/22 pages, API `tsc --noEmit` clean. Without any key: Lahore →
  4 days / 16 entries, Badshahi Mosque first, zero Rome words;
  Marrakech → 3-day generic plan, zero Rome words; log
  `provider=offline`. With a deliberately invalid Gemini key
  (`AIzaSyInvalidTestKey…`): Google returned HTTP 400, fallback
  completed in 9.2s with the correct Lahore plan (Marrakech fallback
  also correct). **The successful Gemini path was NOT tested live —
  no valid key exists in this VM and none was shared; do not claim a
  real Gemini plan was verified until Noor sets a real key on Render
  and runs the Marrakech test in DEPLOY.md Step 3b.**
- **Deliberately not built:** B2B, payments/billing, in-app booking
  checkout, email sending; no Vercel/Render/Neon setting changes.

## Gemini model fix — 9 Dec 2026 (gemini-2.5-flash → gemini-3.5-flash-lite)

- **Problem (live, Render logs 03:13 CET):** after the Gemini deploy (commit
  f32af60d), `[ai] provider=gemini model=gemini-2.5-flash` then `Gemini chunk
  failed for Lisbon/Kyoto/Lahore/Porto (Gemini request failed (HTTP 404))`
  for every chunk, falling back to offline. The key reached Google and
  Gemini was tried — the model itself 404s: Google retired
  `gemini-2.5-flash` for new users/projects in late 2026 (404 NOT_FOUND,
  "no longer available to new users"), and the official replacement is
  `gemini-3.5-flash-lite` (closest, free-tier, about the same price as
  2.5 Flash); `gemini-3.8-flash` is the other replacement.
- **Fix:** default model in `apps/api/src/ai/geminiClient.ts` changed from
  `gemini-2.5-flash` to `gemini-3.5-flash-lite`. `GEMINI_MODEL` env override
  still works (Noor can also set it in Render as an immediate workaround
  without waiting for the code push). Endpoint, auth, timeout, chunking,
  provider order (Gemini → OpenAI → offline) and validation unchanged.
  Docs updated: `apps/api/.env.example`, `render.yaml`, DEPLOY.md Step 3b.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0,
  web 22/22 pages, API `tsc --noEmit` clean. Without any key: Lahore →
  4 days / 16 entries, Badshahi Mosque first, zero Rome words; log
  `provider=offline`. With a deliberately invalid Gemini key
  (`AIzaSyInvalidTestKey…`): Google returned HTTP 400, fallback
  completed in 9.2s with the correct Lahore plan. **The successful
  Gemini path was NOT tested live — no valid key exists in this VM and
  none was shared; do not claim a real Gemini plan was verified until
  Noor redeploys Render with the new default (or sets
  GEMINI_MODEL=gemini-3.5-flash-lite) and runs the Berlin/Marrakech
  test in DEPLOY.md Step 3b.**
- **Deliberately not built:** B2B, payments/billing, in-app booking
  checkout, email sending; no Vercel/Render/Neon setting changes.

## Inter font fix — 9 Dec 2026 (Figma typography, still bold live)

- **Root cause:** Inter was only *named* in `globals.css` and `tailwind.config.js`
  (`fontFamily sans: ["Inter", ...]`) but never actually loaded — `layout.tsx`
  had no `next/font/google` import and no Google Fonts `<link>`. Browsers fell
  back to system-ui/Segoe UI, which renders semibold (600) as heavy/bold on
  many systems. The earlier design pass (143dad0) correctly removed all
  `font-bold` uses, but without the real font the site still looked bold.
- **Fix (apps/web only):** `layout.tsx` now loads Inter via `next/font/google`
  with weights **400, 500, 600 only** (never 700/800/900) and applies the
  `--font-inter` variable to `<body>`; `globals.css` and `tailwind.config.js`
  use `var(--font-inter)` first. Body is weight 400, headings 600, muted
  `#667085` body / navy `#172B4D` headings only — same Figma sizes as before
  (page-title 30px, section 20px, card 16px). Last remaining 700 removed:
  `BudgetCharts.tsx` donut SVG `fontWeight="700"` → `600`.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web
  22/22 pages, API `tsc` clean. Built output contains real Inter woff2 files
  (`.next/static/media/*.woff2`), CSS defines `--font-inter` and the body
  renders with class `__variable_385252`; production server `/` and `/trips`
  both HTTP 200; served CSS contains **0× `font-weight:700`** (600 present).
  **Live Vercel was NOT verified** — Noor must redeploy Vercel to the latest
  `main` commit to see it; a stale deployment will still look bold.
- **Deliberately not built:** no layout/feature/copy/data changes; no AI,
  trips, booking, or Vercel/Render setting changes.

## Munich trip bugs — 9 Dec 2026 (Rome flash, stuck cover, 11:15 raw must-do)

- **Live evidence (API, not guesswork):** `GET /api/trips` showed the Munich
  trip (`cmxfi45fd0001shj876v4a8pd`) with `coverKey: neutral`, `coverUrl: null`,
  members `[You]` only — so the Colosseum cover / Sara-as-Editor / Rome
  sidebar the browser saw could not come from the live API or the current
  code; it was the stale Vercel build's seed initial state. Its itinerary
  confirmed the real bugs: Day 1 `11:15 "i lke to party want to go to clubs"`
  (title AND place, 120 min) plus `15:45 "Late Night Clubbing"` (Rote Sonne)
  the same day, and Day 5 offline `12:15 "Viewpoint at sunset"`.
- **Bug 1 — Trip page seed initial state:** `trips/[id]/page.tsx` initialised
  `trip/entries/cover/people/votes/comments` from the seed trips
  (`matchedSeed`), so any slow/failed fetch left Rome on screen. Now all
  state starts empty/null and is only ever filled from the loaded live trip;
  on API failure the page shows the error state, never another trip's plan.
  The cover is now derived from the loaded trip (`coverOverride ?? trip.cover`)
  instead of separate stale state. City lookups are case-insensitive
  (`"munich"` from the API missed every `Munich`-keyed list before) and
  Munich/Berlin transport + votes were added. `safeCover` now rejects ANY
  stored cover belonging to another city (frontend + backend Wikimedia URLs),
  not just the dead Lahore URL. My Trips header no longer shows a count
  while loading (it showed "5 trips" then corrected to "7").
- **Bug 2 — raw must-do + daytime clubbing:** `planGenerator.ts` now
  distinguishes a place-name must-do from a theme/sentence must-do
  (`isThemeMustDo`): themes are never pasted as title/place. The LLM prompt
  (rule 7) and the safety net only insert place-name must-dos; a nightlife
  theme gets one real venue at 21:00+ (Munich: Rote Sonne; Berlin: Berghain;
  else the generic old-town bars stop). A new `sanitisePlanDays` runs over
  every finished plan (LLM or offline): drops raw must-do sentences and
  duplicates, keeps max one nightlife entry per day moved to 21:00+, moves
  sunset entries to 17:30+, and re-times only days it changed. The offline
  food logic no longer overwrites a just-added night venue, and the generic
  pool gained a nightlife stop.
- **Bug 3 — two views disagreeing:** both views already render the single
  `entries` array in current code (the disagreement was the stale build
  feeding one view from seed); the single-source comment is now explicit and
  there is no second itinerary source left on the page.
- **Munich cover:** added Marienplatz (Wikimedia, HTTP 200 verified and
  visually confirmed: New Town Hall + Frauenkirche at night) to backend
  `covers.ts` and frontend `COVERS.Munich`; cities with no photo keep the
  neutral placeholder.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web
  22/22 pages, API `tsc` clean. `POST /ai/plan` Munich with must-do
  `"i like to party want to go to clubs"` (offline path) → Day 1 `10:00`
  coffee, `11:00` food market lunch, `21:00 Club night at Rote Sonne`
  (Maximiliansplatz 5), no raw text, no club before 20:00, no duplicate,
  sunsets at 17:30, zero Rome places; Lahore still correct (Badshahi Mosque
  present Day 1). Direct `sanitisePlanDays` test on the exact live Munich
  Day 1 entries: raw 11:15 dropped, "Late Night Clubbing" moved 15:45 →
  21:00, Day 5 sunset 12:15 → 17:30. The successful Gemini path was NOT
  tested (no valid key in VM). **Saved trips are NOT rewritten** — Noor's
  Munich trip still holds the old bad plan until she uses Plan with ROAM AI
  inside it or recreates it.
- **Deliberately not built:** no Vercel/Render/Neon setting changes; no B2B,
  payments, or booking checkout.

## Uganda Day 5 generic + missing covers — 9 Dec 2026

- **Bug 1 — Uganda Day 5 was generic:** Noor's Uganda trip (14–18 Mar 2027, 5 days) got real Gemini plans for Days 1–4 (Kampala: Prunes Café, Kasubi Tombs, Owino Market, Uganda Museum, Lubiri Palace, Nommo Gallery) but Day 5 (18 Mar) was the generic offline pool verbatim — "Local food market lunch / Central food market", "City museum / City museum", "Viewpoint at sunset / City viewpoint". Root cause (structural, from the code — no valid Gemini key exists in this VM and Render's logs for that generation were not available, so the exact transient error for that chunk is not proven): a 5-day trip is chunked [0–3] + [4] and generated in parallel, and HTTP/timeout errors got NO retry at all, so a transient failure on the one single-day chunk silently degraded exactly that day to generic, with nothing distinguishing it. Fix in `planGenerator.ts`: an HTTP/timeout chunk failure is retried once after a 2.5s backoff before the next provider/offline, and a new generic-day guard re-attempts any day that came back fully generic (every entry from the generic pool) while the rest of the trip used the LLM — if that re-attempt fails too, the offline day is kept, never failing the trip.
- **Bug 2 — 21:00 breakfast:** Uganda Day 2 had "Late Breakfast and Coffee" at 21:00 at Dancing Cup. The sanitiser only fixed nightlife/sunset times. It now also moves morning-meal entries (breakfast / morning coffee) scheduled at 20:00+ to the start of the day. Found while fixing this: the place name "Dancing Cup" falsely matched the nightlife detector (`/dancing/` in the place), putting the entry in two re-time buckets and duplicating it — the detector now only matches bar/dancing in the title, and re-time buckets are assigned by precedence so an entry can never be duplicated.
- **Bug 3 — no cover photo:** live trips showed coverKey "neutral" for Munich, Berlin, Brazil and Uganda. The Munich fix had added a Marienplatz cover, but trips created before it kept their stored "neutral". Now `serializeTrip` in `routes/trips.ts` returns the trip's own city cover whenever the stored cover is neutral/missing or belongs to another city (custom covers untouched, no migration needed). New verified covers (Wikimedia, HTTP 200, visually confirmed 9 Dec 2026) in `covers.ts` + `lib/data.ts`: Uganda/Kampala — Murchison Falls; Berlin — Brandenburg Gate at night; Brazil/Salvador — Largo do Pelourinho, Salvador (Noor's "brazil" trip is actually Salvador, Bahia — its plan is Pelourinho/Mercado Modelo/Farol da Barra).
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web 22/22 pages, API `tsc` clean (one build failed on a stale `.next` trace file; clearing `.next` fixed it — not a code issue). Sanitiser test on the exact live Uganda days: "Late Breakfast and Coffee" 21:00 → 10:00, no duplicates, Day 5 correctly detected as generic. Stubbed-Gemini end-to-end test (fetch stub): single-day chunk failing once with HTTP 500 was retried and Day 5 became a real Kampala plan; failing twice (so Day 5 fell back to generic) was detected by the guard and recovered on re-attempt — zero generic entries in either run. Offline: Munich with the party must-do still gives 21:00 Club night at Rote Sonne; Lahore regression still correct (Badshahi Mosque, zero Rome words). Local API: new trips for uganda/berlin/brazil/munich/kampala/salvador all get their real coverKey; trips stored as neutral in the DB now return the real cover via the API. Local store re-seeded clean afterwards (5 trips). The successful live Gemini path was NOT tested with a real key in this VM — Noor must redeploy Render and regenerate the Uganda trip to verify Day 5 live.

## Travel Inbox fixes — 9 Dec 2026 (Instagram link extracts nothing; saved items never reach Saved Places)

- **Bug 1 — extraction was keyword-only:** `POST /inbox` only matched the
  pasted link/text against 8 known places. Noor's Instagram Reel
  (`instagram.com/reel/Cuw6M_ZuTML/`) has an opaque shortcode and no place
  name, so it stored a blank needs-review draft — the "not working" symptom.
  Now the route also tries LLM extraction (Gemini free tier, then OpenAI)
  when the pasted text or link slug names a place; the model is told it
  cannot fetch the link and must only use what was actually pasted, and
  sentence-like "names" are rejected. A bare opaque reel link skips the LLM
  call (nothing to read) and stays an honest blank draft. Camellia Tea House
  added to the known-place list. The frontend now splits a paste into link +
  the user's own words, and says plainly that Instagram links carry no place
  name — type the name and city after the link.
- **Bug 2 — saved inbox items never became Saved Places:** the seeded
  Camellia Tea House (status "saved") had no Saved Place row, and confirm
  created a new place every time (no dedup). Confirm now reuses an existing
  place by name+city (case-insensitive) and repairs already-saved items, and
  the seed creates a Saved Place for every saved-status inbox item. Seed
  now reports the real place count instead of hardcoded 8.
- **Bug 3 — silent seed fallback:** the Inbox page started on seed items and
  stayed there when not signed in / API down, while Add/Confirm pretended to
  work locally. It now starts empty with a loading state, shows a clear
  sign-in / API-unreachable notice, and refuses to add/confirm while offline.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web
  22/22 pages, API `tsc` clean. Known Instagram Roscioli link → prefilled
  (extraction=known); unknown reel link → honest blank draft
  (extraction=none, no invented details); link + "Camellia Tea House in
  Kyoto, Gion" → Camellia prefilled; confirm Roscioli → place reused
  (alreadySaved, places stayed 8); confirm Camellia → created once,
  re-confirm reused it; discard removed the item; invalid Gemini key →
  honest draft in 0.5s, no crash. Re-seed: Camellia now in Saved Places
  (9 places, count 1), inbox back to the 4 seeded items. The successful
  Gemini extraction path was NOT tested live (no valid key in VM) — with a
  real key, a pasted place name in the text is extracted by the LLM.
- **Honest limit, unchanged:** Instagram/TikTok cannot be scraped — a link
  with no place name in the URL or accompanying text cannot be identified
  by any means; Noor types the name and city, then confirms.

## Total trip budget (whole trip, incl. flights + hotel) — 9 Dec 2026

- **Bug Noor reported:** when entering a trip budget it should be the ENTIRE
  trip budget including flights + hotel, but ROAM only asked for / suggested a
  per-day figure. The Create Trip flow asked "Budget / day (€)" and sent only
  `budgetPerDay` to POST /ai/plan; the LLM prompt said "budget per day" only;
  flights/hotel were never part of any budget.
- **Fix — new `apps/api/src/budgetEstimate.ts`:** `resolveBudgets()` (total
  wins; total = per-day x days when only per-day is given) and
  `buildBudgetEstimate()` (activities grouped Food / Transport / Sights /
  Other from real planned entries; whatever of the TOTAL is left after the
  activities is split as an allowance — Flights 40% / Stay 60% — labelled an
  estimate everywhere, never live prices; flights/hotel are never itinerary
  entries; the breakdown always adds up to the total).
- **Backend:** `TripPreferences.totalBudget` added (shared types, kept
  `budgetPerDay` for old clients); POST /ai/plan accepts `totalBudget`;
  `validateRequest` normalises both; the LLM prompt now says the total is
  for the WHOLE trip incl. flights + hotel, is NOT a per-day amount, and to
  reserve flights + hotel first, then keep activities within the remaining
  per-day allowance; `AiPlanResponse` now returns `budgetEstimate`. The
  offline generator is budget-aware too: cheap-first ordering + a tight-budget
  swap that replaces the priciest pick with a cheaper same-city stop when a
  day would exceed the on-ground share (must-dos / nightlife venues never
  swapped). GET /trips/:id/budget now also returns `estimate`, recomputed
  from the trip's total + saved itinerary, so old trips (stored with only a
  per-day-derived total) still display sensibly.
- **Frontend:** Create Trip Step 2 now asks "Total trip budget (€) — whole
  trip, including flights + hotel" and shows the derived per-day figure
  (≈ €X/day over N days) as a display only; Step 3 shows the AI budget
  estimate breakdown (Flights / Stay / Food / Transport / Sights / Other);
  creating the trip stores the total directly (was per-day x days). The
  Budget page shows the total as the headline ("whole trip, flights + hotel
  included", ≈ €X/day) plus an "Estimated split" card with the breakdown and
  the estimate note. No live flight/hotel prices are invented anywhere.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web
  22/22 pages, API `tsc` clean. Local API (offline, no key): Rome 5 days
  totalBudget €250 → activities €97, €400 → €145, €2000 → €202, every
  breakdown sums to its total; old `budgetPerDay: 80`-only payload still
  works (total €400, per-day €80, identical to totalBudget €400); GET
  budget for seeded Rome → total €800, per-day €160, estimate present.
  The live Gemini path (prompt-level budget behaviour) was NOT tested with
  a real key in this VM.

## Mobile view fix (9 Dec 2026)
- **Diagnosis (measured at 390px in a real Chromium, Playwright):** the
  desktop-first layout was the whole problem — a fixed 240px sidebar plus
  `main ml-[240px]` left only a 150px content column on a 390px phone, so
  every page was squeezed word-by-word (screenshot: Overview sidebar took
  ~62% of the screen). The layout viewport expanded past 390px on 10 of 14
  pages: /trips 414, /trips/new 485, /budget 573, /buddies 496, /calendar
  536, /settings 439, /bookings 496, /messages 512, /reminders 517,
  /connections 451; /inbox Discard buttons poked out to x=452 and /places
  "★ 4.8" badges to x=420. Root cause of every number: content squeezed to
  150px by the sidebar, so any element with min-content > 150px forced the
  viewport wider.
- **Fix:** Sidebar is now desktop-only (`hidden lg:flex`); on mobile there
  is a 56px top bar (ROAM wordmark + hamburger), a slide-in drawer with
  the full Plan/Connect nav + profile (closes on navigate/backdrop, locks
  body scroll), and a fixed bottom nav per the Figma mobile spec —
  Home / Trips / Discover / Messages / Profile, with inline SVG icons and
  safe-area padding. `main` is `ml-0 lg:ml-[240px]` with `pt-14` on mobile
  and `pb-24` above the bottom nav; content padding `px-4 sm:px-6`.
  `.page-title` is 26px on mobile, 30px from sm up; `overflow-x: clip` on
  body guards against stray wide elements. Per-page: date grids and the
  Settings 3-col grid now stack below sm; step pills, booking toggle and
  trip-header rows wrap; Donut stacks vertically on mobile; calendar day
  cells got `min-w-0` and the reminder line is a dot on mobile; card
  titles got `min-w-0` (+ truncate on PlaceCard) and pills/badges
  `shrink-0`; flex-row inputs got `min-w-0 flex-1`; budget expense inputs
  are full-width on mobile, fixed-width from sm up. No desktop layout,
  features, data or copy changed.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web
  22/22 pages, API `tsc` clean. Playwright at 390x844 after the fix: all
  20 pages probed (/, /trips, /trips/<live Rome id>, /trips/new, /inbox,
  /places, /budget, /buddies, /buddies/request, /buddies/results,
  /calendar, /settings, /bookings, /messages, /reminders, /connections,
  /integrations, /login) report scrollWidth = innerWidth = 390 with zero
  overflowing elements; screenshots confirm full-width cards, working
  drawer (opens, lists all nav, navigates), bottom nav (Discover → /buddies),
  Rome day-by-day timeline with Day pills and Edit/Delete fitting. Desktop
  1440x900: sidebar flex 240px, main margin-left 240px, top bar and bottom
  nav hidden, no horizontal overflow. Note: cover photos show as broken in
  this VM's browser screenshots because Wikimedia is not reachable from the
  sandbox — a test-environment artifact, not a layout bug; they load on the
  live site. The managed /opt/meta-chromium build cannot start in this VM
  (requires a host-provisioned WebGL domain policy file); verification used
  a Playwright-downloaded Chromium instead.

## 9 Dec 2026 — India covers + automatic cover lookup (Noor: "AI should find and upload automatically")
- **Problem:** Noor's "india trip" and "bombay trip" showed no photo. Root cause: neither
  `apps/api/src/covers.ts` nor `apps/web/lib/data.ts` had an India/Mumbai entry, so both
  fell back to neutral (no photo). Same gap for Delhi/Jaipur and every other city not
  hardcoded — each new city needed a hand-added URL.
- **Hardcoded covers added (both maps, all Wikimedia Commons, verified HTTP 200 on 9 Dec 2026):**
  - India + Agra (alias): Taj Mahal — `.../Special:FilePath/Taj%20Mahal%2C%20Agra%2C%20India.jpg?width=1600`, key `india-taj-mahal`.
  - Delhi: India Gate — `.../Special:FilePath/India%20Gate%20in%20New%20Delhi%2003-2016.jpg?width=1600`, key `delhi-india-gate`. Delhi does NOT use the Taj Mahal (it is in Agra, not Delhi).
  - Jaipur: Hawa Mahal east facade — `.../Special:FilePath/East%20facade%20Hawa%20Mahal%20Jaipur%20from%20ground%20level%20(July%202022)%20-%20img%2001.jpg?width=1600`, key `jaipur-hawa-mahal`.
  - Mumbai + Bombay (alias): Gateway of India — `.../Special:FilePath/Gateway%20of%20India%2C%20Mumbai.jpg?width=1600`, key `mumbai-gateway-of-india`.
  - Frontend `COVER_OWNER`/`safeCover` updated so the new URLs are recognised as belonging to their cities (shared-URL aliases fall back to the trip's own city cover, which is the same photo).
- **Automatic lookup (new `apps/api/src/coverLookup.ts`, no new deps, no API key):** for a city with no
  hardcoded cover, the backend searches Wikimedia Commons File namespace (`<city> filetype:bitmap`,
  2.5s timeout, `User-Agent: ROAM/1.0`), scores results — title MUST mention the city, titles with
  map/flag/logo/portrait/cemetery/diagram etc. are rejected, scene words (night/sunset/skyline/medina/
  square/palace…) and landscape/large photos score higher — and uses the best photo's 1600px thumbnail
  as `auto-<city>`. Resolved covers are remembered in memory (`registerAutoCover` in covers.ts) and
  persisted onto the trip row, so a city is looked up once. A city Commons has no photo of (or a
  nonsense string) stays neutral — never another city's photo, never a generic photo. Failed lookups
  are cached negatively for 1h. Honest limits: the lookup trusts file titles, not pixels — a
  mislabelled Commons file could slip through, and for an obscure city the best available photo may be
  a detail shot rather than a skyline; it is always a photo *of that city*, and the user can change
  the cover afterwards.
- **Wiring (`apps/api/src/routes/trips.ts`):** `serializeTrip` is now async and uses
  `resolveCoverForCity` (hardcoded → remembered auto → live lookup) whenever the stored cover is not
  the trip's own; create/update/cover endpoints resolve the same way. `persistResolvedCover`
  fire-and-forget writes a resolved cover onto a neutral-stored row on read, so existing trips get
  their photo on next read with no migration. A custom/uploaded cover is never replaced, and a stored
  cover belonging to another city is still rejected. No frontend lookup endpoint was needed: the API
  trip object already carries the resolved `coverUrl`, and `safeCover` passes unknown (auto) URLs
  through — verified by the frontend bundle containing the new URLs.
- **Verification (local, 9 Dec 2026):** root `npm run build` exit 0, web 22/22 pages, API `tsc` clean.
  Live local API (JSON store, demo login): create India → `india-taj-mahal` (Taj Mahal, 200);
  Bombay → `mumbai-gateway-of-india` (200); Delhi → `delhi-india-gate` (200); Jaipur →
  `jaipur-hawa-mahal` (200); Marrakech (no hardcoded cover) → `auto-marrakech`, Marrakech sunset
  photo found automatically in 1.3s (200); Fez → `auto-fez`, Bou Jeloud Mosque photo (200);
  Xyzqq (nonsense) → neutral, no URL. Existing neutral-stored Marrakech trip: flipped its row to
  neutral in dev.db.json, restarted API, GET returned `auto-marrakech` and the row was persisted
  with the resolved cover. Custom cover set via POST /:id/cover survived a GET unchanged; PUT
  city Xyzqq → Marrakech switched the cover to the new city's auto photo. Cold-cache GET /trips
  (12 trips, 1 uncached lookup) took 0.62s — well under the ~3s budget; warm list 0.014s. All 7
  test trips deleted afterwards; API stopped, re-seeded to canonical state.

## Rebuild — simplify to Figma (10 Dec 2026)

Wave 2 of the rebuild (Wave 1: five streams, all in the working tree). Local
work only — nothing pushed, nothing deployed, no live settings changed.

### What changed
- **Schema gap fixed:** `totalBudget Float?` added to `User` and
  `TravelRequest` in `apps/api/prisma/schema.postgres.prisma`, mirroring
  Stream E's `schema.prisma` additions exactly (plus the `Flights` category
  in the `BudgetExpense` comment). Text edits only — `prisma generate`
  cannot run in this VM. The two schemas now agree on `User.totalBudget`,
  `TravelRequest.totalBudget`, `TripVote` and `BudgetExpense` (Flights).
- **One copy of each helper (new `apps/web/lib/mappers.ts`):** `mapLiveTrip`
  (was x5, incl. the inbox copy that used `coverUrl || coverFor(city)` —
  now `safeCover` like every other page), `fmtDate` (x6), `cap` (x3),
  `dateForDay` (x3). `FALLBACK_PHOTO` (x5, avatar fallback) is now one
  constant in `lib/data.ts`; the inbox's `FALLBACK_IMG` was the same URL as
  `NEUTRAL_COVER_URL` and now uses it. The Trip page's inline live-trip
  mapping now spreads `mapLiveTrip` and only overrides budget spent/estimated.
- **One .ics export (new `apps/web/lib/ics.ts`):** `buildIcs` /
  `downloadIcs` / `downloadBlob` / `fetchLiveIcs` (30s timeout, bearer
  token) shared by Calendar and Reminders. The two raw `fetch()` calls
  without the shared timeout are gone — every frontend fetch now goes
  through `req` or this helper.
- **One itinerary rendering:** the Trip page "All days at a glance" view
  reuses `DayTimeline` per day (with the same edit/delete handlers) instead
  of its own inline list. Calendar's selected-day list is a compact summary,
  not a timeline — left alone.
- **No seed fallback on trip data:** Saved Places, Reminders and Calendar
  now start empty and only show live API data (they initialised from
  `PLACES` / `REMINDERS` / `TRIPS` / `ITINERARY`). `PlaceCard`'s modal no
  longer falls back to seed trips — with no trips it says so and links to
  Create trip. Deleted from `lib/data.ts`: `TRIPS`, `ROME_DAY1`,
  `ROME_DAY2`, `ITINERARY`, `PLACES`, `REMINDERS`, `INBOX_ITEMS`. Kept:
  `COVERS` / `NEUTRAL_COVER_URL` / `coverFor` / `safeCover` (the one cover
  system), `BUDDIES`, `MCP_TOOLS`, `USER`. The Trip page's city-matched
  transport/votes display content is unchanged (display-only, per brief).
- **Dead code removed:** frontend helpers `updateTrip`,
  `updateItineraryEntry`, `confirmInbox` (the inbox posts overrides straight
  to `POST /inbox/:id/confirm`) and their backend routes `PUT /trips/:id`
  and `PUT /itinerary/:id` — verified unused by the frontend and by any
  other client (edit in the Trip page is delete + re-add). `inviteMember`,
  `updateMemberRole`, `removeMember`, `updateTripCover` are used and kept.
  Also removed: unused `.page-subtitle` CSS, the duplicate plain "Settings"
  link in the Sidebar (the profile card already links to /settings).
- **Fake "saved/sent" actions made honest:** Saved Places no longer saves
  locally when signed out; Reminders no longer add/change/delete locally;
  Travel Buddies interest is only marked after the API confirms it;
  Messages no longer appends a message when offline; Inbox discard only
  removes the card after the server confirms it; the Trip page's Add-stop
  only reports success after the API confirms it (and restores the title on
  failure). MCP tool runner no longer shows a fabricated sample response
  when offline. Messages Report/Block now call the real
  `POST /buddies/:id/report` and `/block` endpoints (the footnote claiming
  the API had no endpoints was stale since Wave 1).
- **Copy sweep to Figma wording:** every "(Showing saved data — start the
  API…)" suffix removed (Places, Bookings, Reminders, Calendar, Buddies,
  Results, Request, Connections, Messages, Settings, Integrations, buddy
  profile). Overview subhead is now Figma's "A new perspective is just a
  little planning away." Trip page itinerary subhead: "{city}, at your
  pace." Create-trip review: "Suggestions only, not bookings." Budget page
  already had Figma's "A little clarity, a lot more freedom." and the Inbox
  already had "All the 'we should go here' moments, in one place." /
  "Confirming saves your details only. Nothing is reserved or booked."
  "Verified traveller" removed from buddy profiles (no verification system
  exists); the hardcoded "Travel style" card removed (the bio + tags above
  it already say this — the API has no travelStyle field for travellers).
  Total-budget-including-flights+hotel wording kept over Figma's "excludes"
  copy. Layouts unchanged — words only.
- **Budget-estimate single-sourcing verified:** the frontend only maps the
  backend's estimate to rows; no split is computed locally. Nothing to do.

### Deliberately left alone (needs Noor's decision)
- **Buddies / Connections / Messages seed fallbacks** (`BUDDIES`,
  connections `SEED`, messages `SEED_THREADS`, bookings `seed-rome`):
  still shown when the API is down. Removing them would empty Discovery,
  Connections and Messages offline — a product call, not a cleanup.
  The "Shared trip idea" card in Messages is data-driven (live dest/dates)
  and stays.
- **Calendar's selected-day list** is not a `DayTimeline` — left as is.

### Verification (local, 10 Dec 2026)
- Root `npm run build` exit 0, web 22/22 pages; API `npx tsc --noEmit`
  clean. No stray `node dist` / `next-server` processes before or after.
- Live local API (ONE process, PORT=4000, JSON store, demo login):
  - **Inbox:** POST /inbox link "Roscioli Salumeria in Rome" → prefilled
    (known place, €28, Via dei Giubbonari 21) → confirm → item `saved`,
    Saved Place exists → add-to-itinerary on Rome Day 1 15:00 → entry
    created (`cmxgvob4jyjdfny3e`).
  - **Budget:** Rome GET budget total 800 / spent 312 / estimated 740;
    estimate split 272+408+62+0+58+0 = 800. Added Flights €120 → spent
    432, perCategory gained Flights 120. Deleted → spent 312 restored.
  - **Create Trip AI preview (Marrakech):** POST /ai/plan → 3 days,
    source `offline` (honest — no `GEMINI_API_KEY`/`OPENAI_API_KEY` in this
    VM; log confirms `provider=offline (no GEMINI_API_KEY or
    OPENAI_API_KEY)`), estimate split 199+299+70+0+8+24 = 600. Created the
    trip from that plan: 12 itinerary entries saved, 3 suggested places
    saved (Old town, Central food market, City museum); cover auto-resolved
    to a Wikimedia Marrakech sunset photo.
  - **Trip page data:** GET Rome trip → Colosseum cover (Rome's own);
    GET itinerary Day 1 09:00 Sant'Eustachio / 10:00 Pantheon / 12:30
    Roscioli. POST /ai/trips/:id/plan-with-ai → 200, 5-day plan, source
    offline, 24 entries saved.
  - **Lahore:** AI plan Day 1 09:00 Badshahi Mosque at opening, zero "Rome"
    words; Lahore cover is the Badshahi Mosque photo. (The seeded saved
    itinerary starts Lahore Fort 09:00 / Badshahi 11:45 — the seed's own
    order; the AI plan puts Badshahi first.) **India:** new trip cover
    resolves to the Taj Mahal photo.
- **Web:** production server, `curl` 200 on /, /trips, /trips/new, /inbox,
  /budget, /places and a real trip page. **Mobile 390px** (Playwright +
  cached headless Chromium, real measurement): `scrollWidth` 390 on /,
  /trips, /trips/new, /inbox, /budget, /places, /reminders, /calendar and
  the signed-in Rome trip page — zero horizontal overflow.
- **Cleanup:** API + web stopped, all test rows deleted (Marrakech trip +
  12 entries + 3 places, India trip, inbox test item), re-seeded to
  canonical state and verified: 5 trips (Rome, Lisbon, Kyoto, Lahore,
  Porto), Rome Day 1 09:00 Sant'Eustachio / 10:00 Pantheon / 12:30
  Roscioli, Rome budget 800/312/740, 9 places, 11 reminders, 4 inbox,
  0 expenses, 0 comments, 0 votes.

## Discover — budget-based destination discovery (10 Dec 2026)

Noor: "you do it" — the biggest missing Phase 1 piece (PRODUCT_VISION.md
pillar 1). Local only — nothing pushed, nothing deployed, no live
settings changed.

- **Backend `POST /api/discover` (no auth — discovery is the front
  door):** new `apps/api/src/routes/discover.ts` + `apps/api/src/ai/discoverKb.ts`,
  registered in `index.ts`. Input: departure (default Germany),
  totalBudget, days (1–14), optional startDate, travellers, interests,
  atmosphere, pace, transport, weather. Provider order Gemini → OpenAI
  → offline KB (same as AI planning); the LLM must return ≥3 valid
  suggestions or the next provider takes over. `source` is honest:
  `"gemini" | "openai" | "offline"`. Costs are always recomputed
  server-side from per-person parts — transport + stay×days +
  dailySpend×days, × travellers — so the card's numbers add up.
  Covers via `resolveCoverForCity` (hardcoded first, then live Commons
  lookup); null when nothing found — never another city's photo.
  Offline KB: 10 destinations from Germany (Prague, Budapest, Krakow,
  Lisbon, Porto, Barcelona, Amsterdam, Vienna, Ljubljana, Athens) with
  honest rounded costs, scored on budget fit (fits +4, ≤1.2× +2, far
  over −3), interest overlap, atmosphere, transport and weather; never
  returns empty — if everything is far over budget the cheapest three
  still show, honestly labelled as over budget.
- **Frontend `apps/web/app/discover/page.tsx` (new, 23rd page):** form
  (departure, total budget, days, start date, travellers, interests,
  atmosphere, pace, transport, weather) + one-tap example
  ("€350 · 4 days from Germany"). Results: 3–5 cards with cover, city +
  country, travel time, match reasons tied to what was entered,
  cost breakdown with "Fits your €X budget" / "€Y over" pill, weather,
  highlights, best areas, and "Start planning this trip" — which only
  prefills Create Trip via query params (city, budget = suggestion
  total, start, end, travellers, pace, interests); nothing is created
  until the user confirms there. Offline source line ("Built from
  ROAM's offline guide — not a live AI plan"), every price labelled
  "Estimated — check live prices before booking." API-down shows an
  honest "Couldn't reach ROAM" card. Works signed out.
- **Navigation:** Sidebar "Discover" now points to `/discover`
  (was `/buddies`); CONNECT "Travel Buddies" renamed "Buddies"
  (still `/buddies`); mobile bottom nav Discover → `/discover`.
- **Create Trip prefill:** `trips/new` reads the query params
  (validated: city, budget, dates, travellers 1–12, pace, interests
  filtered to the known list) behind a Suspense boundary, same pattern
  as buddies/results. `lib/api.ts`: new `discover()` helper; the 90s
  timeout now covers `/discover` as well as `/ai/*`.
- **Verification (local, 10 Dec 2026):** root `npm run build` exit 0,
  web 23/23 pages, API `tsc` clean. `POST /api/discover` Germany /
  €350 / 4 days / 1 traveller → source `offline`, 5 suggestions:
  Budapest €310, Prague €340, Krakow €284, Ljubljana €350, Lisbon
  €410 (€60 over) — every total equals its parts; covers verified
  city-correct (Budapest Vajdahunyad Castle, Prague Old Town Hall,
  Krakow Wawel, Ljubljana Cathedral, Lisbon Tram 28). Tiny €50 budget
  → 3 cheapest, honestly over; 2 travellers €700 → totals double
  exactly (Krakow €568, per-person €284); bad input → 400.
  Playwright (18 checks): form submit → 5 cards, offline line, fits
  pill, estimate label, no overflow at 1440px and 390px, sidebar +
  bottom-nav links, "Start planning" prefills Create Trip
  (Budapest, €310 budget on step 2). API-down → "Couldn't reach
  ROAM" card, no results; API back → 5 cards again. Greps: 0
  `font-bold`, 0 "Showing saved data", 0 `href="#"` in touched files.
  Cleanup: servers stopped, store untouched — canonical state
  verified (5 trips, 9 places, 11 reminders, 4 inbox, 0 expenses,
  0 comments, 0 votes). **The live Gemini path was NOT tested — no
  valid key in this VM; on Render it will try Gemini first, then
  OpenAI, then this offline KB.**
- **Deliberately not built:** saving/comparing discoveries (no
  persistence yet — a favourite only becomes a trip via Create Trip);
  weather is a static season note, not a live forecast; no live
  transport prices (all costs are estimates).

### Discover fixes — heading, nights, dates handoff (10 Dec 2026)

Three inconsistencies found on re-read, fixed locally (not pushed):

- **Heading lied about fit.** It said "{n} places that fit" even when a
  suggestion was over budget. Now it says "{n} places for you" and the
  line under it states honestly how many fit: "All 5 fit your €350
  budget.", "3 fit your €350 budget · 2 are over.", or when none fit:
  "None fit your €200 budget — the cheapest is €56 over." The
  fits/over pill on each card still says it per place.
- **Nights = days − 1, everywhere.** Stay was charged as days × nightly,
  but a 4-day trip has 3 nights — Prague showed €140 stay in Discover
  vs €105 for 3 nights (€35 gap). `buildCosts` in
  `apps/api/src/routes/discover.ts` now charges
  stay = travellers × (days − 1) × stayPpNight (0 nights for a 1-day
  trip); the card label reads "Stay · 3 nights" to match. The LLM
  prompt says the same ("stay x nights, one fewer than days"). The
  Create Trip budget split never charged per night — it derives
  Flights/Stay as an allowance from the total — so with the total now
  right, Discover, the Create Trip prefill and the budget split all
  price the same trip the same way. Rule documented in the
  `discover.ts` and `discoverKb.ts` headers.
- **Dates always handed off.** "Start planning" only passed start/end
  when a start date was set, so a no-date search prefilled Create Trip
  with its Mar 14–18 fallback (5 days) while the budget carried over
  was priced for the 4 days searched. It now always passes start/end:
  default start 2027-03-14 (same as Create Trip's own fallback),
  end = start + days − 1.
- **Weather "Cool" now scores.** The schema accepted it but `scoreKb`
  only scored warm/cold, so the control did nothing. `discoverKb`
  gained a `cool` flag per destination (the mild-climate places:
  Prague, Lisbon, Porto, Amsterdam, Athens — from their weather
  notes), scored +1 like warm/cold.
- **Re-verification (local, 10 Dec 2026):** root build exit 0, web
  23/23 pages, API `tsc` clean. €350 / 4 days / Germany now returns
  Budapest €280, Prague €305, Krakow €256, Ljubljana €315, Porto
  €330 — all 5 fit, every total equals its parts, Prague stay €105
  (3 nights); Lisbon (€370, €20 over) drops out of the top 5.
  €200 / 4 days → cheapest Krakow €256, heading "None fit … €56
  over". 1-day trip → stay €0, totals still sum. Weather cool
  reorders the list (Prague first, Lisbon enters the top 5).
  Playwright (18 checks): form submit → 5 cards, heading + fits
  line, 5 fits pills, "Stay · 3 nights" ×5, no-start-date "Start
  planning" prefills Create Trip Mar 14–17 with €280 budget and
  "≈ €70/day over 4 days" on step 2, zero overflow at 1440px and
  390px. Greps: 0 `font-bold`, 0 "Showing saved data" in touched
  files. Store untouched — canonical state verified (5 trips, 9
  places). Live Gemini path still NOT tested (no key in this VM).

## Verification pass (10 Dec 2026) — independent check of the rebuild, before the push

- **Scope:** full diff of `347f771` re-read file by file; every user-facing
  screen in `apps/web` checked from the code; all four flows re-run live
  against the local API (seed → one API process, port 4000; web on 3100);
  mobile 390px + desktop 1440px in Playwright (cached Chromium); Budget
  traced number by number; stale-after-action audit on every feature.
- **Builds:** root `npm run build` 22/22 pages; API `npx tsc --noEmit`
  clean; web `tsc --noEmit` clean.
- **Flow results (45/47 automated checks pass; the 2 "fails" are wrong
  test expectations, not app bugs — see below):**
  - Budget: total 800 / spent 312 / estimated 740; Total − Spent =
    Remaining 488; perCategory sums to spent; estimate split sums to
    total; splits sum to spent; share 156; owes €28. Add Flights €120 →
    spent 432, Flights 120, splits 304/128, owes €88 (fixed in `df14d68`;
    before the fix splits stayed 184/128 and owes stayed €28 — the exact
    "one thing makes sense, other change" bug Noor reported). Delete →
    back to 312/184/128. Tiny €50 budget: estimate split still sums to 50.
  - Inbox: paste Roscioli link → prefilled → confirm → Saved Place →
    Add to itinerary 15:00 Day 1 → entry on the Rome itinerary.
  - Create Trip AI (Marrakech): 3 days, source `offline` (honest — no
    LLM key in this VM), estimate sums to 600, zero "Rome" words; created
    trip total 600 = Budget page total 600; cover auto-resolved.
  - Regenerate on Rome: 200, 5-day plan; Day 1 kept 09:00 Sant'Eustachio
    / 10:00 Pantheon / 12:30 Roscioli, no duplicate stops (fixed in
    `df14d68`; before the fix Day 1 showed each stop twice).
  - Covers: India → Taj Mahal, Lahore → Badshahi Mosque. Lahore AI Day 1
    first entry is Badshahi Mosque (at 10:00, not 09:00 as the rebuild
    report claimed — corrected here).
  - Signed out: AI plan and trips both return 401; Trip page shows
    "Sign in to see this trip" + Sign in button (fixed in `df14d68`;
    before it said "ROAM API is unreachable.").
- **Fixes in local commit `df14d68`** (8 files, NOT pushed): splits
  updated by expense add/delete (`routes/budget.ts`); "Estimated total
  €740" card replaced by live "Planned activities" (`activitiesCostEur`,
  €229 for Rome) and Donut legend likewise (`BudgetCharts.tsx`,
  `budget/page.tsx`, `trips/[id]/page.tsx`) — the stored 740 was a stale
  seed number that disagreed with the estimate split (sums to 800);
  Trip page no longer invents Sara member / vote counts / Sara comment /
  "Elena Petrova" connection (`trips/[id]/page.tsx`); Overview greets
  the signed-in user by name; `USER` email corrected to
  `noor.fatima@example.com`; Settings stale seed comment corrected.
- **Judged leftovers:**
  - (a) Buddies/Connections/Messages/Bookings still show seed data when
    the API is down — NOT fixed, accepted for this push: it is demo
    content on social pages (not trip/budget data), the rebuild's core
    promise (no fake trip data) is kept, and removing it needs real
    empty-state design + a decision on what a new user sees. Flagged as
    the next cleanup, not a launch blocker.
  - (b) Expense add/delete not updating splits — FIXED in `df14d68`,
    no longer a leftover.
- **Stale-after-action audit:** Inbox, Planning (add/delete entry, vote,
  comment, invite, cover, regenerate), AI, Reminders (optimistic with
  rollback), Calendar, Saved Places, Settings all update together or
  roll back on failure. Only staleness found was the Budget splits
  (fixed) and the Regenerate duplicates (fixed). One remaining nit:
  the Budget category bar can show "Transport €47 spent of €0
  estimated" — real spending in a category the plan priced at €0;
  honest, but the €0 estimated looks odd.
- **Mobile/desktop:** all 17 pages + signed-in trip page, 390px and
  1440px, `scrollWidth` == viewport — zero horizontal overflow.
- **Greps:** 0 `font-bold`, 0 "Showing saved data", 0 `href="#"`; only
  TODOs are the pre-existing email-provider TODOs in `auth.ts`.
- **Cleanup:** API + web stopped, test rows removed, re-seeded to
  canonical state and verified: 5 trips, Rome Day 1 09:00 Sant'Eustachio
  / 10:00 Pantheon / 12:30 Roscioli, Rome budget 800/312/740, 9 places,
  11 reminders, 4 inbox, 0 expenses, 0 comments, 0 votes. Working tree
  clean except untracked `PRODUCT_VISION.md` (pre-existing). Local head:
  `df14d68` on top of `347f771`. **Nothing pushed.**
