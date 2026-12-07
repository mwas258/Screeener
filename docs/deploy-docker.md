# Running the API on Docker / Render (needed before live Screener Fast)

Vercel stops a request after 60 s and keeps nothing in memory. Live Screener Fast must keep running
(place both orders, watch fills, recover, honour the emergency stop), so run the API on an always-on host.

What moves: only the Express server (`server.ts`). Website stays on Vercel, data stays in Supabase.

## 1. Deploy (Render, simplest)
1. render.com > New > Blueprint > pick `mwas258/Screener`. It reads `render.yaml` (plan **free**, no payment).
2. Fill the env vars it asks for. Same values as Vercel, plus `SCREENER_FAST_ENC_KEY` (64 hex chars,
   `openssl rand -hex 32`). Set `APP_URL=https://screeneri.vercel.app`.
   Do **not** set `SCREENER_FAST_LIVE`.
3. Wait for `/api/health` to return OK. Note the URL, e.g. `https://screeneri-api.onrender.com`.

Any other host: `docker build -t screeneri . && docker run -p 3000:3000 --env-file .env screeneri`.

### Free plan: keep it awake
Render free sleeps after 15 minutes without traffic (first request then takes ~1 min). Fix: create a free
monitor at uptimerobot.com (or cron-job.org) that opens `https://YOUR-HOST/api/health` every 5 minutes.
One free service has enough monthly hours to stay on all month. Paper mode is fine on this.
For **live** trading switch the plan to `starter` (paid): a free host can restart or sleep mid-trade.

## 2. Point the website at it (keeps login cookies same-origin)
In `vercel.json`, replace the first rewrite with:
```json
{ "source": "/api/(.*)", "destination": "https://YOUR-HOST/api/$1" }
```
Redeploy. The site keeps calling `/api/...` on screeneri.vercel.app and Vercel forwards it. The 60 s limit
no longer applies because the work runs on your server.

## 3. Point the Android app at it
GitHub repo > Settings > Secrets and variables > Actions > Variables > new `API_URL` =
`https://YOUR-HOST/api`. Re-run "Build Android APK" and install the new APK.

## 4. Payment and Google callbacks
Update PayHero callback URL and any webhook to `https://screeneri.vercel.app/api/...` (still works through
the rewrite) or the host directly.

## 5. Going live later (only after paper mode is proven)
Set `SCREENER_FAST_LIVE=true` on the host, turn on "Enable live trading" in Screener Fast settings, save a
trade-only exchange key (withdrawals disabled). Live adapters are untested against real exchanges: start with
the smallest amounts.

## Database functions and Edge Functions
- `supabase/migrations/009_database_functions.sql`: run once in the SQL editor. The API uses it for atomic chat likes and
  Screener Fast daily usage (falls back to the old path if it is not installed), plus admin-only
  `GET /api/admin/stats` and `POST /api/admin/purge` (deletes chat older than 30 days and resolved tickets older than 180; only an admin triggers it, nothing runs on a schedule).
- `supabase/functions/health` and `supabase/functions/admin-stats`: optional Supabase Edge Functions, deployed by pasting
  the file in Dashboard > Edge Functions. Instructions are at the top of each file.
