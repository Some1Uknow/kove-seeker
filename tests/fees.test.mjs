import assert from "node:assert/strict"
import test from "node:test"

import { feeBpsToPercent, getFeeBps, getFeeReceiver } from "../api/_trading/fees.js"

function withEnv(key, value, fn) {
  const previous = process.env[key]
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
  try {
    return fn()
  } finally {
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  }
}

test("fee defaults to 15 bps (0.15%) when unconfigured", () => {
  withEnv("KOVE_FEE_BPS", undefined, () => {
    assert.equal(getFeeBps(), 15)
  })
})

test("fee reads a single central KOVE_FEE_BPS value", () => {
  withEnv("KOVE_FEE_BPS", "25", () => {
    assert.equal(getFeeBps(), 25)
  })
})

test("fee rejects invalid configured values", () => {
  withEnv("KOVE_FEE_BPS", "not-a-number", () => {
    assert.throws(() => getFeeBps(), /KOVE_FEE_BPS/)
  })
  withEnv("KOVE_FEE_BPS", "-5", () => {
    assert.throws(() => getFeeBps(), /KOVE_FEE_BPS/)
  })
})

test("fee receiver reads from KOVE_FEE_RECEIVER and defaults to null", () => {
  withEnv("KOVE_FEE_RECEIVER", undefined, () => {
    assert.equal(getFeeReceiver(), null)
  })
  withEnv("KOVE_FEE_RECEIVER", "SomeFeeWallet11111111111111111111111111111", () => {
    assert.equal(getFeeReceiver(), "SomeFeeWallet11111111111111111111111111111")
  })
})

test("feeBpsToPercent formats basis points for display", () => {
  assert.equal(feeBpsToPercent(15), "0.15%")
  assert.equal(feeBpsToPercent(10), "0.10%")
  assert.equal(feeBpsToPercent(25), "0.25%")
  assert.equal(feeBpsToPercent(50), "0.50%")
})
