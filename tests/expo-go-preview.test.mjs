import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"

const mobilePackage = JSON.parse(fs.readFileSync(new URL("../apps/mobile/package.json", import.meta.url), "utf8"))
const walletSource = fs.readFileSync(new URL("../apps/mobile/src/WalletContext.tsx", import.meta.url), "utf8")
const mobileEntry = fs.readFileSync(new URL("../apps/mobile/index.js", import.meta.url), "utf8")
const appSource = fs.readFileSync(new URL("../apps/mobile/App.tsx", import.meta.url), "utf8")

test("Expo Go has an explicit launcher instead of inheriting dev-client mode", () => {
  assert.match(mobilePackage.scripts["start:go"], /--go/)
  assert.match(mobilePackage.scripts["start:go"], /KOVE_DEV_CLIENT=0/)
})

test("Expo Go does not evaluate the native MWA module at app startup", () => {
  assert.doesNotMatch(walletSource, /^import \{ transact \} from .*mobile-wallet-adapter-protocol-web3js/m)
  assert.match(walletSource, /EXPO_PUBLIC_EXPO_GO/)
})

test("Expo Go does not initialize native quick crypto at app startup", () => {
  assert.doesNotMatch(mobileEntry, /^import \{ install \} from ["']react-native-quick-crypto["']/m)
  assert.doesNotMatch(mobileEntry, /^install\(\)$/m)
  assert.match(mobileEntry, /EXPO_PUBLIC_EXPO_GO/)
  assert.match(mobileEntry, /require\(["']react-native-quick-crypto["']\)/)
  assert.match(mobileEntry, /if \(!expoGoPreview\)/)
})

test("Expo Go registers the root app synchronously", () => {
  assert.match(mobileEntry, /import App from ["']\.\/App["']/)
  assert.match(mobileEntry, /registerRootComponent\(App\)/)
  assert.doesNotMatch(mobileEntry, /await import\(["']\.\/App["']\)/)
})

test("New Architecture does not call the removed LayoutAnimation toggle", () => {
  assert.doesNotMatch(appSource, /setLayoutAnimationEnabledExperimental/)
})
