# Kove — Beta Launch Audit (findings)

Audit date: 2026-08-05 · Scope: full repo (web, serverless API, trading libs, mobile app, configs)
Method: hostile-judge review of every user-facing flow + security pass. No credential files were read.
Status: findings only — fixes pending your approval. Severity: 🔴 critical · 🟠 high · 🟡 medium · 🔵 low.

---

## 🔴 Critical — fix before anyone sees the app

### C1. Personal desktop screenshots are deployed to the production site
- `public/Screenshot 2026-06-30 at 10.49.08 PM.png` (+ 2 more) are **tracked in git** and ship with every Vercel deploy.
  Anyone can fetch `https://<site>/Screenshot%202026-06-30...png`. They are macOS desktop captures — may contain
  personal/project info.
- **Fix:** `git rm` all three + `public/.DS_Store`, add `public/*.png`-style exclusions to `.gitignore`, verify the
  live URL 404s after deploy.

### C2. A user can "buy" shares that never exist on-chain (demo order masquerading as a real purchase)
- When the server is in fixture mode (keys missing / upstream error), `POST /api/orders` short-circuits:
  `api/orders.js:35-38` marks the order **"confirmed" with no transaction**. The mobile success screen
  (`apps/mobile/App.tsx:618-621`) says *"Your purchase is now visible in your profile. Confirmed token balances will
  appear in Holdings."* — with **no demo disclosure**.
- A consumer who completes the flow believes they own AAPL. In live mode this can't happen (real tx required), but
  the failure mode is reachable: keys expire → upstream errors → silent downgrade to demo → fake purchase.
- **Fix:** hard-block Buy in fixture mode (button disabled + banner), or add an explicit "Demo order — nothing was
  traded on-chain" success state with different copy/icon. Never mark a fixture order `confirmed` without disclosure.

### C3. Mobile app defaults to an emulator loopback and degrades silently
- `apps/mobile/src/api.ts:5` — `EXPO_PUBLIC_API_URL` defaults to `http://10.0.2.2:3000` (Android emulator host).
  A release build without the env var can't reach any server, so the app **silently runs in fixture mode** — no error,
  no trades, and Android release builds block cleartext `http://` anyway (the call fails instantly).
- **Fix:** make the API URL required at build time; on missing/unreachable API show a config screen (not fixture
  data); require `https://` in release.

---

## 🟠 High

### H1. Stock detail "financials / news / sentiment" are fabricated and presented as real
- The detail endpoint `/api/stocks/:id/detail` **does not exist** (`api/` has no route; `api/stocks.js` only serves
  the catalog). `getStockDetail` (`apps/mobile/src/api.ts:50-58`) always falls back to fixture data: hardcoded
  market caps, P/E, news headlines, and sentiment scores from `apps/mobile/src/fixtures.ts`.
- Only the returns calculator says "(fixture history)". News + sentiment look like real, current data.
- **Fix (pick):** wire a real finance API server-side (Yahoo `quoteSummary`/chart is keyless) **or** label the whole
  section "Demo data — not live" until then. Ship nothing that presents fiction as fact.

### H2. Silent fixture fallback on ANY API error → misleading mixed states
- `apps/mobile/src/api.ts:121-123` — `getQuotes` falls back to fixture quotes on any error, including a real server
  error (`503 no routes`, `400 invalid amount`). `getHoldings:131-133` and `getOrders:141-143` show demo Apple
  holdings to a **connected** wallet when the RPC fails.
- **Fix:** distinguish "server unreachable" (degraded banner + fixture) from "server answered with an error"
  (show the error). Connected wallet + failed API = error state, never fixture holdings.

