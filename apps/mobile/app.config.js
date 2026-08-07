// Dynamic Expo config.
//   KOVE_DEV_CLIENT=0  → release build: no dev-client plugin (no dev menu,
//                        no SYSTEM_ALERT_WINDOW / storage permissions), and
//                        Android backups are disabled.
//   default            → local development: expo-dev-client for on-device MWA
//                        wallet testing (expo run:android / expo start).
// Release build command:
//   KOVE_DEV_CLIENT=0 pnpm --dir apps/mobile prebuild --clean && KOVE_DEV_CLIENT=0 pnpm --dir apps/mobile android --variant release
const devClient = process.env.KOVE_DEV_CLIENT !== "0"

module.exports = {
  expo: {
    name: "Kove",
    slug: "kove-stocks",
    scheme: "kove",
    version: "0.1.0",
    orientation: "default",
    userInterfaceStyle: "automatic",
    plugins: [
      ...(devClient ? ["expo-dev-client"] : []),
      "expo-font",
      [
        "expo-build-properties",
        {
          android: {
            allowBackup: false,
          },
        },
      ],
    ],
    android: {
      package: "finance.kove.stocks",
      resizeableActivity: true,
      adaptiveIcon: {
        foregroundImage: "./assets/icon.png",
        backgroundColor: "#F7F7F2",
      },
    },
    icon: "./assets/icon.png",
  },
}
