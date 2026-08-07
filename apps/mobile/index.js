import { Buffer } from "buffer"
import { registerRootComponent } from "expo"

const expoGoPreview = process.env.EXPO_PUBLIC_EXPO_GO === "true"
global.Buffer = Buffer

async function bootstrap() {
  if (!expoGoPreview) {
    const { install } = await import("react-native-quick-crypto")
    install()
  }

  const { default: App } = await import("./App")
  registerRootComponent(App)
}

void bootstrap()
