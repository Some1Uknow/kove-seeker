import assert from "node:assert/strict"
import test from "node:test"

import { fixtureQuoteCandidates, fixtureStocks } from "../api/_trading/fixtures.js"
import { deriveMultiplier, normalizeCandidate, rankCandidates, scaleRawAmount } from "../api/_trading/normalize.js"
import ordersHandler from "../api/orders.js"
import quotesHandler from "../api/quotes.js"
import stocksHandler from "../api/stocks/index.js"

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

test("scaled UI amount applies the issuer multiplier without floating-point raw math", () => {
  assert.equal(scaleRawAmount("1000000000", 8, "1.1", 8), "11")
  assert.equal(scaleRawAmount("233210000", 8, "1.0325", 8), "2.40789325")
  assert.equal(deriveMultiplier("1000000000", 8, "11"), "1.1")
})

test("quotes compare issuer variants and venues by effective share-equivalent cost", () => {
  const candidates = fixtureQuoteCandidates(fixtureStocks[0], "500")
  assert.equal(candidates[0].symbol, "AAPLx")
  assert.equal(candidates[0].venue, "raydium")
  assert.ok(Number(candidates[0].effectivePriceUsd) < Number(candidates.at(-1).effectivePriceUsd))
  assert.equal(new Set(candidates.map((candidate) => candidate.venue)).size, 4)
  assert.equal(new Set(candidates.map((candidate) => candidate.variantId)).size, 2)
})

test("ranking removes expired, non-executable, and high-impact candidates", () => {
  const stock = fixtureStocks[0]
  const variant = stock.variants[0]
  const base = {
    stock, variant, venue: "test", venueLabel: "Test", routeLabel: "Test route", adapterKind: "direct",
    inputAmountRaw: "500000000", outputAmountRaw: "230000000", minOutputRaw: "228000000", estimatedNetworkFeeUsd: "0.001",
  }
  const good = normalizeCandidate({ ...base, priceImpactBps: 20, expiresAt: new Date(Date.now() + 10_000).toISOString() })
  const highImpact = normalizeCandidate({ ...base, venue: "impact", priceImpactBps: 201, expiresAt: new Date(Date.now() + 10_000).toISOString() })
  const expired = normalizeCandidate({ ...base, venue: "expired", priceImpactBps: 10, expiresAt: new Date(Date.now() - 1_000).toISOString() })
  const disabled = normalizeCandidate({ ...base, venue: "disabled", priceImpactBps: 10, expiresAt: new Date(Date.now() + 10_000).toISOString(), executable: false })
  assert.deepEqual(rankCandidates([expired, highImpact, disabled, good]).map((candidate) => candidate.venue), ["test"])
})

test("fixture API returns the stock union and a cross-issuer route comparison", async () => {
  const catalog = await invoke(stocksHandler, { method: "GET", query: {} })
  assert.equal(catalog.status, 200)
  assert.equal(catalog.body.mode, "fixture")
  assert.ok(catalog.body.stocks.some((stock) => stock.variants.length === 2))

  const quote = await invoke(quotesHandler, { method: "POST", body: { assetId: "apple", inputAmountUsdc: "500" } })
  assert.equal(quote.status, 200)
  assert.equal(quote.body.winnerId, "apple:xstock:raydium")
  assert.deepEqual(quote.body.sourcesChecked, ["jupiter", "raydium", "orca", "titan"])
})

test("fixture order flow is jurisdiction-gated and never broadcasts", async () => {
  const quote = await invoke(quotesHandler, { method: "POST", body: { assetId: "apple", inputAmountUsdc: "500" } })
  const candidate = quote.body.candidates.find((item) => item.id === quote.body.winnerId)

  const restricted = await invoke(ordersHandler, {
    method: "POST",
    body: { candidate, countryCode: "US", walletAddress: "11111111111111111111111111111111" },
  })
  assert.equal(restricted.status, 400)
  assert.match(restricted.body.error, /jurisdiction/i)

  const demoDenied = await invoke(ordersHandler, {
    method: "POST",
    body: { candidate, countryCode: "IN", walletAddress: "11111111111111111111111111111111" },
  })
  assert.equal(demoDenied.status, 403)
  assert.match(demoDenied.body.error, /Demo mode/i)

  const accepted = await invoke(ordersHandler, {
    method: "POST",
    headers: { "x-demo-allowed": "1" },
    body: { candidate, countryCode: "IN", walletAddress: "11111111111111111111111111111111" },
  })
  assert.equal(accepted.status, 200)
  assert.equal(accepted.body.executionMode, "fixture")
  assert.deepEqual(accepted.body.serializedTransactions, [])
  assert.equal(accepted.body.order.status, "confirmed")
})