### H3. Fixture prices diverge between server and mobile (quote ≠ list price)
- Server fixtures (`api/_trading/fixtures.js`): AAPL **$214.38**, NVDA $131.72, TSLA $248.15, MSFT $459.20.
- Mobile fixtures (`apps/mobile/src/fixtures.ts`): AAPL **$309.25**, NVDA $219.32, TSLA $322.33, MSFT $488.06.
- Any mixed state (server live catalog + mobile fixture fallback, or vice-versa) shows AAPL at $309 in the list but
  quotes at $214 → "you get 2.3 shares" vs the ~1.6 implied by the displayed price. Consumer-visible contradiction.
- **Fix:** single source of truth. Mobile should never price fixtures independently; sync from the server or drop
  mobile-side price fixtures entirely.

### H4. No rate limiting on any POST endpoint
- `/api/quotes`, `/api/orders`, `/api/waitlist` have no per-IP throttling. A hostile user can hammer quotes and burn
  the Jupiter API quota (free tier) → 401s for everyone; spam the waitlist DB (honeypot exists but doesn't stop
  direct API calls).
- **Fix:** Vercel WAF rate-limit rules or an in-function sliding-window limiter (waitlist: 1/60s per IP; quotes:
  5/10s per IP).

### H5. Jupiter/Orca adapters require JUPITER_API_KEY even though the public tier works keyless
- `api/_trading/venues/jupiter.js:27`, `orca.js:27` throw when the key is absent — one expired key kills 2 of 3
  venues, and the keyless tier (verified working, HTTP 200) is never used.
- **Fix:** make the key optional; omit the header when unset. Key = rate-limit upgrade, not a requirement.

---

## 🟡 Medium

### M1. Error messages leak internal state to clients
- `api/quotes.js:25` and `api/orders.js:52` return `error.message` verbatim: clients can see
  "JUPITER_API_KEY is not configured", provider names, upstream API texts. Fine for dev, bad for public beta.
- **Fix:** map to friendly messages in the response; log the detail server-side only.

### M2. `/api/orders` is unauthenticated (any wallet's history readable)
- `GET /api/orders?walletAddress=...` returns any wallet's order history (amounts, venues, status). On-chain data is
  public, so risk is low — but it also exposes **order DB metadata** (e.g., error messages).
- **Fix (cheap):** keep as-is but document; or add a signed-wallet challenge later.

### M3. No idempotency on order creation
- Double-tap / retry on `POST /api/orders` creates duplicate orders (client disables the button, but a hostile or
  flaky client can replay).
- **Fix:** accept an `Idempotency-Key` header or dedupe on (wallet, asset, amount, timestamp window).

### M4. Review screen can go stale past quote expiry
- Quotes expire in 10s; the buy sheet re-quotes while on the routes screen, but the **review screen** (where the user
  reads fees/price and signs) has no countdown or stale marker. Signing after expiry → confusing failure.
- **Fix:** show "quote refreshes" countdown on review; auto-refresh or block signing past expiry.

### M5. Wallet connect errors are unhandled
- `apps/mobile/App.tsx` ProfileSheet: `onPress={() => connect()}` — a wallet rejection/denial is an unhandled
  promise rejection (red screen in dev, silent in prod).
- **Fix:** try/catch with a friendly message ("Wallet connection cancelled").

### M6. No app icon / splash configured (mobile)
- `apps/mobile/app.json` has no icon/splash — release installs show the default Expo icon. Brand-grade beta needs the
  Kove mark as adaptive icon.
- **Fix:** add `icon`, `android.adaptiveIcon` (use `kove-brand.svg` / wordmark as source).

### M7. Order success screen in live mode doesn't show the on-chain signature
- The success state says orders are "visible in profile" but never shows the tx signature link (explorer). For a
  trading product, post-trade reassurance matters.
- **Fix:** render `order.signature` with a Solscan link on success.

### M8. `connect()` stores auth token in AsyncStorage; no re-auth invalidation check
- `apps/mobile/src/WalletContext.tsx:23-28` restores a saved address + auth token on launch and `reauthorize`s at
  signing — good. But if the wallet app is uninstalled/reinstalled, `reauthorize` fails silently into an authorize
  flow; a stale address can be shown as "connected" while no wallet app exists. Low impact, worth a refresh check
  on launch.

