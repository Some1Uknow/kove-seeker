# Kove Mobile — Design Spec (v1, from user dictation 2026-08-05)

Direction: **extremely minimal, light themed, Groww-family blend** (teal primary, white surfaces, 8px corners). Versatile design that always works. Spec-driven: everything below is pinned; deviations get logged in APPROVALS.md.

## Design tokens

| Token | Value | Notes |
|---|---|---|
| primary | `#04B488` (teal) | buttons, active tab, gains, logo mark |
| background | `#F7F7F9` | app canvas (Groww tone) |
| surface | `#FFFFFF` | cards, sheets, nav |
| text | `#1F2023` | primary copy |
| muted | `#7F8291` | secondary copy |
| border | `#E9E9EB` | 1px hairlines |
| soft | `#F5F5F6` | chips, pressed states, marks |
| red | `#D02C37` | losses, bearish side |
| radius | 8 | all corners |
| type | system sans; 700 for values, 600 labels, tabular-nums for prices | |

## Screens

### 1. App shell (every screen)
- **Top bar**: Kove **logo mark only** (rounded square, teal, white "k") — left. Right: **search** (circle button) then **profile** (circle, person glyph) far-right.
- **Tabs** (under top bar): `Explore` · `Holdings` — underline on active.
- No bottom nav (removed).

### 2. Explore
- **Trending stocks**: square tiles, 2 per row. First tile is a **hero** (spans 2 rows: big logo, ticker, name, price, change). Remaining tiles: logo mark, ticker, price, change chip. Real logos via `logoUrl` — sourced from the **Tokens.xyz API** (token list includes logos; server enriches stocks once `TOKENS_API_KEY` is configured; fallback = ticker mark). "Trending" = top movers by |change24h|, top one becomes hero.
- **Sort button** above the full list; tap → small dropdown: `Alphabetical · Price · Top gainer · Top loser` (checkmark on active). Default Alphabetical.
- **Full stock list**: vertical rows (mark, ticker, name, sparkline, price, change), **infinite scroll** (paginated 20/batch, FlatList `onEndReached`), pull-to-refresh, **cached** (AsyncStorage, 5-min TTL, offline fallback to cache).

### 3. Stock detail (modal, slides up)
- Header: back, ticker.
- Identity: logo mark + name + ticker; big price + change.
- **Chart** with range tabs `1D 1W 1M 1Y 5Y` (seeded deterministic history; fixture data until a finance API is wired).
- **Sentiment meter**: horizontal track — **left half red (bearish), right half green (bullish)**, 1–10 scale, marker at score, label ("Bullish · 7/10").
- **Financials**: market cap, P/E, dividend yield, volume, 52W high/low. (Source later: traditional finance API — flagged in APPROVALS.)
- **News**: headline list (source · time ago).
- **Returns calculator**: amount input + period chips (1M/1Y) → "would be worth $X" from history.
- **Buy** button → swap sheet.

### 4. Buy (swap sheet — bottom drawer, pushes up)
- Header: close, "Buy {TICKER}".
- **Pay-asset selector** top: `USDC` / `SOL` toggle (whichever pair the dexes support; SOL converts via live SOL price).
- Amount input; "Find best quote".
- **Best-price ranking**: all venues listed live (cheapest on top, re-ranks ~1.2s **polling** — API requests are free since Kove doesn't host servers; chosen over websockets for UX simplicity).
- Review step: effective price, price impact, network fee, Kove fee (0.1%), eligibility country, risk ack → sign (wallet) → success.

### 5. Profile sheet
- Wallet connect/disconnect (address chip).
- **Your orders** list (moved here from the old Orders tab).
- App info: demo/fixture notice, version.

### 6. Holdings
- Connected wallet → current value card + per-stock holdings with issuer breakdown. Not connected → connect CTA.

## Public build amendment (2026-08-06)

The original prototype notes above are superseded wherever they describe seeded or illustrative data. The release surface follows these rules:

- Live Tokens.xyz catalog/logo/price/history only. A missing key, provider timeout, empty candle set, or invalid payload is an honest unavailable state; it is never replaced with a generated sparkline, fixture price, lorem headline, sentiment score, or demo order.
- Detail actions are separate tabs: `Overview`, `Financials`, and `News`. Financials and news are server-side licensed-provider calls with source and timestamp; each section has loading, empty, error, and retry states.
- `Buy` opens the buy page directly with an empty USDC amount. There is no “Find best quote” intermediate CTA and no cosmetic SOL conversion. The server chooses and locks the best executable route for each refresh.
- Route rows show real local Jupiter, Raydium, and Orca marks, live output, quote age, and a green/red change flash. Re-ranking uses a soft layout animation and respects reduced-motion preferences where the platform exposes them.
- Android release configuration is `userInterfaceStyle: automatic`, orientation `default`, and resizable. Every control has an accessible label/role/state and a 48dp target wherever it is actionable. Provider keys are server-only.
