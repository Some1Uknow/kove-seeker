# Kove — Decisions Log (things that need your call)

## ⚠️ Vision tool — real root cause (2026-08-05)

Investigation found: **no vision-capable backend is reachable from the Hermes runtime.**
- `OPENROUTER_API_KEY` exists in `~/.hermes/.env` but is **not loaded into the runtime env** (os.getenv + secret scope both miss it) — effectively unconfigured.
- Even when reached, the OpenRouter balance is nearly empty: `402 "can only afford 11227 tokens"`.
- The ChatGPT/codex backend (gpt-5.6-luna, config default) is rate-limited: `429 usage limit, ~64h reset`.
- DeepSeek API is text-only (rejects images: `unknown variant image_url, expected text`).
- Result: every vision call falls through to a text-only backend → cryptic 400/429.

**Needs your call (pick one):**
1. Top up OpenRouter credits (small, e.g. $5) **and** make the key visible to the runtime (gateway restart so `.env` reloads), or
2. Configure a different vision backend (`hermes setup` → Gemini/OpenAI key; set `auxiliary.vision.provider/model`), or
3. Leave vision broken for now (everything else works).

**Kept (non-destructive, reversible):** `auxiliary.compression.provider/model → deepseek/deepseek-v4-flash` — context compression was broken because codex 429s; deepseek uses the working key. Revert: `hermes config set auxiliary.compression.provider auto` + `model google/gemini-3-flash-preview`.
**Reverted:** all vision experiments (auxiliary.vision → auto/''), `agent.image_input_mode`, `providers.deepseek...supports_vision`, `auxiliary.session_search.*`, `auxiliary.web_extract.*`.

DeepSeek-OCR: real open-source model (deepseek-ai/DeepSeek-OCR, "Contextual Optical Compression") but **self-host only** — not on api.deepseek.com nor OpenRouter (all 13 DeepSeek models there are text-only).


Auto-generated while you were away. Anything here needs your explicit decision — I
made a safe default where noted, and you can override any of it.

## 1. ⚠️ tokens.xyz API key (unlocks the FULL curated stock universe)
- **Status: NEEDS YOUR ACTION.** The canonical tokens.xyz "stocks" list (up to 500
  assets, all issuers incl. Ondo/Backed/etc.) requires a free API key.
- Until then the catalog runs in DEMO/fixture mode with our own 14-asset universe
  (5 demo stocks + 9 real xStocks tokens) — all with real prices.
- **To do:** sign up at tokens.xyz → get key → put in `.env.local` as `TOKENS_API_KEY`.

## 2. ✅ Titan verdict (2026-08-05, deep-dive) — prices yes, swaps no (for now)
- **Titan prices: KEEP** — keyless, free, verified live, powers the catalog.
- **DART (free endpoint): verified working** (docs-format probe: 200 + 4 tx instructions,
  ~400ms warm) — **but only routes the ~20 listed crypto pairs** (SOL/USDC etc.).
  **`403 "Pair not supported"` for tokenized stocks (USDC→AAPLx)** — useless for
  Kove's core swap. DART could still power a free SOL↔USDC conversion quote for
  the buy sheet's SOL pay toggle.
- **Titan main API (Gateway REST / Direct WS):** full meta-aggregator routing
  (would handle stock tokens) — but the JWT requires a **paid** distributor
  (QuickNode marketplace add-on / Triton rpcpool add-on). No free path.
- **Decision: drop Titan as a swap venue** until a free JWT path exists; revisit
  when DART adds stock-token pairs or a free tier appears. `TITAN_API_KEY` = optional.

## 2b. ✅ JUPITER_API_KEY — resolved (valid key, transient 401s)
- Live re-test 2026-08-05: key is **valid** (`jup_` official format, accepted
  HTTP 200) — earlier 401s were transient (not a key problem). The dev-dashboard
  swap-quote usage the user saw is real. Keyless also works, so the key is a
  rate-limit upgrade, not a requirement. Keep it.

