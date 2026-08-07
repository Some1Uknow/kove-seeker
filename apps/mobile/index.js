import { Buffer } from "buffer"
import { registerRootComponent } from "expo"
import App from "./App"

const expoGoPreview = process.env.EXPO_PUBLIC_EXPO_GO === "true"
global.Buffer = Buffer

if (!expoGoPreview) {
  const { install } = require("react-native-quick-crypto")
  install()
}

registerRootComponent(App)
