import assert from "node:assert/strict"
import test from "node:test"

import { getTitanPrices } from "../api/_trading/venues/titan.js"
import { venueRegistry } from "../api/_trading/venues.js"
import { fixtureQuoteCandidates, fixtureStocks } from "../api/_trading/fixtures.js"
import { quoteStock } from "../api/_trading/providers.js"

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const SOL = "So11111111111111111111111111111111111111112"

function jsonResponse(ok, body) {
  return { ok, json: async () => body }
}

test("getTitanPrices maps a successful response into a mint -> price map", async () => {
  const stub = async (_url, _init) => jsonResponse(true, { [USDC]: 0.999816, [SOL]: 73.99 })
  const prices = await getTitanPrices([USDC, SOL], { fetchImpl: stub })
  assert.equal(prices[USDC], 0.999816)
  assert.equal(prices[SOL], 73.99)
})

test("getTitanPrices posts addresses and the titan origin header", async () => {
  let captured
  const stub = async (_url, init) => {
    captured = init
    return jsonResponse(true, { [USDC]: 1 })
  }
  await getTitanPrices([USDC], { fetchImpl: stub })
  assert.equal(captured.method, "POST")
  assert.equal(captured.headers.Origin, "https://titan.exchange")
  assert.deepEqual(JSON.parse(captured.body), { addresses: [USDC] })
})

test("getTitanPrices throws a clear error on a non-OK response", async () => {
  const stub = async () => jsonResponse(false, { error: "nope" })
  await assert.rejects(() => getTitanPrices([USDC], { fetchImpl: stub }), /Titan prices returned 200|Titan prices/)
})

test("getTitanPrices throws when a requested mint is missing from the response", async () => {
  const stub = async () => jsonResponse(true, { [USDC]: 1 })
  await assert.rejects(() => getTitanPrices([USDC, SOL], { fetchImpl: stub }), /did not return a price/)
})

test("titan is registered as a venue with meta adapter kind and a fixture factor", () => {
  const venue = venueRegistry.get("titan")
  assert.ok(venue, "titan venue is registered")
  assert.equal(venue.adapterKind, "meta")
  assert.equal(typeof venue.fixtureFactor, "number")
})

test("fixture quotes include a titan route", () => {
  const candidates = fixtureQuoteCandidates(fixtureStocks[0], "500")
  assert.ok(candidates.some((candidate) => candidate.venue === "titan"), "titan appears in fixture quotes")
  const titan = candidates.find((candidate) => candidate.venue === "titan")
  assert.equal(titan.adapterKind, "meta")
})

test("titan quote without a configured key rejects with a clear message", async () => {
  const previous = process.env.TITAN_API_KEY
  delete process.env.TITAN_API_KEY
  try {
    const venue = venueRegistry.get("titan")
    await assert.rejects(() => venue.quote(fixtureStocks[0], fixtureStocks[0].variants[0], "500000000"), /TITAN_API_KEY is not configured/)
  } finally {
    if (previous !== undefined) process.env.TITAN_API_KEY = previous
  }
})

test("live quoteStock excludes Titan until it can build a signable order", async () => {
  const previousKey = process.env.TITAN_API_KEY
  const previousMode = process.env.TOKENS_API_KEY
  delete process.env.TITAN_API_KEY
  delete process.env.TOKENS_API_KEY
  try {
    const stock = {
      assetId: "apple", ticker: "AAPL", name: "Apple", price: 214.38, change24h: 1,
      sparkline: [1], variants: [
        { id: "v1", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AAPLx", mint: "MintX", decimals: 8, multiplier: "1", tokenProgram: "spl-token" },
      ],
    }
    const result = await quoteStock(stock, "500", "live")
    assert.equal(result.warnings.some((warning) => warning.includes("TITAN_API_KEY")), false, "unusable venue is not presented as a live route")
    assert.deepEqual(result.sourcesChecked, ["jupiter", "raydium", "orca"])
    assert.equal(result.mode, "live")
  } finally {
    if (previousKey !== undefined) process.env.TITAN_API_KEY = previousKey
    if (previousMode !== undefined) process.env.TOKENS_API_KEY = previousMode
  }
})

test("live quoteStock resolves a token-2022 multiplier once per variant before venue fan-out", async () => {
  const previousRpc = process.env.SOLANA_RPC_URL
  const previousJupiter = process.env.JUPITER_API_KEY
  const previousJupiterRps = process.env.JUPITER_RATE_LIMIT_RPS
  process.env.SOLANA_RPC_URL = "https://rpc.test"
  process.env.JUPITER_API_KEY = "test-key"
  process.env.JUPITER_RATE_LIMIT_RPS = "150"
  const originalFetch = globalThis.fetch
  let rpcCalls = 0
  globalThis.fetch = async (url) => {
    const href = String(url)
    if (href === "https://rpc.test") {
      rpcCalls += 1
      return jsonResponse(true, { result: { value: { amount: "100000000", decimals: 8, uiAmountString: "1" } } })
    }
    if (href.includes("transaction-v1.raydium.io")) return jsonResponse(true, { success: true, data: { inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", outputMint: "UniqueMultiplierMint", inputAmount: "100000000", outputAmount: "100000000", otherAmountThreshold: "99500000", priceImpactPct: "0" } })
    if (href.includes("dexes=Whirlpool")) return jsonResponse(true, { inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", outputMint: "UniqueMultiplierMint", inAmount: "100000000", outAmount: "100000000", otherAmountThreshold: "99500000", priceImpactPct: "0", routePlan: [{ swapInfo: { label: "Whirlpool" }, percent: 100 }] })
    if (href.includes("api.jup.ag")) return jsonResponse(true, { inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", outputMint: "UniqueMultiplierMint", inAmount: "100000000", outAmount: "100000000", otherAmountThreshold: "99500000", priceImpact: 0, router: "metis", requestId: "request-1" })
    throw new Error(`unexpected fetch: ${href}`)
  }
  try {
    const stock = {
      assetId: "dedupe-test", ticker: "TEST", name: "Test", price: 100, change24h: 0,
      sparkline: [], variants: [
        { id: "dedupe:v1", issuer: "xstocks", issuerLabel: "xStocks", symbol: "TESTx", mint: "UniqueMultiplierMint", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      ],
    }
    const result = await quoteStock(stock, "100", "live")
    assert.ok(result.candidates.length > 0)
    assert.equal(rpcCalls, 1)
  } finally {
    globalThis.fetch = originalFetch
    if (previousRpc === undefined) delete process.env.SOLANA_RPC_URL
    else process.env.SOLANA_RPC_URL = previousRpc
    if (previousJupiter === undefined) delete process.env.JUPITER_API_KEY
    else process.env.JUPITER_API_KEY = previousJupiter
    if (previousJupiterRps === undefined) delete process.env.JUPITER_RATE_LIMIT_RPS
    else process.env.JUPITER_RATE_LIMIT_RPS = previousJupiterRps
  }
})
