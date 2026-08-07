import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const uiSource = readFileSync(new URL("../apps/mobile/src/components/ui.tsx", import.meta.url), "utf8")
const exploreSource = readFileSync(new URL("../apps/mobile/src/screens/ExploreScreen.tsx", import.meta.url), "utf8")

test("mobile charts cap native primitives instead of rendering every provider candle", () => {
  assert.match(uiSource, /MAX_CHART_POINTS\s*=\s*(?:[3-9]\d|1\d\d)/)
  assert.match(uiSource, /downsample/)
})

test("stock list rows are memoized and the FlatList has bounded render batches", () => {
  assert.match(exploreSource, /memo\(/)
  assert.match(exploreSource, /initialNumToRender=/)
  assert.match(exploreSource, /maxToRenderPerBatch=/)
  assert.match(exploreSource, /windowSize=/)
})
