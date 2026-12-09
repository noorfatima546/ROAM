# ROAM — Deploying to production (Vercel + Render + Neon)

**Target architecture**

| Piece | Where | Free tier |
|---|---|---|
| Frontend (Next.js, `apps/web`) | Vercel | Hobby (free) |
| API (Node/Express, `apps/api`) | Render | Free |
| Database (Postgres) | Neon | Free |

**Status: prepared, not live yet.** Everything in this repo is ready for deployment, but there is no live URL yet — that needs Noor's own GitHub, Vercel, Render and Neon accounts (see "Remaining blockers" at the bottom). No accounts have been created and nothing has been pushed anywhere.

**What you need before you start:** a GitHub account, and about 30–45 minutes. You will create free accounts on Neon, Render and Vercel as you go. Keep the three dashboard tabs open — you will copy URLs between them.

**Files involved (already in this repo):**
- `apps/web/vercel.json` — tells Vercel this is a Next.js project. The Vercel project's **Root Directory must be `apps/web`**.
- `render.yaml` (repo root) — Render Blueprint for the API service (`roam-api`, health check `/health`). Owned by the API side.
- `apps/api/Dockerfile` and `apps/api/prisma/schema.postgres.prisma` — the API's production Postgres setup. Owned by the API side.
- `scripts/generate-jwt-secret.mjs` — generates the API's `JWT_SECRET`.
- There is deliberately **no `vercel.json` at the repo root**. The Vercel project points at `apps/web` as its Root Directory, so Vercel reads `apps/web/vercel.json` there. A root `vercel.json` would conflict with that setup — do not add one.

---

## Step 1 — Push the FULL code to GitHub

The repo is currently **local only** (branch `main`, no remote, nothing pushed).

> **⚠️ Do NOT upload files one by one in the GitHub website.**
> Noor's repo `https://github.com/noorfatima546/ROAM` currently contains **only `render.yaml`** (one commit, "Add files via upload"). Render cannot build ROAM from that — it needs the whole monorepo: `apps/web/`, `apps/api/`, `packages/shared/`, `package.json`, `render.yaml`, everything. Uploading single files in the web UI will never give you that. Push the full repo from the terminal instead — that **replaces** the single-file upload with the complete codebase, which is what you want.

1. The GitHub repo already exists: `https://github.com/noorfatima546/ROAM` (created by Noor). Do **not** create a second one.
2. In a terminal, from `~/workspace/roam/`:
   ```bash
   git remote add origin https://github.com/noorfatima546/ROAM.git
   git push -u origin main
   ```
   Run `git remote add origin …` only once — if it says `remote origin already exists`, skip it and just run `git push -u origin main`. If GitHub asks you to sign in, use your GitHub account (browser sign-in / personal access token — never share the token with anyone).
3. Check on GitHub that the files are there — you should see `apps/`, `packages/`, `render.yaml`, `DEPLOY.md`, `README.md`, and more, not just `render.yaml`. Never commit a real secret: `.env` files are git-ignored, and the `.env.example` files contain placeholders only.

## Step 2 — Create the Neon Postgres database (free tier)

1. Sign up at Neon (neon.tech) with your GitHub account.
2. Create a **new project** (any name, e.g. `roam`), region closest to you, Postgres version default.
3. Inside the project, create a database (default name `neondb` is fine).
4. On the project dashboard, find **Connection Details / Connection string**. Neon shows two connection strings:
   - **Pooled** (contains `-pooler` in the hostname, e.g. `...-pooler....neon.tech`) — **use this one** for `DATABASE_URL`. Pooling reuses connections, which matters because Render's free tier and serverless-style restarts open many short-lived connections.
   - **Direct** (no `-pooler`) — only for one-off admin work / migrations run from your own computer. Do not use it as the app's `DATABASE_URL`.
