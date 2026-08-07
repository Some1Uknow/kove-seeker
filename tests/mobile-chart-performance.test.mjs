import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { createChartScrubController, createFrameCoalescer } from "../apps/mobile/src/frame-coalescer.js"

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

test("chart pointer never waits for a delayed React frame while touch input continues", () => {
  const frames = []
  const pointerPositions = []
  const readoutPositions = []
  const scrubber = createChartScrubController((callback) => {
    frames.push(callback)
    return frames.length
  }, () => {}, (value) => pointerPositions.push(value), (value) => readoutPositions.push(value))

  // A real phone can delay requestAnimationFrame while React is reconciling the
  // readout. The finger has crossed three positions, so the marker must not
  // remain visually pinned to its old position while that frame is outstanding.
  scrubber.enqueue(40)
  scrubber.enqueue(80)
  scrubber.enqueue(120)

  assert.deepEqual(pointerPositions, [40, 80, 120])
  assert.deepEqual(readoutPositions, [])
  assert.equal(frames.length, 1)
  frames.shift()()
  assert.deepEqual(readoutPositions, [120])
})

test("chart pointer updates do not rebuild the static series", () => {
  assert.match(chartSource, /createChartScrubController/)
  assert.match(chartSource, /new Animated\.ValueXY/)
  assert.match(chartSource, /pointerPosition\.setValue/)
  assert.match(chartSource, /const ChartSeries = memo/)
  assert.match(chartSource, /from "react-native-svg"/)
  assert.match(chartSource, /<Path d=\{path\}/)
  assert.doesNotMatch(chartSource, /chartSegment/)
  assert.doesNotMatch(chartSource, /onTouchMove=\{\(event\).*setSelectedIndex/)
  const selectAtSection = chartSource.match(/function selectAt[\s\S]*?\n  \}/)?.[0] ?? ""
  assert.doesNotMatch(selectAtSection, /setSelectedIndex\(/)
  assert.doesNotMatch(chartSource, /setSelectedIndex\(Math\.round/)
})

test("minute candles stay selectable even when the rendered line is downsampled", () => {
  assert.match(chartSource, /const validPoints = useMemo/)
  assert.match(chartSource, /downsample\(validPoints/)
  assert.match(chartSource, /const selected = validPoints\[activeIndex\]/)
  assert.match(chartSource, /chartSelectionFromLocalX\(localX, width, pad, validPoints\.length\)/)
  assert.match(chartSource, /<ChartSeries coords=\{seriesCoords\}/)
})