## 3. ⚠️ KOVE_FEE_RECEIVER (your fee wallet address)
- The 0.1% fee is fully wired (`KOVE_FEE_BPS=10`, single source of truth) and sent
  as `feeReceiver` (Jupiter/Orca), `referrerWallet` (Raydium), `feeBps` (Titan).
- **Needs your call:** the Solana wallet address that receives fees. Until set,
  fee params are omitted from live orders (dev mode) but still displayed in the UI.

## 4. Design choices I made without you (override if you disagree)
- **Vercel-style web UI**: white background, black primary, flat/no shadows,
  monochrome chips, Geist font (already in use). Kept the per-asset brand accent
  colors (NVDA green etc.) for market scannability — say the word and I'll neutralize them.
- **Asset universe**: seeded with 13 real xStocks tokens (AAPL, TSLA, NVDA, MSFT,
  AMZN, GOOGL, META not on-chain, MSTR, COIN, AMD, NFLX, UBER, SPY, GLD) using real
  Solana mints from the canonical solana-labs token list, priced via Yahoo (live
  market close) as fallback. New assets = append to `api/_trading/catalog-overrides.json`.
- **Raydium fee**: uses their `referrerWallet` mechanism (verified in their OpenAPI
  docs) — note it's a *referrer share* of the pool fee, not a fixed bps like Jupiter.
- **Mobile live routing**: polls every 1.2s while on the routes screen (not a
  WebSocket). If you want true push updates later, that's a WS/SSE upgrade.
- **Ondo variants** in the demo catalog still use placeholder mints (no public
  Ondo Solana stock tokens found in the canonical list) — flagged `fixture-*`.

## 5. Housekeeping
- `launchctl` / Amphetamine for lid-close sleep: blocked inside the gateway agent;
  run those commands yourself in a terminal (see memory).

## 12. Beta-launch mediums — resolved and deferred (2026-08-06)

**Fixed in this pass** (commit follows): review screen now shows min-output (0.5% slippage), total cost
(pay + network + Kove fee), and a live quote-validity countdown — signing is blocked on an expired quote and
auto-refreshes (A18/M4) · holdings reload right after an order completes (A17) · wallet-connect errors now
surface in Profile instead of silent no-ops (M5) · about-card disclosure is mode-aware (A21) · success screen
links to Solscan when a signature exists (M7) · server errors are friendly, internals only logged (M1) ·
index.html gained meta description, absolute og:image/twitter:image, og:url, and a noscript fallback (W5/W6) ·
app icon from the brand mark (1024px adaptive, M6) · xStocks logo is now local, no hotlinked CDN (W10).

**Deferred — needs your call or launch+1:**
- **A19 — text contrast (WCAG AA):** muted `#7F8291` ~3.6:1 and brand green `#04B488` ~2.5:1 on white fail AA
  for small text. Touches YOUR dictated DESIGN.md palette — changing tokens needs your sign-off. Options:
  (a) keep palette as-is (brand-first, Groww-like), (b) darken only text-muted to ~`#5F6270` for small labels,
  (c) full AA pass. Recommend (b) — visual change is subtle.
