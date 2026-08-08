import assert from "node:assert/strict"
import test from "node:test"

import { jupiterVenue } from "../api/_trading/venues/jupiter.js"
import { orcaVenue } from "../api/_trading/venues/orca.js"
import { raydiumVenue } from "../api/_trading/venues/raydium.js"
import { normalizeCandidate } from "../api/_trading/normalize.js"
import { __resetProviderHttpState } from "../api/_trading/venues/http.js"

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const SOL = "So11111111111111111111111111111111111111112"
const FEE_WALLET = SOL

function jsonOk(body) {
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => body }
}

async function withEnv(key, value, fn) {
  const previous = process.env[key]
  if (value === undefined) delete process.env[key]
  else process.env[key] = value
  try {
    return await fn()
  } finally {
    if (previous === undefined) delete process.env[key]
    else process.env[key] = previous
  }
}

async function withFetch(stub, fn) {
  const original = globalThis.fetch
  globalThis.fetch = stub
  try {
    __resetProviderHttpState()
    return await fn()
  } finally {
    globalThis.fetch = original
  }
}

const variant = { id: "v1", symbol: "AAPLx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }
const stock = { assetId: "apple", ticker: "AAPL", name: "Apple", price: 214, change24h: 0, sparkline: [1], variants: [variant] }

const jupiterQuoteStub = () => async (url) => {
  capturedUrl = String(url)
  if (capturedUrl.includes("dexes=Whirlpool")) return jsonOk({ inputMint: USDC, outputMint: variant.mint, inAmount: "500000000", outAmount: "1000", otherAmountThreshold: "999", priceImpactPct: "0.1", routePlan: [{ swapInfo: { label: "Whirlpool" }, percent: 100 }] })
  return jsonOk({ inputMint: USDC, outputMint: variant.mint, inAmount: "500000000", outAmount: "1000", otherAmountThreshold: "999", priceImpact: 0.1, router: "metis", requestId: "request-1", feeBps: 10 })
}

let capturedUrl = ""
let capturedComputeUrl = ""
let capturedBody = null

function raydiumStub(url, init) {
  if (String(url).includes("/compute/")) {
    capturedComputeUrl = String(url)
    return jsonOk({ success: true, data: { inputMint: USDC, outputMint: variant.mint, inputAmount: "500000000", outputAmount: "1000", otherAmountThreshold: "999", minOutputAmount: "998", priceImpactPct: "0.1" } })
  }
  capturedBody = JSON.parse(init.body)
  return jsonOk({ data: [{ transaction: "c29tZS10eA==" }] })
}

test("Jupiter V2 does not send unsupported 15 bps referral parameters", async () => {
  await withEnv("KOVE_FEE_RECEIVER", FEE_WALLET, async () => {
    await withEnv("JUPITER_API_KEY", "key", async () => {
      capturedUrl = ""
      const stub = jupiterQuoteStub()
      await withFetch(stub, () => jupiterVenue.quote(stock, variant, "500000000"))
      assert.ok(!capturedUrl.includes("feeBps"), `expected no request feeBps in ${capturedUrl}`)
      assert.ok(!capturedUrl.includes("feeReceiver"), `expected no feeReceiver in ${capturedUrl}`)
      assert.ok(!capturedUrl.includes("feeMint"), `expected no request feeMint in ${capturedUrl}`)
    })
  })
})

test("jupiter quote omits fee params when no fee wallet is configured", async () => {
  await withEnv("KOVE_FEE_RECEIVER", undefined, async () => {
    await withEnv("JUPITER_API_KEY", "key", async () => {
      capturedUrl = ""
      const stub = jupiterQuoteStub()
      await withFetch(stub, () => jupiterVenue.quote(stock, variant, "500000000"))
      assert.ok(!capturedUrl.includes("feeBps"), `expected no feeBps in ${capturedUrl}`)
    })
  })
})

test("Orca quote uses V1 platformFeeBps and Token-2022-compatible instructions", async () => {
  await withEnv("KOVE_FEE_RECEIVER", FEE_WALLET, async () => {
    await withEnv("JUPITER_API_KEY", "key", async () => {
      capturedUrl = ""
      const stub = jupiterQuoteStub()
      await withFetch(stub, () => orcaVenue.quote(stock, variant, "500000000"))
      assert.ok(capturedUrl.includes("platformFeeBps=15"), `expected platformFeeBps=15 in ${capturedUrl}`)
      assert.ok(capturedUrl.includes("instructionVersion=V2"), `expected instructionVersion=V2 in ${capturedUrl}`)
      assert.ok(!capturedUrl.includes("feeReceiver"), `expected no feeReceiver in ${capturedUrl}`)
    })
  })
})

test("Raydium does not claim the unsupported default 15 bps as a referral", async () => {
  await withEnv("KOVE_FEE_RECEIVER", FEE_WALLET, async () => {
    capturedBody = null
    capturedComputeUrl = ""
    await withFetch(raydiumStub, () => raydiumVenue.buildOrder(variant, "500000000", SOL))
    assert.equal(new URL(capturedComputeUrl).searchParams.get("referrer"), null)
    assert.equal(capturedBody.referrerWallet, undefined)
  })
})

test("raydium buildOrder omits referrerWallet when no fee wallet is configured", async () => {
  await withEnv("KOVE_FEE_RECEIVER", undefined, async () => {
    capturedBody = null
    await withFetch(raydiumStub, () => raydiumVenue.buildOrder(variant, "500000000", SOL))
    assert.equal(capturedBody.referrerWallet, undefined)
  })
})

test("normalizeCandidate carries the central fee bps and estimated fee", async () => {
  const base = { stock, variant, venue: "test", venueLabel: "Test", routeLabel: "Test", adapterKind: "direct", inputAmountRaw: "500000000", outputAmountRaw: "2000000000", minOutputRaw: "1990000000", priceImpactBps: 10, expiresAt: new Date(Date.now() + 10_000).toISOString() }
  const candidate = normalizeCandidate(base)
  assert.equal(candidate.feeBps, 15)
  assert.equal(candidate.estimatedKoveFeeUsd, 0.75) // 0.15% of $500
})
