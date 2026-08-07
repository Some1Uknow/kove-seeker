import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { createFrameCoalescer } from "../apps/mobile/src/frame-coalescer.js"

const chartSource = readFileSync(new URL("../apps/mobile/src/components/ui.tsx", import.meta.url), "utf8")

test("chart drag coalesces a burst of touch positions to the latest frame", () => {
  const frames = []
  const updates = []
  const coalescer = createFrameCoalescer((callback) => {
    frames.push(callback)
    return frames.length
  }, () => {}, (value) => updates.push(value))

  for (let index = 0; index < 120; index += 1) coalescer.enqueue(index)
  assert.deepEqual(updates, [])
  assert.equal(frames.length, 1)
  frames.shift()()
  assert.deepEqual(updates, [119])
})

test("chart pointer updates do not rebuild the static series", () => {
  assert.match(chartSource, /createFrameCoalescer/)
  assert.match(chartSource, /const ChartSeries = memo/)
  assert.match(chartSource, /from "react-native-svg"/)
  assert.match(chartSource, /<Path d=\{path\}/)
  assert.doesNotMatch(chartSource, /chartSegment/)
  assert.doesNotMatch(chartSource, /onTouchMove=\{\(event\).*setSelectedIndex/)
  const selectAtSection = chartSource.match(/function selectAt[\s\S]*?\n  \}/)?.[0] ?? ""
  assert.doesNotMatch(selectAtSection, /setSelectedIndex\(/)
  assert.doesNotMatch(chartSource, /setSelectedIndex\(Math\.round/)
})