---

## 🔵 Low / polish

### L1. `index.html` missing `<meta name="description">` and `theme-color` (og:title/description exist ✓)
### L2. README still contains Vite template boilerplate ("This template provides a minimal setup…")
### L3. Mobile fixture warning copy inconsistent: catalog banner says "Demo data", quote warning says
    "Fixture quotes are active because live provider keys are not configured" — unify the language.
### L4. `public/.DS_Store` should be removed (gitignored, but clean the working tree).
### L5. Raydium priority fee hardcoded at 200,000 microLamports/CU — high for small orders; make it configurable.
### L6. `physical_device_tested: false` in `.superstack/build-context.md` — MWA wallet flows are **untested on a
    physical device**. Before beta: one real-device pass (connect → quote → sign → confirm).

---

## ✅ What survived hostile review (good)

- **No secrets in code**: zero hardcoded keys/credentials; only `.env.example` ever tracked; gitignore covers
  `.env*`, keystores, build dirs.
- **Order integrity**: server re-quotes at order time, rejects price deterioration > 0.25%, verifies the signed
  transaction SHA-256 message hash matches the reviewed quote, fail-closed country allowlist
  (US/GB/CA/AU hard-blocked + `TRADING_ENABLED` gate).
- **Money math**: BigInt decimal arithmetic in `normalize.js` (no float drift); candidate filtering drops
  expired/high-impact quotes; fees single-sourced in `fees.js` with validated bps range.
- **Resilience**: per-venue fault isolation with warnings; catalog falls back gracefully with a `reason`;
  cache headers correct; all upstream calls have timeouts.
- **Waitlist**: parameterized SQL, email validation, honeypot, unique index, friendly errors.
- **Tests**: 45/45 pass (fees, venues, issuers, overrides, mode, trading).
- **Type safety**: strict + `noUncheckedIndexedAccess` in mobile; `tsc --noEmit` clean.

---

*File will be merged with the mobile-screen + web-site sub-audits (in progress) — findings C1/H1-H5 and
web-specific items will be appended below.*

---

# Appendix A — Deep-dive sub-audits (mobile screens + web site, 2026-08-05)

## Mobile (23 findings — top items)
- **A2 🔴** Unconnected users see a fake confirmed order: `getOrders()` returns `fixtureOrders` when no wallet →
  Profile shows "Bought AAPL · $500 · confirmed · yesterday" with no demo label.
- **A3 🔴** Stock-detail chart/sentiment/financials/news presented as real market data (no fixture marker) —
  overlaps H1.
- **A4 🔴** Server validation errors swallowed: user enters $200,000 → server 400 → app shows a *fixture* quote
  and lets them "buy" $200k of demo shares. (4xx must surface, only network/5xx falls back.)
- **A5 🟠** "Kove checks every combination … live, re-ranked every second" is shown at the amount stage even in
  fixture mode — false claim until quotes actually load.
- **A6 🟠** "Refreshes before signing" is false: polling stops on the review screen; `expiresAt` never shown/checked.
- **A7 🟠** Hardcoded SOL price `SOL_USD = 73.97` rendered as "1 SOL ≈ $73.97" — authoritative-looking fixture rate.
- **A9 🟠** The only demo disclosure (catalog banner) is **dismissible** and doesn't cover holdings/orders/detail.
- **A10 🟠** Cached catalog (`fromCache`) renders with no "updated X min ago · offline" badge.
- **A11 🟠** Post-sign submit failure can double-buy: generic error + return to review; retry creates a new order.
- **A12 🟠** MWA auth token in plaintext AsyncStorage with `allowBackup=true` (extractable via adb backup).
- **A13 🟠** expo-dev-client ships in the beta build (SYSTEM_ALERT_WINDOW, dev menu, Metro JS loading).
- **A14 🟠** Explore screen: empty catalog renders an eternal "Loading stocks…" spinner (no retry).

