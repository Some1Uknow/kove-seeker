import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { chartSelectionFromLocalX, chartSelectionFromPageX } from "../apps/mobile/src/chart-gesture.js"

const chartSource = readFileSync(new URL("../apps/mobile/src/components/ui.tsx", import.meta.url), "utf8")

test("chart scrub keeps a stable local origin for the complete pan gesture", () => {
  const startLocalX = 24
  const forwardDx = [0, 40, 80, 120]
  const positions = forwardDx.map((dx) => chartSelectionFromLocalX(startLocalX + dx, 320, 8, 24).x)

  assert.deepEqual(positions, [...positions].sort((a, b) => a - b))
  assert.match(chartSource, /PanResponder\.create/)
  assert.match(chartSource, /gestureStartXRef\.current \+ gestureState\.dx/)
  assert.match(chartSource, /onPanResponderTerminationRequest: \(\) => false/)
  assert.match(chartSource, /onShouldBlockNativeResponder: \(\) => true/)
  assert.match(chartSource, /pointerEvents="none"/)
  assert.doesNotMatch(chartSource, /measureInWindow/)
})

test("chart pointer moves continuously while the selected candle stays snapped", () => {
  const first = chartSelectionFromPageX(220, 100, 400, 8, 24)
  const second = chartSelectionFromPageX(221, 100, 400, 8, 24)
  assert.equal(first.index, second.index)
  assert.equal(second.x - first.x, 1)
  assert.ok(second.position > first.position)
})
