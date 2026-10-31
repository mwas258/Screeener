# Google Play listing: Arbitrage Finder Pro

Copy-paste text for Play Console. Character limits are Google's.

## Store listing
**App name (max 30):** Arbitrage Finder Pro
**Short description (max 80):** Live crypto price gaps across exchanges, with fee-aware profit estimates.
**Category:** Finance  (Tags: Cryptocurrency, Investing)

**Full description (max 4000):**
Arbitrage Finder Pro scans cryptocurrency exchanges for price differences and shows what is left after fees.

WHAT YOU GET
- Cross-exchange scanner: the same coin priced differently on two exchanges, with liquidity and estimated profit.
- Triangular loops: gaps inside a single exchange (USDT to coin to coin to USDT), so nothing has to be transferred.
- DEX scanner: gaps between DEX pools and exchanges, filtered for thin and fake tokens.
- Profit calculator with trading fees, withdrawal fees and slippage.
- Filters for minimum liquidity, minimum profit and exchanges.
- Bookmarks, alerts, airdrop tracker and daily rewards.

IMPORTANT
Arbitrage Finder Pro is an information tool. It does not trade for you and never asks for exchange API keys with withdrawal permission or for your wallet keys. Profits shown are estimates; prices change within seconds and transfers take time. Cryptocurrency trading carries a risk of loss.

**Privacy policy URL:** https://arbitragefinderpro.vercel.app/privacy.html  (edit the support email in `public/privacy.html` first)

## Graphics
- App icon 512x512: `play-icon-512.png`
- Feature graphic 1024x500: `feature-graphic-1024x500.png`
- Phone screenshots (2 to 8, min 320px, 16:9 or 9:16): take them yourself from the running app: Scanner, a pair's details page, Triangular, DEX, Calculator.

## App content answers (Play Console > Policy > App content)
- **Target audience:** 18+ only.
- **Ads:** No ads.
- **Account deletion (Policy > App content > Data deletion):** in-app path is Profile > Delete Account; web URL is https://arbitragefinderpro.vercel.app/delete-account.html
- **App access:** Login required. Create a test account and enter its email and password for the reviewers.
- **Data safety:** collects Email, Name, User IDs, Purchase history (payments), App activity. Encrypted in transit: Yes. Users can request deletion: Yes. Data is not sold. Shared with service providers (hosting, payments) only.
- **Financial features:** Select "crypto" and state that the app only displays market information and does not trade, hold funds, or facilitate transactions. Some countries require extra proof for crypto apps, so read Google's Financial Services policy for your target countries before choosing them.
- **Content rating:** answer the questionnaire honestly (no violence, no user-generated content, includes crypto information).

## Before you can publish: checklist
1. Google Play developer account (one-time $25 fee, identity verification).
2. Run `supabase/migrations/003_account_deletion.sql` in Supabase (adds the column account deletion needs).
3. Fill in `REPLACE_WITH_SUPPORT_EMAIL` in `public/privacy.html` and `public/delete-account.html`.
4. Sign-in/sign-up and account deletion are built into the app (email and password). Google and Apple sign-in are web-only for now.
5. Confirm the package name `com.arbitragefinder.pro` is yours to use. It must be unique on Play and can never change after the first upload.
6. Build and upload (see below). Google requires closed testing with 12+ testers for 14 days for new personal developer accounts before production release.

## Build commands (run on a computer with Node installed)
```
cd apps/mobile
npm install -g eas-cli
eas login
eas init                              # links the project and writes the project id into app.json
eas build -p android --profile preview      # installable test APK
eas build -p android --profile production   # .aab for Play Console
eas submit -p android --profile production  # optional: uploads to the internal track
```
EAS creates and stores the Android signing key for you. Keep your Expo account secure: it controls your app updates.
