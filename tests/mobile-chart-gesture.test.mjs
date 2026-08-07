import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { chartSelectionFromPageX } from "../apps/mobile/src/chart-gesture.js"

const chartSource = readFileSync(new URL("../apps/mobile/src/components/ui.tsx", import.meta.url), "utf8")

test("chart scrub uses a stable screen-space coordinate across child targets", () => {
  // locationX is relative to the deepest touched native child. Crossing from the
  // SVG into the crosshair/point can therefore turn a forward drag into a much
  // smaller coordinate and jump the selected candle backwards.
  const forwardScreenPositions = [120, 240, 360, 480]
  const childRelativePositions = [120, 240, 8, 128]
  assert.ok(childRelativePositions[2] < childRelativePositions[1])
  assert.deepEqual(forwardScreenPositions, [...forwardScreenPositions].sort((a, b) => a - b))

  assert.doesNotMatch(chartSource, /nativeEvent\.locationX/)
  assert.match(chartSource, /nativeEvent\.pageX/)
  assert.match(chartSource, /measureInWindow/)
})

test("chart pointer moves continuously while the selected candle stays snapped", () => {
  const first = chartSelectionFromPageX(220, 100, 400, 8, 24)
  const second = chartSelectionFromPageX(221, 100, 400, 8, 24)
  assert.equal(first.index, second.index)
  assert.equal(second.x - first.x, 1)
  assert.ok(second.position > first.position)
})
