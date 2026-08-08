import assert from "node:assert/strict"
import test from "node:test"

import { quoteStock, recommendedQuoteRefreshMs } from "../api/_trading/providers.js"
import { effectivePriceFromRaw, exceedsOutputDeteriorationBps, rankCandidates } from "../api/_trading/normalize.js"
import { jupiterVenue } from "../api/_trading/venues/jupiter.js"
import { orcaVenue } from "../api/_trading/venues/orca.js"
import { raydiumVenue } from "../api/_trading/venues/raydium.js"
import { __resetProviderHttpState, fetchProviderJson } from "../api/_trading/venues/http.js"

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const OUTPUT_MINT = "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB"
const FEE_OWNER = "So11111111111111111111111111111111111111112"
const variant = { id: "apple:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AAPLx", mint: OUTPUT_MINT, decimals: 8, multiplier: "1", tokenProgram: "spl-token" }
const stock = { assetId: "apple", ticker: "AAPL", name: "Apple", price: 300, change24h: 0, sparkline: [], variants: [variant] }

function jsonResponse(ok, body, status = ok ? 200 : 400, headers = {}) {
  return { ok, status, headers: { get: (name) => headers[name.toLowerCase()] ?? null }, json: async () => body, text: async () => JSON.stringify(body) }
}

async function withEnvironment(values, fn) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  for (const [key, value] of Object.entries(values)) {
    if (value == null) delete process.env[key]
    else process.env[key] = String(value)
  }
  try {
    __resetProviderHttpState()
    return await fn()
  } finally {
    globalThis.fetch = originalFetch
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

test("Jupiter V2 quote uses current fields and never claims an ignored Kove fee", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: FEE_OWNER, KOVE_FEE_BPS: "15", JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    let requestedUrl = ""
    globalThis.fetch = async (url) => {
      requestedUrl = String(url)
      return jsonResponse(true, {
        inputMint: USDC, outputMint: OUTPUT_MINT, inAmount: "100000000", outAmount: "33000000", otherAmountThreshold: "32800000",
        router: "metis", requestId: "request-1", priceImpact: -0.25, priceImpactPct: "-0.99", feeBps: 10,
      })
    }
    const candidate = await jupiterVenue.quote(stock, variant, "100000000")
    const url = new URL(requestedUrl)
    assert.equal(url.pathname, "/swap/v2/order")
    assert.equal(url.searchParams.has("feeBps"), false)
    assert.equal(url.searchParams.has("feeReceiver"), false)
    assert.equal(url.searchParams.has("feeMint"), false)
    assert.equal(candidate.priceImpactBps, 25)
    assert.equal(candidate.feeBps, 0)
    assert.equal(candidate.estimatedKoveFeeUsd, 0)
  })
})

test("Orca-isolated quotes use Jupiter V1 platform-fee parameters and the fee token account", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: FEE_OWNER, KOVE_FEE_BPS: "15", JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    let requestedUrl = ""
    globalThis.fetch = async (url) => {
      requestedUrl = String(url)
      return jsonResponse(true, {
        inputMint: USDC, outputMint: OUTPUT_MINT, inAmount: "100000000", outAmount: "32900000", otherAmountThreshold: "32700000",
        priceImpactPct: "0.001", routePlan: [{ swapInfo: { label: "Whirlpool" }, percent: 100 }],
      })
    }
    const candidate = await orcaVenue.quote(stock, variant, "100000000")
    const url = new URL(requestedUrl)
    assert.equal(url.searchParams.get("dexes"), "Whirlpool")
    assert.equal(url.searchParams.get("platformFeeBps"), "15")
    assert.equal(url.searchParams.has("feeAccount"), false, "V1 feeAccount belongs in the swap body, not the quote URL")
    assert.equal(url.searchParams.has("feeBps"), false)
    assert.equal(url.searchParams.has("feeReceiver"), false)
    assert.equal(candidate.feeBps, 15)
  })
})

test("Raydium referral is applied at quote time only for its documented fixed 1%", async () => {
  await withEnvironment({ KOVE_FEE_RECEIVER: FEE_OWNER, KOVE_FEE_BPS: "100" }, async () => {
    let computeUrl = ""
    let buildBody = null
    globalThis.fetch = async (url, init = {}) => {
      if (String(url).includes("/compute/")) {
        computeUrl = String(url)
        return jsonResponse(true, { success: true, data: { inputMint: USDC, outputMint: OUTPUT_MINT, inputAmount: "100000000", outputAmount: "33000000", otherAmountThreshold: "32800000", priceImpactPct: 0.01, referrerAmount: "1000000" } })
      }
      buildBody = JSON.parse(init.body)
      return jsonResponse(true, { success: true, data: [{ transaction: "c29tZS10eA==" }] })
    }
    const candidate = await raydiumVenue.quote(stock, variant, "100000000")
    assert.equal(new URL(computeUrl).searchParams.get("referrer"), FEE_OWNER)
    assert.equal(candidate.feeBps, 100)
    await raydiumVenue.buildOrder(variant, "100000000", FEE_OWNER)
    assert.equal(buildBody.referrerWallet, undefined)
  })
})

