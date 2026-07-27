import { install } from "react-native-quick-crypto"
import { Buffer } from "buffer"

install()
global.Buffer = Buffer

import { registerRootComponent } from "expo"
import App from "./App"

registerRootComponent(App)
