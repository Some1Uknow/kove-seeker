# Kove Development Plan — Modular Catalog, Venue Registry & Titan Integration

> **Status:** Active — implemented task-by-task with TDD (RED → GREEN → REFACTOR, commit per task).
> **Test command:** `pnpm test:trading` (node --test over `tests/`) — currently **45/45 passing**.
>
> **Completed since this plan was written** (all committed, TDD):
> - Phase 0–3 ✅ (catalog mode reasons, issuer registry, venue registry + facade, Titan venue)
> - Fee pipeline ✅ — central `KOVE_FEE_BPS`/`KOVE_FEE_RECEIVER`, wired as `feeBps`+`feeReceiver` (Jupiter/Orca), `referrerWallet` (Raydium — verified in their OpenAPI), `feeBps` (Titan)
> - Live routing ✅ — mobile re-quotes every 1.2s with animated rank leaderboard; fee shown per route + in review
> - Phase 4 ✅ — `catalog-overrides.json` (data-driven assets, zero code), merge into both modes, Titan price enrichment (best-effort, cached), seeded with 13 real xStocks tokens (real mints from the canonical Solana token list, prices seeded from market close)
> - Vercel-style web UI ✅ — monochrome palette (black primary, white bg, flat), Geist
> - Mobile demo catalog ✅ — matches server (14 assets, real mints)
> - **Approval queue:** `APPROVALS.md` (tokens.xyz key, TITAN_API_KEY, KOVE_FEE_RECEIVER, design overrides)

**Goal:** Make Kove's stock catalog and venue layer fully modular — adding assets or issuers requires **zero code changes**, and adding a trading venue requires one small adapter module + one registry entry. Ship Titan Exchange support and fix the live-catalog fallback along the way.

**Architecture:** The existing `api/_trading/` module already has the right bones (catalog → venue fan-out → normalize → rank). This plan (1) replaces the hardcoded issuer-detection heuristics with a data-driven registry, (2) formalizes the venue interface so each venue is an isolated adapter, (3) adds Titan Exchange as a fourth venue, (4) adds a config-driven asset override layer so listings can be extended per-deployment without touching code, and (5) makes fixture/live mode explicit with reasons instead of silent fallback.

**Tech Stack:** Node 26 (serverless API), `node:test` for tests, existing deps (`@solana/web3.js`, `@solana/spl-token`). No new dependencies required for Phases 0–4; Titan WS support will need a lightweight WS client only when a token is provisioned.

---

## Research Findings (verified 2026-08-05)

| Source | Status | Notes |
|---|---|---|
| `api.tokens.xyz/v1/assets/curated?list=stocks` | **Requires API key** | Returns `401 {"error":{"_tag":"UnauthorizedError","message":"Missing API key"}}` without `x-api-key`. Free key from tokens.xyz. |
| `POST https://titan.exchange/api/prices` `{"addresses":[…]}` + `Origin: https://titan.exchange` | ✅ **Works now, no key** | Verified: returns `{"EPjFW…TDt1v":0.999816, "So111…11112":73.992}` (USDC ≈ $1.00, SOL ≈ $73.99). Public but undocumented. |
| `wss://api.titan.exchange/api/v1/ws` (Apollo quote stream) | **Requires auth token** | Returns 401 without one. Token via Titan partnership / `info@titandex.io` (Titan Swap API also available via Triton with a JWT). |
| Titan RPC | ✅ Public | `https://titan-solanam-2284.mainnet.rpcpool.com/` |

---

## Phase 0 — Test harness + live/fixture mode with reasons

### Task 0.1: Run all tests under `tests/`

**Files:**
- Modify: `package.json` — `"test:trading": "node --test tests/"`
- Create: `tests/mode.test.mjs`

**Step 1 (RED):** Add `tests/mode.test.mjs` asserting the catalog tells *why* it is in fixture mode (missing key vs upstream failure vs explicitly forced), and that `getCatalog()` never throws.

**Step 2:** Run `pnpm test:trading` — expect the new test to fail (catalog has no reason field yet).

**Step 3 (GREEN):** Change `getCatalog()` in `api/_trading/catalog.js` to return `{ stocks, mode, reason }` where `reason` is one of `"missing-tokens-key"` / `"upstream-error"` / `"forced"` / `"live"`; keep `mode` for compatibility.

**Step 4:** Update fixture-fallback call sites (`stocks.js`, `providers.js`, `holdings.js`) to pass `reason` through where the API shape allows (API responses gain `reason`).

**Step 5:** Run full suite — all green.

**Step 6:** Commit — `feat: catalog exposes fixture-mode reason`.

### Task 0.2: README documents required keys

