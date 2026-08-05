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

## 2. ⚠️ TITAN_API_KEY — now via distributor (JWT), DART is beta
- Titan's price feed works keyless (verified live). Swap quoting needs a **JWT**,
  issued by a distributor, not Titan directly:
  - **QuickNode Marketplace** add-on (marketplace.quicknode.com/add-on/titan-swap)
    — also covers the SOLANA_RPC_URL you need.
  - **Triton** (docs.triton.one/trading-apis/titan-swap-api).
- Titan Gateway (REST) returns single quotes per request; Titan Direct (WS)
  streams live quotes; both support **native fee collection** (fee account +
  bps in request) — ideal for Kove's 0.1% fee. Swap V3 (default July 15, 2026)
  adds consolidated instructions + separate payer (gasless flows).
- The free public **DART** endpoint (api.titan.exchange/dart) is beta:
  ~600ms latency, 1 req/sec, and returns "No routes found" for SOL/USDC —
  **not wired, not production-viable yet.**

## 2b. ⚠️ JUPITER_API_KEY — current key is REJECTED and breaks routing
- Live test 2026-08-05: with the key in `.env.local` → HTTP 401; without any
  key → HTTP 200 + real quote (public tier works keyless).
- The adapter sends `x-api-key` when set, so the bad key *breaks* Jupiter/Orca
  quoting. **Fix:** remove the key (use public tier) or paste a valid one.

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
