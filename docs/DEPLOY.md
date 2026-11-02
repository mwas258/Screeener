# Deploying Arbitrage Finder

One list of every setting lives in `scripts/env-spec.json` (also as `.env.example`). Run `npm run check:env` any time to see which are set and which are missing (names only, never values).

**Required everywhere:** `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. Everything else is optional and turns a feature on (payments, sign-in providers, ads...).

| Host | How |
|---|---|
| **Vercel** | Import the repo. `vercel.json` already sets build, output and API. Add the variables under Project > Settings > Environment Variables, then redeploy. |
| **Render** | New > Blueprint > pick the repo (`render.yaml` is read). It lists every variable; fill in the ones you use (the rest can stay empty). |
| **Railway / Fly.io / Cloud Run / any VPS** | Uses the `Dockerfile`: `docker build -t arbitrage-finder . && docker run -p 3000:3000 --env-file .env arbitrage-finder`. Or without Docker: build command `npm install && npm run build`, start command `npm start`. |
| **Cloudflare Pages** | Cloudflare runs the website only (static). Host the API on Render/Railway, then set on Pages: build command `npm run build:web`, output `dist`, and the build variable `VITE_API_BASE_URL=https://your-api-host`. On the API host set `ALLOWED_ORIGINS=https://your-pages-domain`. |

Notes
- Build-time variables (`VITE_*`) are baked into the website: change them, then redeploy/rebuild.
- Set the same variables once per host. Keep a copy of your `.env` in a password manager, never in GitHub.
- Health check URL: `/api/health` (shows which required settings are missing).
- Database tables: run `supabase/migrations/001`...`005` once in the Supabase SQL editor.