**Files:** Modify: `README.md`, `apps/mobile/README.md`
Document: `TOKENS_API_KEY` (required for live catalog), `JUPITER_API_KEY`, `SOLANA_RPC_URL`, `TRADING_ENABLED`, `ALLOWED_COUNTRY_CODES`, `DATABASE_URL`; and that without `TOKENS_API_KEY` the app runs in labeled DEMO mode. Commit — `docs: document required API keys`.

---

## Phase 1 — Modular issuer registry (drop hardcoded heuristics)

**Problem:** `catalog.js` `issuerDetails()` hardcodes `"ondo"`/`"xstock"` string matching. A new issuer (e.g. Backed, RealVault) requires code edits.

### Task 1.1: Issuer registry module

**Files:**
- Create: `api/_trading/issuers.js`
- Test: `tests/issuers.test.mjs`

**Step 1 (RED):** Test that a registry-driven `resolveIssuer(variant, row)` returns issuer + label for (a) xStocks, (b) Ondo, (c) a new issuer declared only in the registry (e.g. `{ key: "backed", label: "Backed", match: { symbolSuffix: "B", nameIncludes: ["Backed"] } }`), (d) unknown → `{ issuer: "unknown", issuerLabel: "Other" }`.

**Step 2 (GREEN):** Implement `api/_trading/issuers.js`:
- `ISSUER_RULES`: ordered array of rule objects — `{ key, label, match: { mintEquals?, symbolSuffix?, symbolPrefix?, symbolIncludes?, nameIncludes?, haystackIncludes? } }`, first match wins.
- `resolveIssuer(variant, row)` runs rules against a haystack of `issuer/label/symbol/name/mint` (lowercased), returns `{ issuer, issuerLabel }`.
- Export `registerIssuer(rule)` for runtime additions (test this too).

**Step 3:** Refactor `catalog.js` to use `resolveIssuer` instead of `issuerDetails`. Existing fixture behavior must not change (tests prove it).

**Step 4:** Full suite green. Commit — `feat: data-driven issuer registry`.

---

## Phase 2 — Venue adapter registry (uniform interface)

**Problem:** `providers.js` has quote fns + order builders keyed ad-hoc; Orca is special-cased via Jupiter; Titan will need a different transport (WS). Formalize so venues plug in uniformly.

### Task 2.1: Venue registry module

**Files:**
- Create: `api/_trading/venues.js`
- Modify: `api/_trading/providers.js`
- Test: `tests/venues.test.mjs`

**Step 1 (RED):** Test `venueRegistry.list()` returns `["jupiter","raydium","orca"]` with metadata (`{ adapterKind, orderCapable }`), `venueRegistry.get("raydium")` returns the adapter, `venueRegistry.get("titan")` returns `null` today.

**Step 2 (GREEN):** Implement `venues.js`: a registry of `{ key, label, adapterKind, quote, buildOrder, fixtureFactor }` backed by imported adapter modules; `registerVenue(adapter)`; `list()`, `get(key)`.

**Step 3 (REFACTOR):** Move quote fns from `providers.js` into per-venue modules `api/_trading/venues/jupiter.js`, `venues/raydium.js`, `venues/orca.js`; register them. `providers.js` becomes a thin facade (`quoteStock`, `quoteSingle`, `buildXOrder`, `executeJupiter`) delegating to the registry so **existing call sites and tests keep passing unchanged**.

**Step 4:** Full suite green (existing trading tests must pass untouched). Commit — `refactor: uniform venue adapter registry`.

### Task 2.2: Fixture venue list derives from registry

**Files:** Modify: `api/_trading/fixtures.js`
Fixture candidate generation should iterate `venueRegistry.list()` (order stable: raydium, jupiter, orca) instead of a hand-maintained array, so new venues automatically appear in fixture quotes. Test: fixture quotes contain exactly the registered venues. Commit — `refactor: fixture quotes derive from venue registry`.

---

## Phase 3 — Titan Exchange venue

### Task 3.1: Titan price adapter (works today, no key)

**Files:**
- Create: `api/_trading/venues/titan.js` — price fn only
- Test: `tests/titan.test.mjs`

**Step 1 (RED):** Test `getTitanPrices(addresses, { fetchImpl })` maps a mocked `{ "mintA": 1.2 }` response into `{ mint: priceUsd }` map and throws a clear error on non-OK / missing values. Injectable `fetchImpl` keeps tests hermetic.

**Step 2 (GREEN):** Implement: `POST https://titan.exchange/api/prices`, headers `Origin: https://titan.exchange` + `Content-Type: application/json`, body `{ addresses }`, 6s timeout, returns parsed map.

