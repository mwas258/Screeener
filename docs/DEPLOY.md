# Deploying Arbitrage Finder

One list of every setting lives in `scripts/env-spec.json` (also as `.env.example`). Run `npm run check:env` any time to see which are set and which are missing (names only, never values).

**Required everywhere:** `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. Everything else is optional and turns a feature on (payments, sign-in providers, ads...).

| Host | How |
|---|---|
| **Vercel** | Import the repo. `vercel.json` already sets build, output and API. Add the variables under Project > Settings > Environment Variables, then redeploy. |
| **Render** | New > Blueprint > pick the repo (`render.yaml` is read). It lists every variable; fill in the ones you use (the rest can stay empty). |
| **Railway / Fly.io / Cloud Run / any VPS** | Uses the `Dockerfile`: `docker build -t arbitrage-finder . && docker run -p 3000:3000 --env-file .env arbitrage-finder`. Or without Docker: build command `npm install && npm run build`, start command `npm start`. |
| **Cloudflare (Pages / Workers Builds)** | Cloudflare runs the website only (static); `wrangler.jsonc` is included so the deploy works as-is (build command `npm run build`, deploy command `npx wrangler deploy`). The Android APK is too big for Cloudflare (25 MiB limit) so `public/.assetsignore` leaves it out there; the download button still points to the Vercel site. Host the API on Render/Railway, then set the build variable `VITE_API_BASE_URL=https://your-api-host`. On the API host set `ALLOWED_ORIGINS=https://your-pages-domain`. |

Notes
- Build-time variables (`VITE_*`) are baked into the website: change them, then redeploy/rebuild.
- Set the same variables once per host. Keep a copy of your `.env` in a password manager, never in GitHub.
- Health check URL: `/api/health` (shows which required settings are missing).
- Database tables: run `supabase/migrations/001`...`005` once in the Supabase SQL editor.