5. Copy the pooled string. It looks like:
   ```
   postgresql://<user>:<password>@<host>-pooler.<region>.aws.neon.tech/<database>?sslmode=require
   ```
   Keep `?sslmode=require` at the end. You will paste this into Render in Step 3.

## Step 3 — Create the Render API service

1. Sign up at Render (render.com) with your GitHub account.
2. **Option A — Blueprint (recommended):** Dashboard → **New → Blueprint**, pick the `roam` GitHub repo. Render reads `render.yaml` at the repo root and creates the `roam-api` service with:
   - Health check path `/health`
   - Env vars `NODE_ENV`, `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`
   - Build: `npm install --include=dev && npx prisma generate --schema prisma/schema.postgres.prisma && npm run build`
   - Start: `sh start-prod.sh` — this runs `prisma db push` + the idempotent seed (only when `DATABASE_URL` is a Postgres URL), then starts the API. See `apps/api/start-prod.sh`.
   - **No pre-deploy command** — Render does **not** support `preDeployCommand` on the Free plan. An earlier version of this repo used one and Render rejected it ("pre-deploy command is not supported for free tier services"). The build/start split above is the Free-tier replacement; do not re-add `preDeployCommand` to `render.yaml`.
3. **Option B — Manual web service** (use this if the Blueprint import does not offer `render.yaml`): Dashboard → **New → Web Service**, pick the `roam` repo, then set:
   - **Root Directory:** `apps/api`
   - **Build Command:** `npm install --include=dev && npx prisma generate --schema prisma/schema.postgres.prisma && npm run build`
   - **Start Command:** `sh start-prod.sh`
   - **Pre-deploy Command:** leave blank — it is not supported on the Free plan. The start script does the db push + seed instead (see above).
   - **Health Check Path:** `/health`
4. Set these **Environment Variables** on the service (Render dashboard → service → Environment):
   - `NODE_ENV` = `production`
   - `DATABASE_URL` = the pooled Neon string from Step 2
   - `JWT_SECRET` = generate one now — from the repo root run:
     ```bash
     node scripts/generate-jwt-secret.mjs
     ```
     Paste the printed line as the value. Never reuse the local dev secret (`dev-secret-change-me`) and never commit the generated secret to git.
   - `CORS_ORIGIN` = leave blank / a placeholder for now — you fill this in **after** the Vercel deploy in Step 5, then redeploy the API. The API will not accept browser requests from the Vercel site until this matches.
   - `GEMINI_API_KEY` = optional, see Step 3b below — the free primary LLM. Leave unset for now if you want — ROAM still plans trips with its built-in offline planner (and OpenAI if set).
5. Deploy. The first build takes a few minutes. The API URL will be something like `https://roam-api-XXXX.onrender.com` — copy it; you need it in Step 4. (The `XXXX` part is whatever Render assigns; your real URL will have real characters there.)
6. Check the deploy logs: Prisma generate/push and the seed must succeed. If Prisma generate fails, see Troubleshooting.

## Step 3b — Enable real AI planning with Gemini (free tier — primary, recommended for B2C)

Without a key, ROAM plans trips with its built-in offline planner: curated day-by-day plans for Rome, Lisbon, Kyoto, Lahore and Porto, and a generic city-neutral plan for anywhere else. That works, but it is not a real LLM — it cannot plan a city it does not know in detail.

With a Gemini key, `POST /ai/plan` calls Gemini (model `gemini-3.5-flash-lite` by default — `gemini-2.5-flash` was retired for new AI Studio projects in late 2026 and returns HTTP 404 for new keys) instead, chunked at most 4 days per call, with OpenAI (if set) and then the offline planner kept as per-chunk fallbacks if Gemini fails or times out — so a failed AI call never silently shows another city's plan.

