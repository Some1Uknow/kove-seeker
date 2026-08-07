# Kove Stocks Mobile

Android-first Expo/React Native app for comparing Solana tokenized-stock issuer variants and live swap routes.

## Run locally on macOS

Prerequisites:

- Node.js LTS, JDK 17, and Android Studio with the Android SDK and platform tools.
- An Android emulator or physical Android device. A Seeker is not required for development.
- The Solana Mobile Mock MWA Wallet or another MWA-compatible wallet installed on that device.

From the repository root:

1. Run `pnpm install --frozen-lockfile`.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env.local`.
3. Start the web app and serverless API with `pnpm api:local` (this injects the ignored root `.env.local` into the local API process; use `pnpm api:local -- --listen 0.0.0.0:3000` to set the port explicitly).
4. For the Android emulator, keep `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`. For a physical device, replace `10.0.2.2` with the Mac's LAN IP and keep both devices on the same network.
5. Start an emulator or connect a device with USB debugging enabled, then confirm it appears in `adb devices`.
6. Run `pnpm mobile:android` for the full wallet-enabled custom development build. For a QR-only visual/data preview, run `pnpm mobile:start:go`; Expo Go must support this app's Expo SDK 57 (Expo Go 54.x is incompatible), and it does not include wallet signing, so the preview labels wallet actions as development-build-only.
7. For later JavaScript-only sessions, keep the development build installed and run `pnpm mobile:start`.

Release builds never fall back to fixture stocks, charts, quotes, holdings, or orders. A missing or unreachable live provider renders an explicit unavailable state. Local server tests may still exercise fixture adapters, but those adapters are blocked by `KOVE_PUBLIC_RELEASE=true`.

Live orders require `TRADING_ENABLED=true`, an explicit `ALLOWED_COUNTRY_CODES` allowlist, `KOVE_PUBLIC_RELEASE=true`, `KOVE_SESSION_SECRET`, and a wallet signature session. `TOKENS_API_KEY` and `ALPHAVANTAGE_API_KEY` stay server-side; do not prefix either with `EXPO_PUBLIC_`.

## Verification

- `pnpm mobile:typecheck`
- `pnpm test:trading`
- `pnpm build`
- Android emulator: connect, rejection, timeout, background/foreground, offline recovery.
- Physical Android device: real MWA wallet and a deliberately low-value USDC mainnet order before production signoff.
- Release build: `EXPO_PUBLIC_API_URL` must be an `https://` origin; `orientation=default` and automatic light/dark system appearance are intentional for Seeker foldables/tablets.