test("a transient provider failure marks the aggregate refresh incomplete", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: null, SOLANA_RPC_URL: null, JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    globalThis.fetch = async (url) => {
      const href = String(url)
      if (href.includes("transaction-v1.raydium.io")) return jsonResponse(true, { success: true, data: { inputMint: USDC, outputMint: OUTPUT_MINT, inputAmount: "100000000", outputAmount: "33000000", otherAmountThreshold: "32800000", priceImpactPct: 0 } })
      if (href.includes("dexes=Whirlpool")) return jsonResponse(false, { error: "No route found" }, 400)
      return jsonResponse(false, { error: "Too many requests" }, 429, { "x-ratelimit-reset": String(Math.floor(Date.now() / 1000)) })
    }
    const result = await quoteStock(stock, "100", "live")
    assert.equal(result.candidates.length, 1)
    assert.equal(result.candidates[0].venue, "raydium")
    assert.equal(result.complete, false)
    assert.deepEqual(result.transientFailures.map((route) => route.venue), ["jupiter"])
  })
})

test("the shared Jupiter scheduler queues beyond its configured fixed-window capacity", async () => {
  await withEnvironment({ JUPITER_RATE_LIMIT_RPS: "10", JUPITER_RATE_LIMIT_WINDOW_MS: "100" }, async () => {
    const starts = []
    globalThis.fetch = async () => {
      starts.push(Date.now())
      return jsonResponse(true, { ok: true })
    }
    await Promise.all([0, 1, 2, 3].map((index) => fetchProviderJson(`https://api.jup.ag/test/${index}`, {}, {
      provider: "jupiter", schedule: "jupiter", totalTimeoutMs: 2_000,
    })))
    assert.equal(starts.length, 4)
    for (let index = 1; index < starts.length; index += 1) {
      assert.ok(starts[index] - starts[index - 1] >= 90, `request ${index} was not rate-spaced: ${starts.join(",")}`)
    }
  })
})

test("a Jupiter reset keeps queued reservations inside the reopened window", async () => {
  await withEnvironment({ JUPITER_RATE_LIMIT_RPS: "10", JUPITER_RATE_LIMIT_WINDOW_MS: "100" }, async () => {
    const starts = []
    let calls = 0
    globalThis.fetch = async () => {
      calls += 1
      starts.push(Date.now())
      if (calls === 1) return jsonResponse(false, { error: "Too many requests" }, 429, { "retry-after": "0.15" })
      return jsonResponse(true, { ok: true })
    }
    await Promise.all([0, 1, 2].map((index) => fetchProviderJson(`https://api.jup.ag/reset/${index}`, {}, {
      provider: "jupiter", schedule: "jupiter", totalTimeoutMs: 2_000,
    })))
    const successfulStarts = starts.slice(1).sort((a, b) => a - b)
    assert.equal(successfulStarts.length, 3)
    for (let index = 1; index < successfulStarts.length; index += 1) {
      assert.ok(successfulStarts[index] - successfulStarts[index - 1] >= 90, `post-reset requests collapsed: ${starts.join(",")}`)
    }
  })
})

test("a SpaceX-sized five-variant refresh uses the fixed-window burst instead of starving its own routes", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: null, JUPITER_RATE_LIMIT_RPS: "10", JUPITER_RATE_LIMIT_WINDOW_MS: "1000" }, async () => {
    const largeStock = {
      ...stock,
      assetId: "spacex",
      variants: Array.from({ length: 5 }, (_, index) => ({
        ...variant, id: `spacex:v${index}`, symbol: `SPCX${index}`, mint: `Mint${index}`,
      })),
    }
    globalThis.fetch = async (url) => {
      const parsed = new URL(String(url))
      const outputMint = parsed.searchParams.get("outputMint")
      const inputAmount = parsed.searchParams.get("amount")
      if (parsed.hostname.includes("raydium")) {
        return jsonResponse(true, { success: true, data: { inputMint: USDC, outputMint, inputAmount, outputAmount: "75000000", otherAmountThreshold: "74600000", priceImpactPct: 0.01 } })
      }
      if (parsed.pathname.includes("/swap/v1/quote")) {
        return jsonResponse(true, { inputMint: USDC, outputMint, inAmount: inputAmount, outAmount: "74900000", otherAmountThreshold: "74500000", priceImpactPct: "0.001", routePlan: [{ swapInfo: { label: "Whirlpool" }, percent: 100 }] })
      }
      return jsonResponse(true, { inputMint: USDC, outputMint, inAmount: inputAmount, outAmount: "75100000", otherAmountThreshold: "74700000", priceImpact: 0.1, router: "metis", requestId: `request-${outputMint}` })
    }
    const started = Date.now()
    const result = await quoteStock(largeStock, "100", "live")
    assert.equal(result.complete, true)
    assert.equal(result.routeStatuses.length, 15)
    assert.ok(Date.now() - started < 300, "fixed-window capacity was incorrectly serialized as RPS traffic")
  })
})