**Step 3 (VERIFY live):** `node -e` script against real endpoint with USDC + SOL + TSLA mints (documented, not part of test suite).

**Step 4:** Commit — `feat: titan price adapter`.

### Task 3.2: Titan swap-quote adapter (gated behind key)

**Files:**
- Modify: `api/_trading/venues/titan.js` (add `quote` + `buildOrder` stubs)
- Modify: `api/_trading/venues.js` (register titan, `orderCapable: false` until key present)
- Test: `tests/titan.test.mjs`

**Step 1 (RED):** Test that when `TITAN_API_KEY` is unset, `getTitanQuote()` rejects with a clear "TITAN_API_KEY not configured" message, and `quoteStock` in "live" mode reports titan in `warnings` (not `sourcesChecked`), and fixture quotes include a Titan row with `adapterKind: "meta"`.

**Step 2 (GREEN):**
- Register venue `titan` (`adapterKind: "meta"`, `fixtureFactor: 0.9991`).
- `getTitanQuote()`: if no key → throw `TITAN_API_KEY not configured`; if key present → connect `wss://api.titan.exchange/api/v1/ws` (Apollo protocol, auth via token), request exact-in swap quote, normalize via existing `normalizeCandidate`. Implementation is behind the key check, so the unauthenticated path is fully tested without a live token.
- `quoteStock` catches titan errors into `warnings` like other venues.

**Step 3:** Full suite green. Commit — `feat: titan venue registered with gated swap quoting`.

### Task 3.3: `.env.example` + README note

Add `TITAN_API_KEY=` to `.env.example`; README documents how to obtain it. Commit — `docs: titan key`.

---

## Phase 4 — Config-driven asset overrides (add assets without code)

**Files:**
- Create: `api/_trading/catalog-overrides.json` (empty `{ "assets": [] }`)
- Modify: `api/_trading/catalog.js`
- Test: `tests/catalog-overrides.test.mjs`

**Step 1 (RED):** Test `mergeOverrides(liveStocks, overrides)`:
- An override with a new `assetId` **appends** a stock (with its variants) — proves new listings need no code.
- An override with an existing `assetId` **replaces** that asset's variants.
- Override mint `fixture-*` marks the stock as fixture-capable (catalog stays usable end-to-end without a live key for the rest).

**Step 2 (GREEN):** Implement `mergeOverrides` + load overrides file (cached, `globalThis.__koveOverrides`), applied after the live fetch and after fixture fallback (so a deployment can ship its own listings even in DEMO mode).

**Step 3:** Add one example override (`assetId: "coinbase", ticker: "COIN"` with a fixture mint + real xStocks mint if known) to the JSON to document the shape — test asserts it parses.

**Step 4:** Full suite green. Commit — `feat: config-driven asset overrides`.

---

## Phase 5 — Mobile app alignment

### Task 5.1: Mobile fixture venue list derives from API shape

**Files:** Modify: `apps/mobile/src/fixtures.ts`, `apps/mobile/src/api.ts`
The duplicated venue list in mobile fixture quotes must match server order (raydium, jupiter, orca) and include a Titan row if the server fixture does. Simplest robust fix: mobile fixture quotes derive from a shared constant exported by server fixtures (already importable via `fixtures.ts`). Keep `EXPO_PUBLIC_API_URL` fixture path unchanged. Verify: `pnpm mobile:typecheck` + `pnpm test:trading`.

Commit — `feat: mobile fixture quotes mirror venue registry`.

### Task 5.2 (stretch, separate PR): Split App.tsx monolith

Move screens (`Explore`, `HoldingsView`, `OrdersView`, `SearchModal`, `BuySheet`, `StockDetail`) into `apps/mobile/src/screens/*.tsx`, styles into `apps/mobile/src/theme.ts` + per-screen style files. Behavior identical; typecheck + emulator smoke test. **Not required for the modular-catalog goal — deferred unless requested.**

---

## Phase 6 — Acceptance

- [ ] `pnpm test:trading` → all tests pass (existing 5 + new suites)
- [ ] `pnpm mobile:typecheck` → clean
- [ ] `pnpm build` → clean (web)
- [ ] Live check: `node --env-file=.env.local /tmp/kove_catalog_check.mjs` shows `MODE: live` once `TOKENS_API_KEY` is set
- [ ] Live check: Titan price endpoint returns prices for USDC/SOL/TSLA
- [ ] README documents all required keys and the override file
- [ ] Commits: one per task, conventional messages

## Out of scope (for later)
- Titan swap-quote execution path (needs token + real order test on mainnet with low value)
- More issuers in `ISSUER_RULES` (add as they onboard)
- Mobile monolith split (Task 5.2)