1. Create a **free** key at **Google AI Studio: https://aistudio.google.com/app/apikey** (sign in with your Google account — **no credit card needed**). The free tier has daily request limits that vary by model — check the quotas in AI Studio. Hitting the daily limit just falls back to the offline planner for that plan; it never breaks a trip.
2. In Render → `roam-api` → **Environment**, add:
   - `GEMINI_API_KEY` = the key you just created (paste it there — **never** put it in chat, in git, or in a `.env` file you commit)
   - `GEMINI_MODEL` = `gemini-3.5-flash-lite` (optional — that is the default if you leave it unset; if you already set `gemini-2.5-flash` in Render, change it to this — the old model 404s for new keys)
3. Save — Render redeploys the API.
4. How to tell it worked: create a trip for a city the offline planner does **not** know in detail — e.g. **Marrakech** — and ask ROAM AI to plan it. With Gemini enabled you get a real Marrakech plan (Jemaa el-Fnaa, Koutoubia, souks…); without the key you get the generic "old town / main square" plan. The API also logs `provider=gemini` vs `provider=openai` vs `provider=offline` in the Render logs for each plan.
5. To go back to the offline planner, delete `GEMINI_API_KEY` from Render and redeploy — no code change needed.

### OpenAI as an optional fallback (paid — not the primary)

OpenAI was the first LLM integrated, and it is kept as a fallback if Gemini is unset or a Gemini chunk fails. OpenAI has **no permanent free tier** and requires a payment method, so it is not the primary for a free build. If you want it as well: create a key at **https://platform.openai.com/api-keys** (billed to your OpenAI account — `gpt-4o-mini` costs cents per trip plan), add `OPENAI_API_KEY` (and optionally `OPENAI_MODEL` = `gpt-4o-mini`, the default) in Render → `roam-api` → Environment, and redeploy. Provider order is Gemini → OpenAI → offline.

## Step 4 — Create the Vercel project (frontend)

1. Sign up at Vercel (vercel.com) with your GitHub account.
2. **Add New → Project → Import** the `roam` GitHub repo.
3. Set these **before** deploying:
   - **Framework Preset:** Next.js (Vercel usually detects this automatically)
   - **Root Directory:** `apps/web` ← important. Do not leave it as the repo root: the Next.js app lives in `apps/web`, and the root has no Next.js project.
   - **Build / Install commands:** leave as Vercel's defaults (`npm install`, `npm run build` / `next build`). Do not add root-level commands — Vercel runs them inside `apps/web`.
4. **Environment Variables** (Settings → Environment Variables, or the import screen):
   - `NEXT_PUBLIC_API_URL` = `https://<your-render-api-url>/api`
   
     Example (placeholder — use your real Render URL from Step 3): `https://roam-api-XXXX.onrender.com/api`. It must end in `/api`.
5. Click **Deploy**. When it finishes, Vercel gives you a URL like `https://roam-XXXX.vercel.app` — copy it; you need it in Step 5.

> **Note:** `NEXT_PUBLIC_*` variables are baked into the frontend at build time. If you change `NEXT_PUBLIC_API_URL` later, you must **redeploy** in Vercel for it to take effect — saving the variable alone is not enough.

### Verify the live deployment is actually the latest code (do this after every push)

A GitHub push does **not** guarantee Vercel served it yet. If the live site still shows old behaviour (e.g. a Rome cover on Lahore, Rome defaults in Create Trip), check this first:

