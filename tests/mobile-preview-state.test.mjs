import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"

const appSource = fs.readFileSync(new URL("../apps/mobile/App.tsx", import.meta.url), "utf8")
const exploreSource = fs.readFileSync(new URL("../apps/mobile/src/screens/ExploreScreen.tsx", import.meta.url), "utf8")
const apiSource = fs.readFileSync(new URL("../apps/mobile/src/api.ts", import.meta.url), "utf8")
const launcherUrl = new URL("../scripts/start-local-api.mjs", import.meta.url)
const launcherSource = fs.existsSync(launcherUrl) ? fs.readFileSync(launcherUrl, "utf8") : ""

test("Expo Go explains wallet limitations instead of rendering a dead connect action", () => {
  assert.match(appSource, /WALLET_PREVIEW_MESSAGE/)
  assert.match(appSource, /walletUnavailable/)
  assert.match(appSource, /Dev build required/)
})

test("catalog retry exposes an in-flight state", () => {
  assert.match(exploreSource, /refreshing \? ["']Retrying…["']/)
  assert.match(exploreSource, /disabled=\{refreshing\}/)
})

test("mobile API preserves actionable provider-unavailable reasons", () => {
  assert.match(apiSource, /reason\?: string/)
  assert.match(apiSource, /missing-tokens-key/)
  assert.match(apiSource, /pnpm api:local/)
})

test("local API launcher loads the ignored env file before Vercel dev", () => {
  assert.match(launcherSource, /parseEnvFile/)
  assert.match(launcherSource, /\.env\.local/)
  assert.match(launcherSource, /vercel.*dev.*--local/)
})
