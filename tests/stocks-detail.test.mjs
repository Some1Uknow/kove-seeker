import assert from "node:assert/strict"
import test from "node:test"

import detailHandler, { __resetDetailCache } from "../api/stocks/[id]/detail.js"
import { __resetTokensCaches } from "../api/_trading/tokens.js"

test.beforeEach(() => {
  __resetDetailCache()
  __resetTokensCaches()
})

function invoke(handler, request) {
  return new Promise((resolve, reject) => {
    const response = {
      statusCode: 200,
      headers: {},
      setHeader(name, value) { this.headers[name] = value },
      status(code) { this.statusCode = code; return this },
      json(body) { resolve({ status: this.statusCode, body, headers: this.headers }) },
    }
    Promise.resolve(handler(request, response)).catch(reject)
  })
}

function variantsJson() {
  return {
    assetId: "apple",
    variants: [
      {
        variantId: "apple:xStock",
        kind: "tokenized_equity",
        symbol: "AAPLx",
        market: { price: 307.76, liquidity: 117342.43, volume24hUSD: 207666.99, marketCap: 10776623.45, fdv: 47449010.95, holder: 15061, priceChange24hPercent: -0.66 },
      },
    ],
  }
}

function ohlcvJson(closes) {
  return {
    assetId: "apple",
    candles: closes.map((close, i) => ({ time: 1785369600 + i * 86400, open: close, high: close, low: close, close, volume: 100 })),
  }
}

function stubFetch({ statsOk = true, failDuration = null } = {}) {
  globalThis.fetch = async (url) => {
    const href = String(url)
    if (href.includes("/variants")) {
      return statsOk
        ? { ok: true, status: 200, headers: { get: () => null }, json: async () => variantsJson(), text: async () => "" }
        : { ok: false, status: 401, headers: { get: () => null }, json: async () => ({}), text: async () => "" }
    }
    if (href.includes("/ohlcv")) {
      const requested = new URL(href)
      const duration = Number(requested.searchParams.get("to")) - Number(requested.searchParams.get("from"))
      if (failDuration === duration) throw new Error("range failed")
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ohlcvJson([100, 101, 102, 103]), text: async () => "" }
    }
    throw new Error(`unexpected fetch: ${href}`)
  }
}

test("detail serves live token stats + five history ranges from Tokens.xyz", async () => {
  stubFetch()
  // Vercel names the dynamic route parameter after the file: [id].
  const result = await invoke(detailHandler, { method: "GET", query: { id: "apple" } })
  assert.equal(result.status, 200)
  assert.equal(result.body.detail.source, "live")
  assert.equal(result.body.detail.financials.marketCapUsd, 10776623.45)
  assert.equal(result.body.detail.financials.priceUsd, 307.76)
  assert.equal(result.body.detail.financials.volume24hUsd, 207666.99)
  for (const range of ["1D", "1W", "1M", "1Y", "5Y"]) {
    assert.ok(result.body.detail.history[range].length >= 4, `${range} populated`)
  }
  assert.equal(result.body.detail.historyIntervals["1D"], "1m")
  assert.match(result.headers["Cache-Control"], /s-maxage=60/)
})

test("detail fetches independent chart ranges concurrently", async () => {
  let activeHistoryRequests = 0
  let maxConcurrentHistoryRequests = 0
  globalThis.fetch = async (url) => {
    const href = String(url)
    if (href.includes("/variants")) {
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => variantsJson(), text: async () => "" }
    }
    if (href.includes("/ohlcv")) {
      activeHistoryRequests += 1
      maxConcurrentHistoryRequests = Math.max(maxConcurrentHistoryRequests, activeHistoryRequests)
      await new Promise((resolve) => setTimeout(resolve, 15))
      activeHistoryRequests -= 1
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ohlcvJson([100, 101]), text: async () => "" }
    }
    throw new Error(`unexpected fetch: ${href}`)
  }
  const result = await invoke(detailHandler, { method: "GET", query: { id: "apple" } })
  assert.equal(result.status, 200)
  assert.equal(maxConcurrentHistoryRequests, 5)
})

test("detail prefers one-minute 1D candles and falls back to the finest populated interval", async () => {
  const intradayIntervals = []
  globalThis.fetch = async (url) => {
    const href = String(url)
    if (href.includes("/variants")) {
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => variantsJson(), text: async () => "" }
    }
    if (href.includes("/ohlcv")) {
      const requested = new URL(href)
      const duration = Number(requested.searchParams.get("to")) - Number(requested.searchParams.get("from"))
      const interval = requested.searchParams.get("interval")
      if (duration === 24 * 60 * 60) intradayIntervals.push(interval)
      const closes = duration !== 24 * 60 * 60 || interval === "15m" ? [100, 101, 102] : []
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ohlcvJson(closes), text: async () => "" }
    }
    throw new Error(`unexpected fetch: ${href}`)
  }

  const result = await invoke(detailHandler, { method: "GET", query: { id: "apple" } })
  assert.equal(result.status, 200)
  assert.deepEqual(intradayIntervals, ["1m", "5m", "15m"])
  assert.equal(result.body.detail.history["1D"].length, 3)
  assert.equal(result.body.detail.historyIntervals["1D"], "15m")
})

test("detail fails closed with 503 when Tokens.xyz stats fail", async () => {
  stubFetch({ statsOk: false })
  const result = await invoke(detailHandler, { method: "GET", query: { assetId: "apple" } })
  assert.equal(result.status, 503)
  assert.equal(result.body.detail, undefined)
  assert.equal(result.headers["Cache-Control"], "no-store")
})

test("detail keeps live stats but empties a failed history range", async () => {
  stubFetch({ failDuration: 365 * 24 * 60 * 60 })
  const result = await invoke(detailHandler, { method: "GET", query: { assetId: "apple" } })
  assert.equal(result.status, 200)
  assert.equal(result.body.detail.source, "live")
  assert.equal(result.body.detail.history["1Y"].length, 0)
  assert.ok(result.body.detail.history["1D"].length > 0)
})

test("detail rejects unknown assets and non-GET methods", async () => {
  stubFetch()
  const missing = await invoke(detailHandler, { method: "GET", query: { assetId: "nope" } })
  assert.equal(missing.status, 404)
  const post = await invoke(detailHandler, { method: "POST", query: { assetId: "apple" } })
  assert.equal(post.status, 405)
})

test("detail caches per assetId within TTL (second call makes no Tokens.xyz fetches)", async () => {
  let fetchCount = 0
  globalThis.fetch = async (url) => {
    fetchCount += 1
    const href = String(url)
    if (href.includes("/variants")) return { ok: true, status: 200, headers: { get: () => null }, json: async () => variantsJson(), text: async () => "" }
    if (href.includes("/ohlcv")) return { ok: true, status: 200, headers: { get: () => null }, json: async () => ohlcvJson([1, 2, 3]), text: async () => "" }
    throw new Error(`unexpected: ${href}`)
  }
  await invoke(detailHandler, { method: "GET", query: { assetId: "apple" } })
  const firstCount = fetchCount
  await invoke(detailHandler, { method: "GET", query: { assetId: "apple" } })
  assert.equal(fetchCount, firstCount) // fully cached — no new Tokens.xyz traffic
})