test("identical concurrent Jupiter quotes are coalesced into one upstream call", async () => {
  await withEnvironment({ JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    let calls = 0
    globalThis.fetch = async () => {
      calls += 1
      return jsonResponse(true, { quote: calls })
    }
    const url = "https://api.jup.ag/swap/v2/order?inputMint=a&outputMint=b&amount=1"
    const [first, second] = await Promise.all([
      fetchProviderJson(url, {}, { provider: "jupiter", schedule: "jupiter", cacheTtlMs: 500 }),
      fetchProviderJson(url, {}, { provider: "jupiter", schedule: "jupiter", cacheTtlMs: 500 }),
    ])
    assert.equal(calls, 1)
    assert.deepEqual(first, second)
  })
})

test("live Jupiter window headers lower an accidentally oversized local burst", async () => {
  await withEnvironment({ JUPITER_RATE_LIMIT_RPS: "150", JUPITER_RATE_LIMIT_WINDOW_MS: "1000" }, async () => {
    const starts = []
    globalThis.fetch = async () => {
      starts.push(Date.now())
      return jsonResponse(true, { ok: true }, 200, {
        "x-ratelimit-current": "1",
        "x-ratelimit-remaining": "9",
        "x-ratelimit-reset": String(Math.ceil((Date.now() + 1_000) / 1_000)),
      })
    }
    await Promise.all(Array.from({ length: 11 }, (_, index) => fetchProviderJson(`https://api.jup.ag/window/${index}`, {}, {
      provider: "jupiter", schedule: "jupiter", totalTimeoutMs: 2_500,
    })))
    assert.equal(starts.length, 11)
    assert.ok(starts[9] - starts[0] < 200, `available live burst was serialized: ${starts.join(",")}`)
    assert.ok(starts[10] - starts[0] >= 900, `live window limit was ignored: ${starts.join(",")}`)
  })
})

test("deterministic Whirlpool no-route errors are negatively cached", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: null, JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    let calls = 0
    globalThis.fetch = async () => {
      calls += 1
      return jsonResponse(false, { error: "NO_ROUTES_FOUND" }, 400)
    }
    await assert.rejects(() => orcaVenue.quote(stock, variant, "100000000"), /NO_ROUTES_FOUND/)
    await assert.rejects(() => orcaVenue.quote(stock, variant, "100000000"), /NO_ROUTES_FOUND/)
    assert.equal(calls, 1)
  })
})

test("Raydium insufficient liquidity is a pair-level no-route, not an incomplete provider outage", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: null, JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    globalThis.fetch = async (url) => {
      const parsed = new URL(String(url))
      if (parsed.hostname.includes("raydium")) return jsonResponse(true, { success: false, msg: "INSUFFICIENT_LIQUIDITY" })
      if (parsed.pathname.includes("/swap/v1/quote")) return jsonResponse(false, { error: "NO_ROUTES_FOUND" }, 400)
      return jsonResponse(true, { inputMint: USDC, outputMint: OUTPUT_MINT, inAmount: "100000000", outAmount: "33000000", otherAmountThreshold: "32800000", priceImpact: 0.1, router: "metis", requestId: "request-1" })
    }
    const result = await quoteStock(stock, "100", "live")
    const raydium = result.routeStatuses.find((route) => route.venue === "raydium")
    assert.equal(raydium.reasonCode, "no_route")
    assert.equal(result.complete, true)
  })
})

test("a Jupiter market maker declining one mint is a pair-level no-route", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: null, JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    globalThis.fetch = async (url) => {
      const parsed = new URL(String(url))
      if (parsed.hostname.includes("raydium")) return jsonResponse(true, { success: false, msg: "ROUTE_NOT_FOUND" })
      if (parsed.pathname.includes("/swap/v1/quote")) return jsonResponse(false, { error: "NO_ROUTES_FOUND" }, 400)
      return jsonResponse(true, { requestId: "request-1", error: "Quote not available from market maker" })
    }
    const result = await quoteStock(stock, "100", "live")
    const jupiter = result.routeStatuses.find((route) => route.venue === "jupiter")
    assert.equal(jupiter.reasonCode, "no_route")
    assert.equal(result.complete, true)
  })
})