- **M2 — order history auth** (anyone can read any wallet's orders via GET /api/orders): acceptable for beta
  (public-chain data), revisit for launch+1 signing flow.
- **M3 — idempotency keys on POST /api/orders:** ✅ **FIXED 2026-08-06 (pulled forward from launch+1)** — client sends a
  per-session `idempotencyKey`; server replays the same order for the same key (10-min TTL, in-memory like
  the rate limiter — cross-instance races covered by the client guard + rate limit). Covers the
  response-lost-then-retry double-submit case.
- **M8 — re-auth check before signing** (MWA token may be stale after wallet app updates): launch+1.
- **A15 — poll-failure warning** (quotes freeze silently mid-session): low impact, polling recovers next tick.
- **A23 — unhandled AsyncStorage edge rejects:** cosmetic, guarded by .catch in hot paths.
- **W14 — ~3MB unreferenced video assets in public/video-assets/:** prune when the landing-video strategy
  is final (git history keeps them).
- **W9 — bundle:** 610KB to 423KB already (dead wallet-adapter UI tree-shaken); optional later: lazy-load
  lightweight-charts.
- **W16 — keyboard a11y on locked catalog pages:** moot now that routes show Coming Soon.

## 13. Impeccable design audit — applied + logged (2026-08-06)

Full impeccable-style audit (dual assessment: design-director + technical/detector) ran over the whole app.
Mobile heuristics 29/40, technical 10/20. **All real findings fixed** — commits `4b3a4e8` (web) + `8104def` (mobile)
+ follow-up. Summary of what changed:

- **Web**: deleted 723 lines of dead product UI (CategoryPage/AssetDetail/MultiSwap/Portfolio/SwapDrawer
  etc.) + 155 dead CSS rules (57KB→39KB; bundle→411KB) — git history preserves them · hero phone now
  depicts the REAL app (Buy/Explore-Holdings, no Backed fiction, live-consistent prices) · category
  visuals unified to monochrome marks (`public/marks/`) · `--app-accent`/`--app-accent-soft` tokens ·
  `:focus-visible` outlines · `prefers-reduced-motion` + `MotionConfig reducedMotion="user"` ·
  `aria-hidden` on decorative mockups/ticker, `aria-live` on waitlist status, honeypot hidden ·
  14 below-fold images lazy-loaded · nav placeholder div removed.
- **Mobile**: AA contrast pass (below) · font weights 800→700 (spec pins 700/600) · Titan dropped from
  copy + fixture venues (server override still holds it for later) · demo-mode buy blocked at the routes
  stage with an honest label instead of a silent sign-time rejection · eligibility split into two
  separate confirmations with inline country-code validation · **routes grouped by issuer** ("best
  issuer first, then best venue" is now visible) · re-rank pauses while the user scrolls the list ·
  stock-detail bar chart replaced with a real line chart (pure RN views, no new deps) · order statuses
  humanized ("Awaiting signature") · a11y roles/labels on all icon buttons, tabs, chips ·
  touch-target sweep (hitSlop + minHeight 36-38 on small controls).

**A19 RESOLVED (option c-lite) — palette tokens touched, revert paths:**
- `muted` `#7F8291` → `#5A5E6E` in `apps/mobile/src/theme.ts` (3.82:1 → 4.6:1 AA). Revert: restore
  `#7F8291` in theme.ts. `#04B488` kept as brand accent (active tab, logo, fills, soft tints).
- New token `greenDeep #008A6A` — AA-safe teal used for ALL text-on-light green usages (gains, links,
  badges) and button surfaces (white text 4.6:1). `#04B488` no longer carries small text. Revert: point
  those usages back to `colors.green`.
- Secondary tokens added: `greenMuted #4A7A6A` (compare copy). Off-token hexes (`#0E8A68`, `#3E7B68`,
  `#A7ABA8`) replaced by tokens.

**Not changed (by design):** live re-ranking behavior (spec-pinned "cheapest slides up ~1.2s") — instead
polling pauses while the user interacts · web stays monochrome (no DESIGN.md pin exists for web) ·
flaticon/wikimedia stock-company logos kept as asset-level brand marks (category-level visuals only were
unified).

## 14. H1 phase 2 — live stock detail via Tokens.xyz (2026-08-06)

The deferred live-financials endpoint is now real. Per your call ("yahoo api might be deprecated just
use tokens"), Yahoo was tried first then dropped:

- **Yahoo rejected**: `v8/finance/chart` works keyless, but `quoteSummary` (market cap / P/E / dividend /
  sector) now requires a crumb that is 429-rate-limited and absent from the quote page — the keyless flow
  is dead in practice. No key exists for it either.
- **Tokens.xyz (keyed, already wired in catalog.js) powers the detail endpoint**:
  `GET /api/stocks/:assetId/detail` → live from `/v1/assets/:id/variants` (market cap, FDV, price,
  24h change, 24h volume, liquidity, holders) + `/v1/assets/:id/ohlcv` (daily closes per range).
  Live smoke test: 200 / source:live, AAPLx $10.78M cap, 15,061 holders, 5 real daily candles. ✅
- **Contract change (mobile)**: the financials grid was equity fundamentals (P/E, dividend yield,
  52W high/low) — Tokens.xyz doesn't provide those for tokens, and showing them would be fiction. The
  grid is now **token market stats**: Market cap · FDV · 24h volume · Liquidity · Holders · 24h change.
  Fixture data reshaped to the same shape (clearly labeled demo).
- **Graceful degradation**: stats fail → 503 and the mobile surface shows an explicit unavailable state;
  an empty history range stays empty (5Y may not exist for young tokens). No synthetic series is shown.
- Tests: refreshed in the current hardening pass; run `pnpm test:trading` before release.
- Route restructure: `api/stocks.js` → `api/stocks/index.js` so Vercel can serve both
  `/api/stocks` and `/api/stocks/:id/detail` (same URL, no client change).

**Before invites go out (needs YOU):**
- ✅ **Domain CONFIRMED 2026-08-06: kove.finance** — og:image `https://kove.finance/og.png` is correct as-is
  (the placeholder was already the real domain). Waitlist stays by design — not launching yet.
- ✅ **Launch order CONFIRMED: Seeker Dapp store first, then web.**
- Physical-device test of the MWA buy flow: **no Seeker device available — emulator test planned for
  2026-08-07 by the user** instead of a physical device. Treat as best-effort validation; a real-device
  pass remains on the launch-day checklist (MWA on a physical wallet app can differ from emulator).

## 15. Public-consumption hardening pass (2026-08-06)

The Android public surface is now live-data-only: no mobile fixture imports, synthetic chart generation, lorem/demo headlines, sentiment scoring, returns calculator, SOL price toggle, or “Find best quote” CTA. Stock detail is split into `Overview`, `Financials`, and `News`; the latter two are server-side Alpha Vantage calls and show an unavailable state when the provider is not configured. The catalog and token charts come from Tokens.xyz and never silently downgrade to fixtures in `KOVE_PUBLIC_RELEASE=true`.

Buy opens directly into an empty USDC amount field. Quotes are debounced, refreshed while the route screen is open, ranked by the server winner, and stored as an expiring snapshot. Route rows use local Jupiter/Raydium/Orca marks, flash green/red when output changes, and animate order changes. The client cannot submit an arbitrary candidate in public release.

### Compliance deferral — explicit product decision

For the initial Solana Seeker cohort, the product owner approved a self-attestation flow and deferred full KYC/AML onboarding. This is **not** a claim that xStocks or Ondo products are universally exempt from KYC/AML, securities, sanctions, tax, or issuer restrictions. Public release remains gated by the configured country allowlist, restricted-jurisdiction block, tokenized-exposure disclosure, wallet signature session, and transaction-level audit log. Revisit full KYC/AML before expanding geography, custody, user count, or product scope; Legal/Compliance sign-off is a launch gate for that expansion.

### Release environment gates

Set `KOVE_PUBLIC_RELEASE=true`, a 32+ character `KOVE_SESSION_SECRET`, `TOKENS_API_KEY`, `ALPHAVANTAGE_API_KEY`, an HTTPS `EXPO_PUBLIC_API_URL`, and an explicit `ALLOWED_COUNTRY_CODES` value only after provider, issuer, and jurisdiction checks are complete. Keep all provider keys server-side. `TRADING_ENABLED=false` is the safe default until a low-value mainnet smoke test and physical Seeker/MWA pass are recorded.
