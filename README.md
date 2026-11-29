# Arbitrage Finder - Cryptocurrency Arbitrage Platform

A high-performance real-time cryptocurrency cross-exchange arbitrage analysis application and REST API supporting 50+ cryptocurrency exchanges, with live initial testing on Binance, Bybit, and OKX.

---

## 1. Supported Exchanges & Integration Status

Arbitrage Finder connects directly to official public REST APIs and CCXT:

### Initial Testing Exchanges (Enabled & Live):
* **Binance**: Spot orderbook tickers for BTC/USDT, ETH/USDT, SOL/USDT, XRP/USDT, BNB/USDT, DOGE/USDT (`CONNECTED`).
* **Bybit**: Spot market orderbook tickers via Bybit v5 API (`CONNECTED`).
* **OKX**: Spot tickers and orderbook depth via OKX v5 API (`CONNECTED`).

### 50+ Global Exchanges in Registry (Togglable via UI & API):
Coinbase Advanced, Kraken, KuCoin, Gate.io, Bitfinex, HTX, Bitstamp, MEXC, Bitget, Crypto.com, Gemini, BingX, WhiteBIT, LBank, Phemex, CoinEx, XT.com, Deribit, Poloniex, Upbit, Bithumb, Bitvavo, bitFlyer, ProBit, Indodax, Paribu, BtcTurk PRO, Bitso, Mercado Bitcoin, Bitkub, WOO X, CEX.IO, DigiFinex, AscendEX, LATOKEN, EXMO, Coinstore, Coinone, bitbank, Zaif, Tokocrypto, WazirX, CoinDCX, Bitpanda, TradeOgre, Bit2Me.

---

## 2. Mathematical Cryptocurrency Arbitrage Formula

For a pair $P$ (e.g., BTC/USDT) comparing Exchange A (Buy) and Exchange B (Sell):

1. **Gross Spread**:
   $$\text{Spread}_{\text{gross}} = \frac{P_{\text{sell, bid}} - P_{\text{buy, ask}}}{P_{\text{buy, ask}}} \times 100\%$$

2. **Deductions & True Net Return**:
   - **Buy Taker Fee**: $F_{\text{buy}} = \text{Capital} \times \text{fee}_{\text{buy}}$
   - **Coins Purchased**: $C_{\text{bought}} = \frac{\text{Capital} - F_{\text{buy}}}{P_{\text{buy, ask}}}$
   - **Blockchain Network / Withdrawal Fee**: $F_{\text{net}}$ (e.g. \$1.00 USDT)
   - **Coins Delivered**: $C_{\text{delivered}} = C_{\text{bought}} - \frac{F_{\text{net}}}{P_{\text{buy, ask}}}$
   - **Gross Sale Revenue**: $R_{\text{gross}} = C_{\text{delivered}} \times P_{\text{sell, bid}}$
   - **Sell Taker Fee**: $F_{\text{sell}} = R_{\text{gross}} \times \text{fee}_{\text{sell}}$
   - **Market Impact / Slippage**: $S = R_{\text{gross}} \times \text{slippage}$
   - **Net Revenue**: $R_{\text{net}} = R_{\text{gross}} - F_{\text{sell}} - S$
   - **Net Profit**: $\Pi = R_{\text{net}} - \text{Capital}$

3. **Required Breakeven Spread**:
   $$\text{Spread}_{\text{breakeven}} = \text{fee}_{\text{buy}} + \text{fee}_{\text{sell}} + \text{slippage} + \left(\frac{F_{\text{net}}}{\text{Capital}} \times 100\%\right)$$

---

## 3. Subscription Pricing & 10% Yearly Discount

All canonical pricing is enforced on the server:

* **Normal Subscription**:
  * Monthly: **$15/mo**
  * Yearly (before discount): **$180**
  * 10% Discount: **-$18**
  * **Final Yearly Price**: **$162/year** (Total Savings: $18)
* **Pro Subscription**:
  * Monthly: **$35/mo**
  * Yearly (before discount): **$420**
  * 10% Discount: **-$42**
  * **Final Yearly Price**: **$378/year** (Total Savings: $42)

---

## 4. M-Pesa via PayHero

