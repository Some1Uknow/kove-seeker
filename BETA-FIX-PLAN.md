# Kove — Beta Fix Plan (Critical + High)

Source: AUDIT.md (2026-08-05). Order = execution order. Each item: approach → files → changes → verification.
Convention: one commit per finding, tests where they add value, typecheck + 45+ tests green at the end.

---

## 🔴 C1 — Remove personal screenshots from the deployed site
- **Approach:** `git rm` the three `public/Screenshot 2026-06-30*.png` files + `public/.DS_Store`; add
  `public/Screenshot*` to `.gitignore`; commit; push; verify the production URL 404s.
- **Files:** `public/` (delete), `.gitignore`.
- **Verify:** `git ls-files public/` shows no Screenshot; after deploy, `curl -I https://<site>/Screenshot...` → 404.

## 🔴 C2 — No fake purchases: block Buy outside live mode
- **Approach:** a quote is only signable when the server answered with a real, executable route.
  - Mobile `getQuotes`: fixture fallback (network error) now returns `mode: "fixture"` AND the BuySheet **disables
    "Review order"/signing when `quote.mode === "fixture"`** — with a clear banner:
    "Demo mode — live trading is unavailable (API not configured / server unreachable)."
  - Server `api/quotes.js`: no change needed (already returns `mode`).
  - Server `api/orders.js`: **reject fixture-mode order creation** unless a `X-Demo-Allowed: 1` header is present
    (keeps demo scriptable, blocks the app path) — safer than the current auto-confirm.
  - Success screen (`App.tsx`): if an order ever arrives with `executionMode === "fixture"`, show
    "Demo order — nothing was traded on-chain" instead of the current copy.
- **Files:** `apps/mobile/src/api.ts`, `apps/mobile/App.tsx` (BuySheet), `api/orders.js`, mobile fixture copy.
- **Verify:** server tests: fixture-mode order POST without demo header → 403; with header → confirmed.
  Mobile typecheck; manual: kill API → buy flow blocked with banner.

