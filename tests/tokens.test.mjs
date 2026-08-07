import assert from "node:assert/strict"
import test from "node:test"

import { RANGES, tokensAssetStats, tokensOhlcv, __resetTokensCaches } from "../api/_trading/tokens.js"

test.beforeEach(() => __resetTokensCaches())

function jsonResponse(body, status = 200) {
  return { ok: status < 400, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) }
}

function variantsJson(overrides = {}) {
  return {
    assetId: "apple",
    variants: [
      {
        variantId: "apple:xStock",
        kind: "tokenized_equity",
        symbol: "AAPLx",
        market: {
          price: 307.76,
          liquidity: 117342.43,
          volume24hUSD: 207666.99,
          marketCap: 10776623.45,
          fdv: 47449010.95,
          holder: 15061,
          priceChange24hPercent: -0.66,
          ...overrides,
        },
      },
      { variantId: "apple:Ondo", kind: "tokenized_equity", symbol: "AAPLxO", market: { price: 305.0 } },
    ],
  }
}

function ohlcvJson(closes) {
  return {
    assetId: "apple",
    candles: closes.map((close, i) => ({ time: 1785369600 + i * 86400, open: close, high: close, low: close, close, volume: 100 })),
  }
}

test("RANGES covers every mobile ChartRange with valid Tokens.xyz intervals", () => {
  assert.deepEqual(Object.keys(RANGES).sort(), ["1D", "1M", "1W", "1Y", "5Y"].sort())
  assert.equal(RANGES["1D"].interval, "1m")
  assert.deepEqual(RANGES["1D"].fallbackIntervals, ["5m", "15m"])
  assert.equal(RANGES["1D"].durationSeconds, 24 * 60 * 60)
  assert.equal(RANGES["5Y"].interval, "1W")
})

test("tokensAssetStats maps the primary variant's market to token stats", async () => {
  const urls = []
  globalThis.fetch = async (url) => {
    urls.push(String(url))
    return jsonResponse(variantsJson())
  }
  const stats = await tokensAssetStats("apple")
  assert.equal(stats.marketCapUsd, 10776623.45)
  assert.equal(stats.fdvUsd, 47449010.95)
  assert.equal(stats.priceUsd, 307.76)
  assert.equal(stats.change24hPct, -0.66)
  assert.equal(stats.volume24hUsd, 207666.99)
  assert.equal(stats.liquidityUsd, 117342.43)
  assert.equal(stats.holders, 15061)
  assert.ok(urls[0].includes("/assets/apple/variants"))
})

test("tokensAssetStats returns null when the API is unavailable or unkeyed", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 401, headers: { get: () => null }, json: async () => ({}), text: async () => "" })
  assert.equal(await tokensAssetStats("apple"), null)
  globalThis.fetch = async () => jsonResponse({ assetId: "apple", variants: [] })
  assert.equal(await tokensAssetStats("apple"), null)
})

test("tokensOhlcv extracts closes from candles and nulls empty sets", async () => {
  const urls = []
  globalThis.fetch = async (url) => {
    urls.push(String(url))
    return jsonResponse(ohlcvJson([341.03, 313.59, 307.88]))
  }
  const closes = await tokensOhlcv("apple", "4H", 30 * 24 * 60 * 60)
  assert.deepEqual(closes, [341.03, 313.59, 307.88])
  const requested = new URL(urls[0])
  assert.equal(requested.searchParams.get("interval"), "4H")
  assert.equal(Number(requested.searchParams.get("to")) - Number(requested.searchParams.get("from")), 30 * 24 * 60 * 60)

  globalThis.fetch = async () => jsonResponse({ assetId: "apple", candles: [] })
  assert.equal(await tokensOhlcv("apple", "1H", 24 * 60 * 60), null)
})

test("client caches within TTL so repeat calls make no new requests", async () => {
  let fetchCount = 0
  globalThis.fetch = async (url) => {
    fetchCount += 1
    return String(url).includes("ohlcv") ? jsonResponse(ohlcvJson([1, 2, 3])) : jsonResponse(variantsJson())
  }
  await tokensAssetStats("apple")
  await tokensAssetStats("apple")
  await tokensOhlcv("apple", "4H", 30 * 24 * 60 * 60)
  await tokensOhlcv("apple", "4H", 30 * 24 * 60 * 60)
  assert.equal(fetchCount, 2) // one variants + one ohlcv, second calls cached
})
