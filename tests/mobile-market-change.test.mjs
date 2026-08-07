import assert from "node:assert/strict"
import test from "node:test"

import { changeTone, compareChange24h, formatChange24h } from "../apps/mobile/src/market-change.js"

test("24-hour changes format signs without inventing positive zeroes", () => {
  assert.equal(formatChange24h(4.7473), "+4.75%")
  assert.equal(formatChange24h(-3.3231), "-3.32%")
  assert.equal(formatChange24h(0), "0.00%")
  assert.equal(formatChange24h(-0.001), "0.00%")
  assert.equal(formatChange24h(null), "—")
  assert.equal(changeTone(null), "unavailable")
  assert.equal(changeTone(0), "flat")
})

test("change sorting puts unavailable values last", () => {
  const values = [null, -2, 4, 1]
  assert.deepEqual([...values].sort((a, b) => compareChange24h("desc", a, b)), [4, 1, -2, null])
  assert.deepEqual([...values].sort((a, b) => compareChange24h("asc", a, b)), [-2, 1, 4, null])
})