## 🔴 C3 — API URL required; no silent emulator mode in release
- **Approach:** the app must fail loudly, not silently demo.
  - `apps/mobile/src/api.ts`: export `getApiConfig()` — reads `EXPO_PUBLIC_API_URL`; returns `{ configured: boolean,
    url, isLocal: boolean }`. `API_URL` stays for dev but `request()` throws a typed `ApiUnconfiguredError` when unset.
  - `App.tsx` (KoveApp): on startup, if API is unconfigured → render a **ConfigScreen** (logo + "Set
    EXPO_PUBLIC_API_URL to your Kove API endpoint" + retry button) — never fixture mode.
  - If URL is `http://` (non-localhost) → dev warning banner; release builds require `https`.
  - Keep fixture mode ONLY as: explicit demo (server says `mode: fixture`) or server unreachable **with** a
    degraded banner (H2).
- **Files:** `apps/mobile/src/api.ts`, `apps/mobile/App.tsx`, `apps/mobile/README.md` (document release requirement).
- **Verify:** typecheck; run without env var → ConfigScreen; with emulator URL → normal dev flow.

## 🟠 H1 — Label stock-detail demo data (and stop pretending it's live)
- **Approach (phase 1 = disclosure, no new backend):**
  - `getStockDetail` returns a `source: "fixture" | "live"` flag (always fixture today since the endpoint is
    unimplemented).
  - `StockDetailScreen`: when `source === "fixture"` → amber **"Demo data"** chip next to the section titles
    (Financials, News, Sentiment) + a footnote: "Financials, news, and sentiment are illustrative demo data."
  - Phase 2 (follow-up task, not in this pass): implement `/api/stocks/:id/detail` against Yahoo `quoteSummary` +
    chart (keyless) so the flag can go live.
- **Files:** `apps/mobile/src/types.ts` (StockDetailData.source), `apps/mobile/src/api.ts`,
  `apps/mobile/src/screens/StockDetailScreen.tsx`.
- **Verify:** typecheck; detail screen shows Demo chips on every section.

## 🟠 H2 — Error discrimination: server errors surface; only "unreachable" falls back
- **Approach:** change `request()` to return `{ ok: true, data } | { ok: false, status, error }`.
  - `getQuotes`: network failure → fixture + `degraded: true` (banner); HTTP error → throw to UI (error banner),
    **no fixture fallback**.
  - `getHoldings` / `getOrders`: connected wallet + any failure → throw to UI (error state in HoldingsView:
    "Couldn't load your holdings — pull to retry"); disconnected → empty/CTA (no fake Apple demo holdings).
  - `getStocks`: unreachable → cached catalog, then fixture **with** the existing demo banner; HTTP error → error state.
- **Files:** `apps/mobile/src/api.ts`, `apps/mobile/App.tsx` (load + banner), `apps/mobile/App.tsx` HoldingsView.
- **Verify:** typecheck; stop server → demo banner + fixture; server 500 → visible error, no fake data.

## 🟠 H3 — Fixture price parity (single source of truth)
- **Approach:** the stale set is `api/_trading/fixtures.js` (raw fixture prices 214.38/131.72/…); the effective
  server catalog already applies `catalog-overrides.json` (309.25/322.33/…) which **matches the mobile fixtures**.
  - Sync `api/_trading/fixtures.js` prices to the override/mobile values (nvidia 219.32, meta 612.44, etc. —
    read all 14 from `catalog-overrides.json` + mobile fixtures).
  - Add `tests/parity.test.mjs`: for every shared assetId, assert server fixture price === mobile fixture price
    (parse both files) — guards drift forever.
- **Files:** `api/_trading/fixtures.js`, `tests/parity.test.mjs`.
- **Verify:** `node --test tests/*.test.mjs` → 45+1 green.

## 🟠 H4 — Rate limiting on public POST endpoints
- **Approach:** small fixed-window limiter, `api/_trading/rate-limit.js` (globalThis map, per IP): waitlist
  3/min, quotes 10/min, orders 5/min → HTTP 429 `{ error: "Too many requests. Slow down." }`.
  (In-function limiter is per-instance on serverless; document Vercel WAF as the scale-up option.)
- **Files:** new `api/_trading/rate-limit.js`; wire into `api/waitlist.js`, `api/quotes.js`, `api/orders.js`
  (before validation). Honor `x-forwarded-for` (Vercel) with fallback to socket remote.
- **Verify:** curl 11 rapid quotes → 10 ok + 429; tests: limiter unit test.

## 🟠 H5 — Jupiter/Orca keyless fallback (key = upgrade, not requirement)
- **Approach:**
  - `jupiter.js`: key present → current v2/order path; key absent → v1/quote (keyless) for quotes +
    v1/swap (keyless) for buildOrder with `executionMode: "rpc_send"`.
  - `orca.js`: drop the hard throw; omit `x-api-key` when unset (v1 endpoints are keyless-capable).
- **Files:** `api/_trading/venues/jupiter.js`, `api/_trading/venues/orca.js`.
- **Verify:** unset JUPITER_API_KEY → quotes still return Jupiter + Orca candidates (live test against
  api.jup.ag without header); suite green.

---

## Included Mediums (cheap, same pass)
- **M5** wallet connect errors: try/catch in ProfileSheet + Holdings CTA with friendly message.
- **M4** review-screen staleness: show "Quotes refresh every second" countdown; disable Sign when
  `quote.expiresAt` has passed (re-fetch on tap).
- **M1** error leakage: `quotes.js`/`orders.js` map errors to friendly strings (`"Quotes unavailable — try again"`),
  log `error.message` server-side only.
- **M9** (new, from manifest audit): strip `READ/WRITE_EXTERNAL_STORAGE` + `SYSTEM_ALERT_WINDOW` from the release
  Android manifest via a small Expo config plugin (`android.permissions` → `mods.android.manifest`).
- **M7** success screen: show `order.signature` + Solscan link when present.
- **M6** app icon: add `icon` + `android.adaptiveIcon` (source: `kove-brand.svg`) to `app.json`.

## Merged from sub-audits (adds to the pass above)
- **C4** — `getOrders`/`getHoldings` return **`[]` when no wallet is connected** (never fixture orders); demo rows
  get a "demo" chip if any fixture data ever renders. Files: `apps/mobile/src/api.ts`.
- **H2b** — `getQuotes` rethrows **4xx** (server validation like amount > $100k) so the real message surfaces;
  only network/5xx falls back to fixture. (Closes A4.)
- **H6** — mode-gated copy: the "checks every combination… live, re-ranked every second" claim + "refreshes before
  signing" only render when `quote.mode === "live"`; demo mode says "demo quotes". Files: `App.tsx` BuySheet.
- **H7** — SOL/USDC conversion: drop the hardcoded `SOL_USD = 73.97`; fetch the rate from the server per quote
  (`/api/quotes` gains `solUsd`), fallback labeled "demo rate". Files: `api/quotes.js` (add rate), `App.tsx`.
- **H8** — one persistent, **non-dismissible** demo indicator derived from every fallback (catalog/quotes/holdings/
  orders/detail), plus a "Updated X min ago · offline data" badge when `fromCache`. Files: `App.tsx`, `api.ts`.
- **H9** — post-sign submit failure: show "Order <id> submitted — check your profile. Do not retry." and disable
  re-signing the same order (prevents double-buy). Files: `App.tsx` execute() catch.
- **H10** — MWA auth token: `android:allowBackup="false"` + move `kove_mwa_auth` to `expo-secure-store`
  (add dependency). Files: `app.json`/manifest plugin, `WalletContext.tsx`.
- **H11** — release build must not be a dev client: dev-client plugin + `SYSTEM_ALERT_WINDOW`/storage perms
  stripped for release (config plugin), document `expo start --no-dev-client` for beta QA. Files: `app.json` plugin.
- **H12** — Explore: separate loading vs empty; empty catalog → "No stocks available" + retry CTA (no eternal
  spinner). Files: `ExploreScreen.tsx`.
- **W1** — web category cards: real `<Link>`s to the beta catalog **or** an honest "Coming soon" chip state —
  no inert hover-lift divs. Files: `src/App.tsx`.
- **W2** — web routes: `LockedRoute` redirects to `/` (wall) — replace with a proper "Coming soon" page per route,
  or unlock the catalog route for beta; fix `PortfolioPage`'s missing `WalletProvider` crash before any unlock.
  Files: `src/App.tsx`.
- **W3** — landing fabricated market data: add "Illustrative preview — not live prices" caption on ticker,
  hero-phone, and routing sections. Files: `src/App.tsx`.
- **W7/W8** — inert mockup "Swap" buttons + MultiSwap route selector: `disabled` + `aria-disabled` or real state.
- **W12** — synthetic chart fallback labeled "Illustrative" (never unlabeled sine-wave).
- **W13** — mockup avatar/portfolio figures get a "demo" caption.
- **W9** — 610KB bundle: defer (follow-up) — document in APPROVALS; not beta-blocking at small scale.

## Deferred (documented in APPROVALS.md, not blocking beta)
- H1 phase 2 (Yahoo live financials), M2 (order-history auth), M3 (idempotency keys), M8 (re-auth check),
  W9 (bundle trimming), L1–L6 polish, physical-device test pass (required before beta — needs your device).

## Acceptance gate (before you call it beta-ready)
1. `pnpm build` (web) green · `pnpm mobile:typecheck` green · `node --test tests/*.test.mjs` ≥ 46 green.
2. `git ls-files public/` has zero Screenshot/.DS_Store entries; live URL 404s after push.
3. Manual mobile pass: no API URL → ConfigScreen; API down → demo banner + blocked buy; live mode → full flow
   (mock wallet) reaches review with countdown, signs, success shows signature.
4. `npx expo export` (release) builds without cleartext-http or storage-permission warnings.
# Superseded implementation notes

This historical beta plan describes the prototype fallback behavior. The current Android implementation (2026-08-06) supersedes those items: public release is live-data-only, mobile fixtures are removed, stock detail uses Tokens.xyz plus server-side Alpha Vantage sections, Titan is excluded from live executable routes, and wallet-bound sessions protect portfolio/order routes. See `AUDIT.md`, `APPROVALS.md` §15, and `PRODUCTION_ENV.example` for the current gates.