* **Provider**: [PayHero](https://payhero.co.ke) STK push (`POST /api/v2/payments`).
* **Currency**: Kenyan Shillings (KES), calculated transparently using `$1 = 130 KES`.
* **Env**: `PAYHERO_AUTH_TOKEN`, `PAYHERO_CHANNEL_ID`, `PAYHERO_CALLBACK_SECRET`, `APP_URL`.
* **Callback Handler**: `/api/payments/mpesa/callback` (secret in URL, success re-verified with PayHero's transaction-status API, idempotent).

---

## 5. Wise Integration

* **Direct Bank Transfer**: Customer receives official company IBAN and dedicated transaction reference (`AFP-WISE-...`).
* **Automated Webhook**: `/api/payments/wise/webhook` activates subscription upon confirmed status.

---

## 6. Database setup (Supabase Postgres)

Accounts and payment records are stored in Supabase Postgres; login/sign-up logic (password hashing, signed sessions,
Google and Apple sign-in) stays in this app.

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor > New query**, paste `supabase/migrations/001_users_and_payments.sql`, and run it (safe to re-run).
   It creates `app_users` and `payment_attempts`, enforces one account per email, one use per M-Pesa receipt, and turns on
   Row Level Security so the public anon key can read nothing.
3. In **Project Settings > API** copy the **Project URL** and the **service_role** key (not the anon key) into
   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The service_role key is a server secret: set it as an environment
   variable on your host, never in code or in the browser.
4. Start the app and open `/api/health`: `database.provider` should be `supabase` and `database.connected` `true`.
   If not, `database.error` says exactly what is wrong (wrong key, tables missing, unreachable).

If the database is unreachable the API answers `503` ("Account service is temporarily unavailable") instead of quietly
falling back to memory. Still in memory (lost on restart): airdrop tracking, daily rewards, alert rules.

## 6b. Deploying on Vercel

The repo ships a Vercel setup: the Vite app is served statically and the Express API runs as a single function (`api/index.js` is a bundle of `server.ts` built by `npm run build:api` from `apps/api/src/vercel-entry.ts`; **re-run `npm run build:api` and commit `api/index.js` whenever you change server code**; `vercel.json` rewrites `/api/*` to it). Without it, `/api/auth/*` returns **HTTP 404**.

1. Run `supabase/migrations/001_users_and_payments.sql`, then `002_user_state.sql` (daily rewards, airdrop tracking, alerts and notifications), then `003_account_deletion.sql` (account deletion), `004_daily_seen.sql` (free-trial daily cap), then `005_chat.sql` (chat room), in the Supabase SQL editor.
2. In Vercel > Project > Settings > Environment Variables add (Production + Preview):
   - `JWT_SECRET` (long random string), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (service_role key, not anon)
   - Optional: `GOOGLE_CLIENT_ID`, `APPLE_CLIENT_ID`, `APPLE_REDIRECT_URI`, `ADMIN_EMAILS`, `APP_URL`, `PAYHERO_*`, `WISE_*`
3. Framework preset: Vite (build `npm run build`, output `dist`). Redeploy.
4. Open `https://<your-site>/api/health`: it should return `ok` with `database` and `auth` healthy. If not, `configProblems` lists exactly what is missing.

Serverless note: airdrop tracking, daily rewards and alert rules are still in-memory and reset between invocations. If the Vercel build fails on TypeScript, pin `typescript` to `^5` in `devDependencies`.

## 7. How to Run & Verify

```bash
# 1. Start full-stack web application & REST API
npm run dev

# 2. Run automated test suite
curl http://localhost:3000/api/tests/run

# 3. View 50+ exchanges list
curl http://localhost:3000/api/exchanges

# 4. View live crypto arbitrage opportunities
curl http://localhost:3000/api/opportunities
```


## Android / Play Store
App icons and splash are in `apps/mobile/assets`, build profiles in `apps/mobile/eas.json`, and listing text plus the pre-launch checklist in `docs/play-store/LISTING.md`. The website also installs as an app (PWA) with no store account needed.

### Crypto payments (NOWPayments)

1. Create a merchant account at nowpayments.io and set your payout wallet.
2. In its dashboard create an **API key** and an **IPN secret key**.
3. In Vercel add `NOWPAYMENTS_API_KEY` and `NOWPAYMENTS_IPN_SECRET` (never in GitHub), then redeploy.
4. Optional: `PUBLIC_BASE_URL` (your site URL, no trailing slash). The callback URL is `<site>/api/payments/crypto/webhook`; it is sent with every invoice, so nothing else needs configuring.

Plans are only activated by the signed callback (status `finished` and the full amount), never from the browser.

### Android APK (direct download, outside the Play Store)

The workflow `.github/workflows/android-apk.yml` builds the Expo app into an APK and publishes it to `public/downloads/`, so the website serves it at `/downloads/arbitrage-finder.apk` and shows a **Download** banner to Android visitors.

One-time setup (GitHub web, works from a phone): repo **Settings > Secrets and variables > Actions > New repository secret**, name `ANDROID_KEYSTORE_PASSWORD`, value a long random password (20+ characters) that you keep in a safe place. The first run creates the signing key (stored password-protected in `android-signing/`); every later build is signed with the same key, so phones can update over older installs. If you lose the password you can no longer publish updates that install over the old app.

Run it from **Actions > Build Android APK > Run workflow**, or it runs when `apps/mobile` changes on `main`. A short report of the last build is on the `ci-logs` branch (`android-build.log`).


## Ads

Free sees an ad after every 3 listings, Pro Weekly after every 10, Pro Monthly/Yearly none (`adLevelFor` in `packages/shared/src/pricing.ts`).
Web: set `VITE_ADSENSE_CLIENT` (ca-pub-…) and `VITE_ADSENSE_SLOT` in Vercel after Google AdSense approves the site; until then a "Go Pro to remove ads" card shows in the ad slots.
Android: the same slots show the upgrade card; real AdMob ads need an AdMob app id (not added yet).

## Deploying
See [docs/DEPLOY.md](docs/DEPLOY.md) (Vercel, Render, Docker/Railway/Fly, Cloudflare Pages) and run `npm run check:env` to see missing settings.

## Themes (Light / Dark / System)

All colours are CSS variables in `src/index.css` (`--color-*`, dark by default, light under `:root[data-theme='light']`). Components use them (e.g. `bg-[color:var(--color-card-surface)]`), never raw hex. `src/theme-context.tsx` holds the preference (`localStorage` key `af-theme`, default System), follows the OS live, and renders the selector in Profile. An inline script in `index.html` (and `public/theme.js` for the static pages) sets the theme before first paint, so there is no flash.
