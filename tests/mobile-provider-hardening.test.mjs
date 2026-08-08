import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const appSource = readFileSync(new URL("../apps/mobile/App.tsx", import.meta.url), "utf8")

test("buy quotes use the server-recommended provider interval instead of a fixed three-second poll", () => {
  assert.match(appSource, /quote\.refreshAfterMs/)
  assert.match(appSource, /setTimeout\(\(\) => void fetchQuotes\(\), quote \? refreshAfterMs : 3_000\)/)
  assert.doesNotMatch(appSource, /setInterval\(\(\) => void fetchQuotes\(\), 3_000\)/)
})

test("a failed quote refresh retains its snapshot and schedules another retry", () => {
  assert.match(appSource, /setRefreshEpoch\(\(value\) => value \+ 1\)/)
  assert.match(appSource, /numericAmount, quote, refreshAfterMs, refreshEpoch, stage, visible/)
  assert.doesNotMatch(appSource, /catch[\s\S]{0,500}setQuote\(null\)/)
})

test("route and review UI expose issuer and mint identity for collision-prone products", () => {
  assert.match(appSource, /candidate\.issuerLabel/)
  assert.match(appSource, /candidate\.outputMint/)
})