## Web (17 findings — top items)
- **W1 🟠** "What you can buy" category cards (Stocks/Metals/Yield/Real estate/Bonds) are inert `<div>`s that
  look like the primary nav — verified: clicking does nothing.
- **W2 🟠** **Every app route is locked**: `/app/:category`, `/assets/:category/:symbol`, `/multiswap`,
  `/portfolio` → `LockedRoute` → unconditional redirect to `/`. The asset catalog/search/detail/swap UIs are
  unreachable by any consumer; `PortfolioPage` would crash at mount (`useWallet()` without provider) if unlocked.
- **W3 🟠** Landing page fabricates live market data: hardcoded "$214.38", "+1.24%", "You save $0.14 on this
  trade" — no "illustrative" disclaimer anywhere. Highest trust risk for a finance brand.
- **W4 🟠** Waitlist count publicly inflatable (no rate limit → scripted signups fake social proof) — H4 covers.
- **W7/W8 🟡** Four mockup "Swap" buttons + MultiSwap route selector are inert `<button>`s with no handler.
- **W12 🟡** Chart silently fakes data on API failure (sine-wave fallback, unlabeled).
- **W13 🟡** Hardcoded fake user/portfolio ("RS", "$24,812 / +$2,104") in mockups, unlabeled.
- **W9 🟡** 610KB JS bundle (wallet stack + lightweight-charts statically imported) for a landing page.
- **W11 🔴→C1** screenshots in `public/` (confirmed again) · **W5** relative og:image · **W6** no noscript.

## Verified clean by both sub-audits
No secrets in src/public; no innerHTML; external links `rel=noreferrer`; waitlist form honest (no fake success);
all image srcs exist; `tsc --noEmit` clean; client/server validation + hash verification + timeouts confirmed.

---

## Current Android public-release audit (2026-08-06)

The findings above are the historical prototype audit. The current Android implementation addressed the core trust failures:

- Fixture stocks, fixture holdings/orders, synthetic chart history, sentiment, returns projections, fake headlines, and hardcoded SOL pricing are no longer imported or rendered by the mobile app.
- Tokens.xyz is the live catalog/logo/price/history boundary. Public release returns `503` when that source is missing or unhealthy; the client shows a retryable unavailable state and may use only a short-lived cache of a previously live catalog.
- Financials and news are separate server routes backed by Alpha Vantage. Provider errors are generic to clients and logged server-side.
- Quote candidates are snapshotted server-side, expire, and public order creation accepts only the snapshot winner. The client cannot post an arbitrary candidate or mark a fixture order as a public purchase.
- `/api/auth/*` creates a short-lived SIWS-style challenge and verifies the MWA message signature. In public release, holdings, orders, order creation, and order submission require the resulting wallet-bound session. Order submission is rate-limited and verifies transaction message hashes.
- Release builds require an HTTPS API URL, automatic system appearance, default orientation/resizable activity, and server-only provider secrets.

Remaining launch gates are operational rather than UI fiction: populate and validate provider keys, set the country allowlist, run `pnpm audit --prod` remediation, perform a physical Seeker/MWA smoke test, and obtain issuer/legal sign-off for the initial self-attestation geography. Full KYC/AML is explicitly deferred for the small initial cohort and must be revisited before geographic or product expansion (see `APPROVALS.md` §15).

Dependency audit note (2026-08-06): the previously direct `@solana/spl-token` and web wallet-adapter packages were removed from the root application; Raydium now derives associated-token addresses from audited Solana program IDs. The remaining `pnpm audit --prod` findings are in build/video tooling and framework transitive paths (21 findings in the local audit run, 0 critical); they remain a release gate for the web deployment and should be remediated or isolated before public hosting.
