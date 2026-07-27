# Kove Stocks Mobile

Android-first Expo/React Native prototype for comparing Solana tokenized-stock issuer variants and swap routes.

## Run locally on macOS

Prerequisites:

- Node.js LTS, JDK 17, and Android Studio with the Android SDK and platform tools.
- An Android emulator or physical Android device. A Seeker is not required for development.
- The Solana Mobile Mock MWA Wallet or another MWA-compatible wallet installed on that device.

From the repository root:

1. Run `pnpm install --frozen-lockfile`.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env.local`.
3. Start the web app and serverless API with `vercel dev --local --listen 0.0.0.0:3000`.
4. For the Android emulator, keep `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`. For a physical device, replace `10.0.2.2` with the Mac's LAN IP and keep both devices on the same network.
5. Start an emulator or connect a device with USB debugging enabled, then confirm it appears in `adb devices`.
6. Run `pnpm mobile:android`. Expo Go cannot load MWA native modules, so this command creates and installs a custom development build.
7. For later JavaScript-only sessions, keep the development build installed and run `pnpm mobile:start`.

If the API is unavailable, catalog and quote screens fall back to clearly labeled fixture data. Creating even a fixture order still requires the local API server.

The app intentionally falls back to a labeled fixture mode when the API or provider keys are unavailable. Live orders also require `TRADING_ENABLED=true` and an explicit `ALLOWED_COUNTRY_CODES` allowlist on the server.

## Verification

- `pnpm mobile:typecheck`
- `pnpm test:trading`
- `pnpm build`
- Android emulator: connect, rejection, timeout, background/foreground, offline recovery.
- Physical Android device: real MWA wallet and a deliberately low-value USDC mainnet order before production signoff.
