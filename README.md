# Kove

React + TypeScript + Vite marketing site, Android-first Kove Stocks prototype in `apps/mobile`, and a shared serverless `/api` backend for catalog discovery, issuer/venue quote comparison, holdings, and orders. See `apps/mobile/README.md` for Mac, emulator, and physical-device testing instructions.

## Required API keys (serverless `/api`)

The trading backend degrades to labeled DEMO (fixture) mode when keys are missing — it never crashes, but you will not see live data.

| Variable | Required for | Where to get it |
|---|---|---|
| `TOKENS_API_KEY` | Live stock catalog (up to 500 assets from tokens.xyz) | tokens.xyz (free; API returns `401 Missing API key` without it) |
| `JUPITER_API_KEY` | Required: Jupiter Swap V2 plus Whirlpool-isolated Metis quotes/orders | jup.ag |
| `JUPITER_RATE_LIMIT_RPS` | Conservative sustained shared Jupiter budget (default `1`); derive it from the plan window, while live headers can lower it further | Jupiter Developer Platform plan |
| `JUPITER_RATE_LIMIT_WINDOW_MS` | Jupiter quota window used for burst scheduling (default `10000`) | Jupiter Developer Platform plan |
| `ROUTE_SWITCH_MIN_IMPROVEMENT_BPS` | Minimum effective-price improvement required to replace the incumbent route (default `5`) | — |
| `SOLANA_RPC_URL` | On-chain mint owner/decimals verification, Token-2022 multiplier resolution, holdings, tx broadcast | Any production Solana RPC (Helius, Triton, …) |
| `DATABASE_URL` | Postgres persistence (orders, quotes, eligibility) | Your Postgres host |
| `TRADING_ENABLED` | Set `true` to allow live order execution | — |
| `ALLOWED_COUNTRY_CODES` | Comma-separated allowlist for live trading (e.g. `IN,AE`) | — |
| `KOVE_FEE_BPS` | Requested integrator fee in basis points (default `15` = 0.15%); displayed only on routes whose provider contract applies it | — |
| `KOVE_FEE_RECEIVER` | Fee-owner wallet; the Whirlpool/Metis adapter derives its USDC ATA for `feeAccount` | Your Solana fee wallet |

Copy `.env.example` to `.env.local` and fill in values. The catalog endpoint reports `reason: "missing-tokens-key" | "upstream-error" | "live"` so you can tell why DEMO mode is active.

Fee support is provider-specific. Whirlpool via Jupiter Metis V1 supports the configured 15 bps through `platformFeeBps` + an initialized USDC `feeAccount`. Jupiter Swap V2 referrals require 50–255 bps, and Raydium's documented Trade API referral is fixed at 100 bps, so those adapters apply and display zero Kove fee at the default 15 bps. This is deliberate fail-closed accounting; never claim an uncollected fee.

## Development plan

See [PLAN.md](./PLAN.md) — modular catalog, venue registry, and Titan Exchange integration, implemented task-by-task with TDD.

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
