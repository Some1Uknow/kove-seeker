# Kove

React + TypeScript + Vite marketing site, Android-first Kove Stocks prototype in `apps/mobile`, and a shared serverless `/api` backend for catalog discovery, issuer/venue quote comparison, holdings, and orders. See `apps/mobile/README.md` for Mac, emulator, and physical-device testing instructions.

## Required API keys (serverless `/api`)

The trading backend degrades to labeled DEMO (fixture) mode when keys are missing — it never crashes, but you will not see live data.

| Variable | Required for | Where to get it |
|---|---|---|
| `TOKENS_API_KEY` | Live stock catalog (up to 500 assets from tokens.xyz) | tokens.xyz (free; API returns `401 Missing API key` without it) |
| `JUPITER_API_KEY` | Live Jupiter/Orca quotes + order building | jup.ag (free) |
| `SOLANA_RPC_URL` | Token-2022 multiplier resolution, holdings, tx broadcast | Any Solana RPC (Helius, Triton, …) |
| `DATABASE_URL` | Postgres persistence (orders, quotes, eligibility) | Your Postgres host |
| `TRADING_ENABLED` | Set `true` to allow live order execution | — |
| `ALLOWED_COUNTRY_CODES` | Comma-separated allowlist for live trading (e.g. `IN,AE`) | — |
| `KOVE_FEE_BPS` | Platform fee in basis points (default `15` = 0.15%), single source of truth | — |
| `KOVE_FEE_RECEIVER` | Wallet that receives the fee — sent as `feeReceiver` (Jupiter/Orca), `referrerWallet` (Raydium), `feeBps` (Titan) | Your Solana fee wallet |

Copy `.env.example` to `.env.local` and fill in values. The catalog endpoint reports `reason: "missing-tokens-key" | "upstream-error" | "live"` so you can tell why DEMO mode is active.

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
