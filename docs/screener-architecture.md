# Screener engine: audit and architecture

## Phase 1 audit (what existed)
- **Data**: `crypto-arbitrage-service.ts` polls each exchange with one REST `fetchTickers()` every ~3 s into an in-memory cache. No WebSockets anywhere. Vercel serverless functions cannot hold persistent sockets, so this was and remains REST polling.
- **Detection**: top-of-book bid/ask only. The best ask was assumed to fill the whole order.
- **Findings (fixed in the new engine, old scanner left intact under "Classic")**
  1. Liquidity was *invented* when an exchange gave none (`askVolume || baseVolume*0.05 : 10`, `quoteVolume || 500000`).
  2. Slippage was a flat 0.05% and fees were static registry values, so profit was not an order-book result. This is why two screens disagreed (+$114.69 vs -$406.27).
  3. Exchange status started as "connected" from defaults before any request had succeeded.
  4. Same-ticker assets were matched by symbol only.
  5. State lived per serverless instance, and every opportunity was re-derived from scratch on each request.
- **Calculators**: `/api/calculations` (top of book), `/api/fill-check` (depth), `fast/profitability` (depth, Screener Fast). Now consolidated behind `evaluation/engine.ts`; Fast uses it too.

## What was built (all under `apps/api/src/services/screener/`)
| Module | Job |
|---|---|
| `normalize.ts` | symbol normalisation, aliases, spot-only, leveraged-token exclusion, same-ticker identity guard, network overlap |
| `detector.ts` | `MarketIndex`: normalised pair -> quotes per exchange; candidate generation without all-vs-all comparison; stale/crossed quotes dropped |
| `source.ts` | shared ticker cache (1 request/exchange), TTL'd + de-duplicated + rate-limited + concurrency-bounded order books, market rules, wallet status (best effort) |
| `engine.ts` | scan loop: detect -> evaluate with the Evaluation Engine -> requirements (must/prefer) -> lifecycle -> overview with measured timings |
| `ranking.ts` | transparent 0-100 quality score with per-factor contributions; sorting; rejected = 0 |
| `lifecycle.ts` | DETECTED, EVALUATING, QUALIFIED, CONDITIONAL, REJECTED, MONITORING, EXPIRED, UNAVAILABLE with history, expiry and purge |
| `ws-primitives.ts` | exchange-agnostic WebSocket parts (backoff+jitter, snapshot/delta sync with sequence checks, heartbeat health, rate limiter, bounded queue). **Not connected to any exchange.** |
| `registry.ts` | one engine per settings set, bounded, sharing one source |
API: `POST /api/screener/view` (signed-in; free plan sees the top 3). UI: web `ScreenerLive.tsx`, Android `ScreenerLive.tsx`.

## Honest limits
- **No native WebSocket feeds are live.** The overview says "REST polling" and shows measured REST times. `ws-primitives.ts` is tested but no exchange protocol is wired, and none can be verified from this build environment. Real WS needs an always-on host (Render/Docker) plus per-exchange verification.
- Updates are pulled every 5 s by the app. This is not a push stream.
- Order-book ages use the exchange timestamp when given, otherwise the request duration.
- Fees are the exchanges' published base taker rates (not your VIP tier). Transfer wallet status is best effort; unknown blocks qualification.
- Settings persist on the device, not in Supabase (no schema change). Opportunity history lives in server memory per instance and is lost on a cold start; it is not written to Supabase.
- Not done in this stage: alert rules wired to the engine (Phase 12), triangular/DEX inside the engine (they keep their own screens), WS metrics such as uptime (primitives exist, no live socket to measure).

## Opt-in live feed (Binance only) and engine-based alerts

- `SCREENER_WS=true` (long-running host such as Docker/Render, Node 22+; ignored on Vercel) starts a Binance depth stream (`ws-binance.ts`) following Binance's documented snapshot + diff procedure. Books are served only while connected, synced, fresh (<2.5s) and not crossed; otherwise the engine silently uses REST. The overview reports "REST + WebSocket" only while a book is actually synced, with measured event latency. **Not verified against the live exchange from the build environment**; covered by payload-shape fixture tests. Other exchanges remain REST.
- Alerts (`screener/alerts.ts`): a rule notifies only for a QUALIFIED/FAVOURABLE engine opportunity whose net ROI meets the rule's minimum. One notification per rule per opportunity lifecycle. Evaluated when the user opens notifications (no scheduler on serverless), so alerts are not push notifications.
- Home shows the engine's verified opportunities; the raw feed is labelled "Raw spreads (before fees & depth)". Classic scanner no longer invents liquidity (unknown = 0).