1. Vercel → project → **Deployments** tab. The top deployment should say **Ready**, its **Commit** should be the latest commit on GitHub `main` (check https://github.com/noorfatima546/ROAM/commits/main — the SHA at the top), and its time should be after your push.
2. If the top deployment is an older commit, or says **Failed / Canceled**: open it, read the build log, fix the error, then use **⋯ → Redeploy** on the latest deployment.
3. If there is **no deployment at all after your push**: Vercel is not auto-deploying from GitHub. Check **Settings → Git** — the repo must be connected and auto-deploy on pushes to `main` must be on. (Pushes made via the GitHub API are normal commits on `main` and should trigger a deployment exactly like a `git push` does — if they don't, the Git integration is the problem, not the code.) As a workaround, **Deployments → ⋯ → Redeploy** the latest deployment, or trigger a manual deploy from the dashboard.
4. After setting/changing `NEXT_PUBLIC_API_URL`, **redeploy** (step 3) — the value is baked at build time. Then open the live site and check the Overview banner: if it says "Showing saved data — connect the ROAM API", the frontend still cannot reach the API (wrong `NEXT_PUBLIC_API_URL`, Render asleep, or CORS — see Troubleshooting).
5. Live URLs (Dec 2026): frontend https://roam-pyeg-pzfvj79oa-roam-234a.vercel.app, API https://roam-api-cng6.onrender.com — `NEXT_PUBLIC_API_URL` must be `https://roam-api-cng6.onrender.com/api`, and Render `CORS_ORIGIN` must be exactly `https://roam-pyeg-pzfvj79oa-roam-234a.vercel.app`.

## Step 5 — Point the API at the Vercel site (CORS), then redeploy the API

1. In Render, open the `roam-api` service → **Environment**.
2. Set `CORS_ORIGIN` to your exact Vercel URL from Step 4, e.g. `https://roam-XXXX.vercel.app` (no trailing slash, no `/api`).
3. Save — Render redeploys the API automatically. Wait for the deploy to finish (status **Live**).
4. If you later change the Vercel domain (e.g. add a custom domain), update `CORS_ORIGIN` to match and redeploy again.

## Step 6 — Seed / verify the data, and secure the demo login

**Seeding:** the start script in Step 3 (`start-prod.sh`) runs `prisma db push` + `npm run seed` every time the API starts (only when `DATABASE_URL` is a Postgres URL), so the database should contain the demo data (5 trips, 11 reminders, 4 inbox items, 8 places). If it did not run, or you want to re-seed:
- Render dashboard → `roam-api` service → **Shell** tab, then run `npm run seed`.
- Seeding is **idempotent**: running it again does not duplicate trips — it resets the demo data to the known starting state. (Anything you created by hand in the live app and did not want to lose would be reset too, so only re-seed deliberately.)

**Demo login — ⚠️ change this before sharing the link:**
- The seeded demo account is `noor.fatima@example.com` / `roam-demo-123`. It exists so you can click around immediately, but **anyone with the link and that password could log in as Noor**.
- **Change the demo password before sharing the link:** sign in as the demo user, go to **Settings → Password & security → Change password** (`PATCH /auth/me/password` — added Dec 2026). The seed does not reset passwords, so a changed demo password survives re-seeds. Or register a **new real account** for yourself instead — **/login → Create account** (your name, your real email, a strong password) — and use that going forward. Do not share the demo password with anyone.
- **Forgot password:** `/forgot-password` + `/reset-password` exist, but **no reset email can be delivered yet — no email provider is connected**. The API stores a real single-use reset token (1 hour, SHA-256 hash stored); sending the link needs an email provider (Resend / SendGrid, your choice). Until then, signed-in users change their password in Settings.

## Step 7 — Verify checklist

Work through this on the live Vercel URL, in order. Tick each one off:

- [ ] **API health:** open `https://<your-render-api-url>/health` in a browser — it should return `{"status":"ok", ...}`. (First request on Render's free tier can take ~50 seconds — the service sleeps when idle. See Troubleshooting.)
- [ ] **Login:** sign in at `/login` with your real account (or the demo account — change its password first, Settings → Password & security).
- [ ] **Trips load:** My Trips shows **5 trips** (Rome, Lisbon, Kyoto, Lahore, Porto).
- [ ] **Day-by-day timeline:** open the **Rome** trip, Day 1 shows **09:00 Sant'Eustachio Il Caffè, 10:00 Pantheon, 12:30 Roscioli Salumeria**.
- [ ] **AI plan:** create a test trip for **Porto, 10–20 Dec 2027 (11 days)** with preferences — it should generate 11 days of plan without timing out. (Delete the test trip afterwards if you do not want it.)
- [ ] **Real AI (if you set `GEMINI_API_KEY` in Step 3b):** create a test trip for **Marrakech** — a city the offline planner does not know in detail — and ask ROAM AI to plan it. You should get a real Marrakech plan (Jemaa el-Fnaa, Koutoubia, souks…), not the generic "old town / main square" plan. Without the key, the generic plan is expected. (OpenAI, if set, is the fallback after Gemini.)
- [ ] **City-matched cover:** the **Lahore** trip cover is the **Badshahi Mosque**, not a generic/wrong-city photo.
- [ ] **Add to itinerary:** from Saved Places, pick a place → **Add to itinerary**, choose a day/time → it appears in that trip day's timeline.
- [ ] **Budget expense:** open Rome → Budget → add an expense (e.g. €10 Food) → the spent total goes up; delete it → it goes back down.

If everything ticks off, ROAM is live. 🎉

## Troubleshooting

| Problem | What it means / what to do |
|---|---|
| **"pre-deploy command is not supported for free tier services"** | Your `render.yaml` (or the Render service settings) still has a `preDeployCommand`. Render Free does not support it. Fix: use the current `render.yaml` from this repo — it has **no** `preDeployCommand`; db push + seed run in `start-prod.sh` instead. In Render, delete any Pre-deploy Command in the service settings, make sure the repo on GitHub is the **full** push (Step 1 — if GitHub only has `render.yaml`, Render is reading the old file), then redeploy. |
| **Render build fails / "cannot find module" / only `render.yaml` is in the repo** | The GitHub repo does not contain the full codebase (e.g. only `render.yaml` was uploaded via the web UI). Render cannot build ROAM from that. Push the full repo from `~/workspace/roam/` — `git remote add origin https://github.com/noorfatima546/ROAM.git` (once only) then `git push -u origin main` — and check on GitHub that `apps/`, `packages/` and `package.json` are all there. |
| **Prisma generate fails on Render** (build log mentions `prisma generate` / engine download / `ECONNRESET`) | Prisma could not download its database engine during the build. This is the same failure seen locally in this VM — production validation of the Postgres schema happens on Render, not here. First retry the deploy (transient network blip). If it keeps failing, check the build log's exact error: a missing `schema.postgres.prisma` / wrong `--schema` path is a repo problem; an engine-download failure is a Render-network problem — try redeploying, and if it persists, run the generate/push steps from the Render Shell tab instead (see Step 6). |
| **CORS errors in the browser** (`Access-Control-Allow-Origin`, `Failed to fetch`, API calls failing only from the Vercel site but `/health` works) | `CORS_ORIGIN` on Render does not exactly match the Vercel URL (Step 5). It must be the site origin only — `https://<your-app>.vercel.app`, no trailing slash, no `/api`. Fix it in Render → Environment, save, wait for redeploy, then hard-refresh the Vercel site. |
| **First request is very slow (~50 s) or times out, then works** | Normal on Render's **free tier**: the service sleeps after ~15 minutes idle and wakes on the next request. Wait and retry — it is not broken. (The Vercel frontend itself does not sleep.) |
| **Changed `NEXT_PUBLIC_API_URL` in Vercel but the site still calls the old API** | `NEXT_PUBLIC_*` vars are baked in at build time. After changing one, **redeploy** in Vercel (Deployments → ⋯ → Redeploy). Saving the variable alone does nothing. |
| **Demo data looks wrong / duplicated after a re-seed** | Re-seeding resets demo data to the known starting state (5 trips, Rome budget €312, 11 reminders). It is idempotent — it will not duplicate trips. If numbers still look off, check you are looking at the live site (not `localhost:3000`) and that the API URL in Vercel points at Render, not localhost. |
| **Vercel build fails** | Check the Vercel build log. Common cause: Root Directory left as the repo root instead of `apps/web`. The web build was verified locally (`npm run build` in `apps/web`, 19/19 pages) before deployment prep. |
| **Login fails with "ROAM API is unreachable"** | The frontend cannot reach the API: check `NEXT_PUBLIC_API_URL` in Vercel (must be the Render URL + `/api`, not `localhost`), and check the Render service is Live (not still deploying or asleep — wait ~50 s and retry). |
| **Live site shows old code / wrong-city cover / Rome defaults after a GitHub push** | The Vercel deployment is stale — see "Verify the live deployment" above (Step 4): check the Deployments tab commit SHA vs GitHub `main`, redeploy, and check `NEXT_PUBLIC_API_URL`. Also check you are not looking at a cached page (hard refresh) or at `localhost:3000` by mistake. |
| **Live API `/health` says `dbMode: "local-store"`** | `DATABASE_URL` is missing or not a Postgres URL on Render — the API fell back to the ephemeral JSON store and live data will not survive restarts. Paste the **pooled Neon** connection string as `DATABASE_URL` in Render → Environment, redeploy, and re-check `/health` — it must say `dbMode: "prisma"`. Do not launch to real users until it does. |
| **Lahore (or another trip) shows a broken cover image** | The old frontend Lahore cover was a dead Unsplash URL (404, fixed Dec 2026 — now the verified Badshahi Mosque Wikimedia URL). If you still see a broken image, you are on the stale Vercel deployment (see above) or the trip was saved with the old URL — open the trip → Change cover photo → "ROAM photo of Lahore". |

## Costs (all free tiers)

- **Vercel Hobby (free):** enough for this app — generous bandwidth/build minutes for a personal project. If the site ever got very busy you would hit Hobby limits, but for Noor + friends testing it, it is free.
- **Render Free:** the API runs free, but the service **sleeps after ~15 minutes without traffic** (first request after sleep takes ~50 s to wake up) and Render gives limited free build minutes per month. No card required for the free tier.
- **Neon Free:** free Postgres with a storage/usage allowance (a few GB, plenty for ROAM's demo data) and a limit on simultaneous connections — which is why Step 2 uses the **pooled** connection string. No card required for the free tier.
- **Total: €0 / month** on these tiers. The only paid step would be a custom domain (optional, bought separately) or upgrading a tier later if the app outgrows the free limits.

## Remaining blockers (before a live URL exists)

1. **GitHub:** Noor's repo is `https://github.com/noorfatima546/ROAM` — it currently contains **only `render.yaml`** (single-file upload). The full monorepo must be pushed from `~/workspace/roam/`: `git remote add origin https://github.com/noorfatima546/ROAM.git` (once only) then `git push -u origin main`. That push replaces the single-file upload with the complete codebase.
2. **Accounts:** Noor's own GitHub, Neon, Render and Vercel accounts (all free; no accounts were created during prep).
3. **API-side files:** `render.yaml`, `apps/api/Dockerfile`, `apps/api/prisma/schema.postgres.prisma` and the `prisma:generate:postgres` / `prisma:push:postgres` scripts are in the repo (verified: Blueprint service `roam-api`, health check `/health`, build `npm install --include=dev && npx prisma generate --schema prisma/schema.postgres.prisma && npm run build`, start `sh start-prod.sh` which runs db push + seed then `node dist/index.js`). **No `preDeployCommand`** — Render Free does not support it (see Troubleshooting). One note: `render.yaml` sets `JWT_SECRET` to `generateValue: true`, so Render can auto-generate it — the `scripts/generate-jwt-secret.mjs` script is still the way to create one yourself if you prefer to paste your own value.
4. **Postgres validation:** `prisma generate` cannot download engine binaries in this VM, so the Postgres schema has **not** been validated here — first real validation happens on Render/Neon (Step 3).
5. **Demo password:** change it in the app before sharing the link — sign in as the demo user → Settings → Password & security (Step 6). Or register a real account at `/login` and use that instead.
