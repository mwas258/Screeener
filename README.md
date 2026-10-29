# Arbitrage Finder Pro - Cryptocurrency Arbitrage Platform

A high-performance real-time cryptocurrency cross-exchange arbitrage analysis application and REST API supporting 50+ cryptocurrency exchanges, with live initial testing on Binance, Bybit, and OKX.

---

## 1. Supported Exchanges & Integration Status

Arbitrage Finder Pro connects directly to official public REST APIs and CCXT:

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

## 4. Safaricom Daraja M-Pesa Buy Goods Till Integration

* **Merchant Type**: Buy Goods Till
* **Currency**: Kenyan Shillings (KES), calculated transparently using `$1 = 130 KES`.
* **STK Push**: Dispatched via `CustomerBuyGoodsOnline` or Lipa Na M-Pesa Online with PassKey and Till Number.
* **Callback Handler**: `/api/payments/mpesa/callback` with idempotency protection.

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