test("non-redeemable products are reported but never compared as equivalent shares", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key", KOVE_FEE_RECEIVER: null, JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    const compared = { ...variant, stockVariantTier: "share_redeemable" }
    const synthetic = { ...variant, id: "spacex:prestocks", symbol: "SPACEX", mint: "PreStockMint", stockVariantTier: "not_redeemable" }
    const requestedMints = []
    globalThis.fetch = async (url) => {
      const parsed = new URL(String(url))
      const outputMint = parsed.searchParams.get("outputMint")
      requestedMints.push(outputMint)
      if (parsed.hostname.includes("raydium")) return jsonResponse(true, { success: true, data: { inputMint: USDC, outputMint, inputAmount: "100000000", outputAmount: "33000000", otherAmountThreshold: "32800000", priceImpactPct: 0.01 } })
      if (parsed.pathname.includes("/swap/v1/quote")) return jsonResponse(false, { error: "NO_ROUTES_FOUND" }, 400)
      return jsonResponse(true, { inputMint: USDC, outputMint, inAmount: "100000000", outAmount: "33000000", otherAmountThreshold: "32800000", priceImpact: 0.1, router: "metis", requestId: "request-1" })
    }
    const result = await quoteStock({ ...stock, assetId: "spacex", variants: [compared, synthetic] }, "100", "live")
    assert.equal(requestedMints.includes(synthetic.mint), false)
    assert.equal(result.routeStatuses.filter((route) => route.variantId === synthetic.id).length, 3)
    assert.ok(result.routeStatuses.filter((route) => route.variantId === synthetic.id).every((route) => route.reasonCode === "unsupported_product"))
    assert.equal(result.candidates.some((candidate) => candidate.variantId === synthetic.id), false)
    assert.equal(result.complete, true)
  })
})

test("the app refresh recommendation scales with shared Jupiter fan-out", async () => {
  await withEnvironment({ JUPITER_RATE_LIMIT_RPS: "1" }, async () => {
    assert.equal(recommendedQuoteRefreshMs(2), 3_000)
    assert.equal(recommendedQuoteRefreshMs(4), 5_000)
    assert.equal(recommendedQuoteRefreshMs(6), 7_000)
  })
})

test("Jupiter execution rejects an HTTP-200 provider failure body", async () => {
  await withEnvironment({ JUPITER_API_KEY: "key" }, async () => {
    globalThis.fetch = async () => jsonResponse(true, { status: "Failed", code: -2003, error: "Quote expired", signature: "sig" })
    await assert.rejects(() => jupiterVenue.execute("signed", { requestId: "request-1" }), /Quote expired/)
  })
})

test("ranking and order deterioration remain exact above JavaScript's safe integer limit", () => {
  assert.equal(effectivePriceFromRaw("100000000", "0.3333333333"), "300.00000003")
  const expiresAt = new Date(Date.now() + 60_000).toISOString()
  const ranked = rankCandidates([
    { id: "b", executable: true, priceImpactBps: 0, expiresAt, effectivePriceUsd: "300.00000000000000002", scaledOutput: "0.33333333333333331" },
    { id: "a", executable: true, priceImpactBps: 0, expiresAt, effectivePriceUsd: "300.00000000000000001", scaledOutput: "0.33333333333333332" },
  ])
  assert.deepEqual(ranked.map((candidate) => candidate.id), ["a", "b"])

  const stable = rankCandidates([
    { id: "challenger", executable: true, priceImpactBps: 0, expiresAt, effectivePriceUsd: "99.96", scaledOutput: "1.0004" },
    { id: "incumbent", executable: true, priceImpactBps: 0, expiresAt, effectivePriceUsd: "100.00", scaledOutput: "1" },
  ], 200, { incumbentId: "incumbent", minimumImprovementBps: 5 })
  assert.deepEqual(stable.map((candidate) => candidate.id), ["incumbent", "challenger"])
  const switched = rankCandidates([
    { id: "challenger", executable: true, priceImpactBps: 0, expiresAt, effectivePriceUsd: "99.94", scaledOutput: "1.0006" },
    { id: "incumbent", executable: true, priceImpactBps: 0, expiresAt, effectivePriceUsd: "100.00", scaledOutput: "1" },
  ], 200, { incumbentId: "incumbent", minimumImprovementBps: 5 })
  assert.deepEqual(switched.map((candidate) => candidate.id), ["challenger", "incumbent"])

  const reference = "900719925474099300000"
  assert.equal(exceedsOutputDeteriorationBps(reference, "898473741121296059851", 25), false)
  assert.equal(exceedsOutputDeteriorationBps(reference, "898473741121296059850", 25), true)
})
