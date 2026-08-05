import assert from "node:assert/strict"
import test from "node:test"

import ordersHandler from "../api/orders.js"
import quotesHandler from "../api/quotes.js"

// Reset the in-memory rate-limit window between tests (5 POSTs/min per process).
test.beforeEach(() => {
  globalThis.__koveRateLimits?.clear()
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

// Candidate from the real quotes flow (catalog-consistent variant/mint).
let sharedCandidate
async function candidate() {
  if (sharedCandidate) return sharedCandidate
  const quote = await invoke(quotesHandler, { method: "POST", body: { assetId: "apple", inputAmountUsdc: "500" } })
  sharedCandidate = quote.body.candidates.find((item) => item.id === quote.body.winnerId)
  return sharedCandidate
}

const fixtureBody = (walletAddress, idempotencyKey, candidateValue) => ({
  candidate: candidateValue,
  walletAddress,
  countryCode: "IN",
  ...(idempotencyKey ? { idempotencyKey } : {}),
})

test("replaying the same idempotency key returns the same order without duplicating it", async () => {
  const cand = await candidate()
  const wallet = "11111111111111111111111111111111"
  const key = `k-${Date.now()}`
  const first = await invoke(ordersHandler, { method: "POST", headers: { "x-demo-allowed": "1" }, body: fixtureBody(wallet, key, cand) })
  assert.equal(first.status, 200)
  assert.equal(first.body.replayed, undefined)
  const second = await invoke(ordersHandler, { method: "POST", headers: { "x-demo-allowed": "1" }, body: fixtureBody(wallet, key, cand) })
  assert.equal(second.status, 200)
  assert.equal(second.body.order.id, first.body.order.id)
  assert.equal(second.body.replayed, true)
  const list = await invoke(ordersHandler, { method: "GET", query: { walletAddress: wallet } })
  assert.equal(list.body.orders.filter((order) => order.id === first.body.order.id).length, 1)
})

test("different idempotency keys create separate orders", async () => {
  const cand = await candidate()
  const wallet = "11111111111111111111111111111111"
  const a = await invoke(ordersHandler, { method: "POST", headers: { "x-demo-allowed": "1" }, body: fixtureBody(wallet, `ka-${Date.now()}`, cand) })
  const b = await invoke(ordersHandler, { method: "POST", headers: { "x-demo-allowed": "1" }, body: fixtureBody(wallet, `kb-${Date.now()}`, cand) })
  assert.equal(a.status, 200)
  assert.equal(b.status, 200)
  assert.notEqual(a.body.order.id, b.body.order.id)
})

test("requests without an idempotency key behave normally", async () => {
  const cand = await candidate()
  const wallet = "11111111111111111111111111111111"
  const result = await invoke(ordersHandler, { method: "POST", headers: { "x-demo-allowed": "1" }, body: fixtureBody(wallet, null, cand) })
  assert.equal(result.status, 200)
  assert.equal(result.body.replayed, undefined)
})

test("idempotency replay is scoped per key, not per wallet", async () => {
  const cand = await candidate()
  const key = `shared-${Date.now()}`
  const walletA = "11111111111111111111111111111111"
  const walletB = "11111111111111111111111111111111"
  const a = await invoke(ordersHandler, { method: "POST", headers: { "x-demo-allowed": "1" }, body: fixtureBody(walletA, key, cand) })
  const b = await invoke(ordersHandler, { method: "POST", headers: { "x-demo-allowed": "1" }, body: fixtureBody(walletB, key, cand) })
  assert.equal(b.status, 200)
  assert.equal(b.body.order.id, a.body.order.id) // same key -> same order, even from a different wallet
  assert.equal(b.body.replayed, true)
})
