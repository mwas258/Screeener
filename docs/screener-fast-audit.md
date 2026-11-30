# Screener Fast: audit, architecture and status

## Existing architecture (reused, not rebuilt)
- **Frontend:** Vite + React web app (`src/`), Expo (React Native) Android app (`apps/mobile`). Shared types in `packages/shared`.
- **Backend:** one Express app (`server.ts`) deployed on Vercel as a single serverless function (`api/index.js`, `maxDuration` 60 s); also runnable as a normal Node server (`server.mjs`, Dockerfile, render.yaml).
- **Database:** Supabase (Postgres) through `apps/api/src/services/db.ts` (service-role key, server only). Migrations in `supabase/migrations`.
- **Auth:** own JWT (Bearer header or HttpOnly `af_session` cookie); Google sign-in; admin role from `ADMIN_EMAILS` + verified email.
- **Exchange data:** `crypto-arbitrage-service.ts` `getClient()` (ccxt public clients), `fill-check-service.ts` (order-book VWAP walk), scanner `/api/opportunities`, calculator tab.

## What Screener Fast reuses
| Need | Reused |
|---|---|
| Exchange clients, order books | `getClient()` (ccxt) via `fast/runtime.ts` book provider |
| Scanner selection | scanner results passed to the console as the owner's picker |
| Auth / admin gate | `adminMiddleware`, session cookie |
| Persistence | `db.ts` helpers, `sf_*` tables (migrations 007, 008) |
| UI | existing navigation (Profile entry), ExchangeLogo, theme |

## Calculator note
The existing calculator (`fill-check-service`) answers "can this size fill?". Screener Fast needs more (two-sided VWAP, per-leg fees, exchange precision/minimums, unknown-fee handling, balances), so `fast/profitability.ts` is a dedicated service built on the same walk-the-book method. It does not replace or change the existing calculator, which still serves the Calculator tab.

## Files (server) `apps/api/src/services/fast/`
`profitability.ts` (VWAP, fees, slippage, precision) · `qualification.ts` (pure rule checks, structured pass/fail) · `state-machine.ts` · `engine.ts` (request, reprice, confirm, run, reconcile, recover, emergency stop) · `adapter.ts` (Paper and ccxt adapters) · `store.ts` (memory + Supabase) · `vault.ts` (AES-256-GCM) · `settings.ts` · `runtime.ts` (wiring, connections). Routes: `/api/fast/*` in `server.ts`. UI: `src/components/ScreenerFastView.tsx`, `apps/mobile/app/fast.tsx`. Tests: `tests/screener-fast.test.ts` (`npm run test:fast`).

## Database (names use the `sf_` prefix)
`sf_settings`, `sf_connections`, `sf_executions` (unique `(user_id, idempotency_key)`), `sf_orders`, `sf_fills`, `sf_events`, `sf_qualification_checks`, `sf_daily_limits`, `sf_engine`. RLS on, no anon access. The engine currently stores each execution (with its orders, events and report) as one JSON record in `sf_executions`; the separate `sf_orders / sf_fills / sf_events / sf_qualification_checks` tables exist for reporting but are **not yet populated** by the engine.

## Risks and limitations (honest list)
1. **Serverless.** A request that places orders and waits for fills must finish inside Vercel's 60 s limit. Orders are immediate-or-cancel with a short per-order timeout, so normal executions finish in seconds, but a hung exchange call can be cut off mid-trade. The engine records its intent before sending and reconciles from the exchange afterwards, but a production live setup should run on a persistent worker (the repo already ships a Dockerfile / `render.yaml`). **Recommendation: run live trading on the Docker/Render deployment, not on Vercel.**
2. **Live adapters are untested against real exchanges.** The ccxt adapter is written and unit-tested only through the paper adapter and mocked failures. Do not enable live trading until each exchange has been verified with a tiny amount (or exchange testnet where one exists).
3. **Paper wallets** live in server memory and reset on restart.
4. **Emergency stop** raises the stop flag immediately (without waiting for any in-flight request), cancels unsent reviews, tries to cancel any order that may still be resting, and reports orders it could not cancel plus unmatched exposure. It never liquidates holdings. Because orders are immediate-or-cancel, there is normally nothing resting to cancel.
5. **Notifications:** the dashboard shows an "attention" count (unhedged / recovery executions). There is no push or email alert yet.
6. **Exchange support** is limited to exchanges ccxt supports with spot trading; each must be tested before use.
7. **Withdrawals:** no withdrawal code exists. Keys are required to be trade-only; exchanges that cannot report withdrawal permission need the owner's written confirmation in the connection form.
