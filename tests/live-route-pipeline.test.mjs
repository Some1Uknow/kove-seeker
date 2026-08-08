import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

import { __resetCatalogCaches, findStock, getCatalog } from "../api/_trading/catalog.js"
import { quoteStock } from "../api/_trading/providers.js"

function jsonResponse(ok, body, status = ok ? 200 : 404) {
  return { ok, status, json: async () => body }
}

async function withEnvironment(values, fn) {
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]))
  const originalFetch = globalThis.fetch
  for (const [key, value] of Object.entries(values)) {
    if (value == null) delete process.env[key]
    else process.env[key] = value
  }
  try {
    return await fn()
  } finally {
    globalThis.fetch = originalFetch
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

test("selected live stocks hydrate every issuer variant before quoting", async () => {
  let variantCalls = 0
  await withEnvironment({ TOKENS_API_KEY: "test-key", KOVE_PUBLIC_RELEASE: "true", SOLANA_RPC_URL: "https://rpc.test" }, async () => {
    globalThis.fetch = async (url, init = {}) => {
      const href = String(url)
      if (href === "https://rpc.test") {
        const mints = JSON.parse(init.body).params[0]
        return jsonResponse(true, { result: { value: mints.map((mint) => ({
          owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
          data: { parsed: { info: { decimals: mint.includes("ondo") ? 9 : 8 } } },
        })) } })
      }
      if (href.includes("/assets/curated")) return jsonResponse(true, {
        assets: [{
          assetId: "apple", symbol: "AAPL", name: "Apple", stats: { price: 310 },
          primaryVariant: { variantId: "apple:xStock", symbol: "AAPLx", mint: "MintAAPLx", label: "xStock", tokenProgram: "token-2022", market: { decimals: 8 } },
        }],
      })
      if (href.includes("/assets/apple/variants")) {
        variantCalls += 1
        return jsonResponse(true, { variants: [
          { variantId: "apple:xStock", symbol: "AAPLx", mint: "MintAAPLx", label: "xStock", tokenProgram: "token-2022", market: { decimals: 8 } },
          { variantId: "apple:Ondo", symbol: "AAPLon", mint: "MintAAPLonondo", label: "Ondo", tokenProgram: "token-2022", market: {} },
        ] })
      }
      if (href.includes("titan.exchange/api/prices")) return jsonResponse(true, { MintAAPLx: 310 })
      throw new Error(`Unexpected fetch ${href}`)
    }

    await getCatalog({ force: true })
    const { stock, mode } = await findStock("apple")
    assert.equal(mode, "live")
    assert.equal(variantCalls, 1)
    assert.deepEqual(stock.variants.map((variant) => variant.symbol), ["AAPLx", "AAPLon"])
    assert.deepEqual(stock.variants.map((variant) => variant.decimals), [8, 9])
  })
})

test("mint verification failure makes a known live stock unavailable", async () => {
  await withEnvironment({ TOKENS_API_KEY: "test-key", KOVE_PUBLIC_RELEASE: "true", SOLANA_RPC_URL: "https://rpc.test" }, async () => {
    const originalConsoleError = console.error
    console.error = () => {}
    globalThis.fetch = async (url) => {
      const href = String(url)
      if (href.includes("/assets/curated")) return jsonResponse(true, {
        assets: [{
          assetId: "apple", symbol: "AAPL", name: "Apple", stats: { price: 310 },
          primaryVariant: { variantId: "apple:xStock", symbol: "AAPLx", mint: "MintAAPLx", label: "xStock", tokenProgram: "token-2022", market: { decimals: 8 } },
        }],
      })
      if (href.includes("/assets/apple/variants")) return jsonResponse(true, { variants: [
        { variantId: "apple:xStock", symbol: "AAPLx", mint: "MintAAPLx", label: "xStock", tokenProgram: "token-2022", market: { decimals: 8 } },
      ] })
      if (href === "https://rpc.test") throw new Error("RPC unavailable")
      if (href.includes("titan.exchange/api/prices")) return jsonResponse(true, { MintAAPLx: 310 })
      throw new Error(`Unexpected fetch ${href}`)
    }

    try {
      __resetCatalogCaches()
      await getCatalog({ force: true })
      const result = await findStock("apple")
      assert.equal(result.stock, null)
      assert.equal(result.mode, "unavailable")
      assert.equal(result.reason, "variant-verification-failed")
    } finally {
      console.error = originalConsoleError
    }
  })
})

test("variant hydration is stable when the provider changes its primary variant", async () => {
  let variantCalls = 0
  await withEnvironment({ TOKENS_API_KEY: "test-key", KOVE_PUBLIC_RELEASE: "true", SOLANA_RPC_URL: "https://rpc.test" }, async () => {
    globalThis.fetch = async (url, init = {}) => {
      const href = String(url)
      if (href === "https://rpc.test") {
        const mints = JSON.parse(init.body).params[0]
        return jsonResponse(true, { result: { value: mints.map(() => ({
          owner: "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
          data: { parsed: { info: { decimals: 8 } } },
        })) } })
      }
      if (href.includes("/assets/curated")) return jsonResponse(true, {
        assets: [{
          assetId: "spacex", symbol: "SPCX", name: "SpaceX", stats: { price: 100 },
          variants: [{ variantId: "spacex:plain", symbol: "SPCX", mint: "MintSPCX", label: "xStocks", tokenProgram: "token-2022", market: { decimals: 8 } }],
        }],
      })
      if (href.includes("/assets/spacex/variants")) {
        variantCalls += 1
        const requestedAll = href.includes("variantsMode=all")
        // A provider response without an explicit all-variants contract can
        // expose a different primary variant on each refresh.
        return requestedAll
          ? jsonResponse(true, { variants: [
              { variantId: "spacex:plain", symbol: "SPCX", mint: "MintSPCX", label: "xStocks", tokenProgram: "token-2022", market: { decimals: 8 } },
              { variantId: "spacex:x", symbol: "SPCXx", mint: "MintSPCXx", label: "xStock", tokenProgram: "token-2022", market: { decimals: 8 } },
            ] })
          : jsonResponse(true, { variants: [variantCalls % 2 ?
            { variantId: "spacex:plain", symbol: "SPCX", mint: "MintSPCX", label: "xStocks", tokenProgram: "token-2022", market: { decimals: 8 } } :
            { variantId: "spacex:x", symbol: "SPCXx", mint: "MintSPCXx", label: "xStock", tokenProgram: "token-2022", market: { decimals: 8 } }] })
      }
      if (href.includes("titan.exchange/api/prices")) return jsonResponse(true, { MintSPCX: 100, MintSPCXx: 100 })
      throw new Error(`Unexpected fetch ${href}`)
    }

    __resetCatalogCaches()
    await getCatalog({ force: true })
    const first = await findStock("spacex")
    __resetCatalogCaches({ keepCatalog: true })
    const second = await findStock("spacex")

    assert.equal(variantCalls, 2)
    assert.deepEqual(first.stock.variants.map((variant) => variant.symbol), ["SPCX", "SPCXx"])
    assert.deepEqual(second.stock.variants.map((variant) => variant.symbol), ["SPCX", "SPCXx"])
    assert.deepEqual(second.stock.variants.map((variant) => variant.mint), ["MintSPCX", "MintSPCXx"])
  })
})

test("live quotes preserve Raydium percent units and report every issuer-by-venue attempt", async () => {
  await withEnvironment({ JUPITER_API_KEY: "test-key", KOVE_FEE_RECEIVER: null, SOLANA_RPC_URL: "https://rpc.test", JUPITER_RATE_LIMIT_RPS: "150" }, async () => {
    globalThis.fetch = async (url) => {
      const href = String(url)
      if (href === "https://rpc.test") return jsonResponse(true, { result: { value: { amount: "1000000000", decimals: 9, uiAmountString: "1" } } })
      const isOndo = href.includes("MintAAPLonondo")
      if (href.includes("transaction-v1.raydium.io")) {
        return isOndo
          ? jsonResponse(false, { error: "ROUTE_NOT_FOUND" })
          : jsonResponse(true, { success: true, data: { inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", outputMint: "MintAAPLx", inputAmount: "100000000", outputAmount: "32000000", otherAmountThreshold: "31800000", priceImpactPct: "0.06" } })
      }
      if (href.includes("dexes=Whirlpool")) return jsonResponse(false, { error: isOndo ? "Token is not tradable" : "No routes found" })
      if (isOndo) return jsonResponse(false, { error: "JupiterZ route is available during market hours" })
      if (href.includes("api.jup.ag")) return jsonResponse(true, { inputMint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", outputMint: "MintAAPLx", inAmount: "100000000", outAmount: "31900000", otherAmountThreshold: "31700000", priceImpact: 0.1, router: "metis", requestId: "request-1" })
      throw new Error(`Unexpected fetch ${href}`)
    }
    const stock = {
      assetId: "apple", ticker: "AAPL", name: "Apple", price: 310, change24h: 0, sparkline: [],
      variants: [
        { id: "apple:xStock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AAPLx", mint: "MintAAPLx", decimals: 8, multiplier: "1", tokenProgram: "spl-token" },
        { id: "apple:Ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "AAPLon", mint: "MintAAPLonondo", decimals: 9, multiplier: "1", tokenProgram: "token-2022" },
      ],
    }
    const result = await quoteStock(stock, "100", "live")
    assert.deepEqual(result.candidates.map((candidate) => candidate.venue), ["raydium", "jupiter"])
    assert.equal(result.candidates[0].priceImpactBps, 6)
    assert.deepEqual(result.routeStatuses.map(({ symbol, venue, status, reasonCode }) => ({ symbol, venue, status, reasonCode })), [
      { symbol: "AAPLx", venue: "jupiter", status: "available", reasonCode: null },
      { symbol: "AAPLx", venue: "raydium", status: "available", reasonCode: null },
      { symbol: "AAPLx", venue: "orca", status: "unavailable", reasonCode: "no_route" },
      { symbol: "AAPLon", venue: "jupiter", status: "unavailable", reasonCode: "market_closed" },
      { symbol: "AAPLon", venue: "raydium", status: "unavailable", reasonCode: "no_route" },
      { symbol: "AAPLon", venue: "orca", status: "unavailable", reasonCode: "unsupported_token" },
    ])
  })
})

test("quote snapshot persistence is scheduled after the response path", () => {
  const source = readFileSync(new URL("../api/quotes.js", import.meta.url), "utf8")
  assert.match(source, /waitUntil\(/)
  assert.doesNotMatch(source, /await storeQuoteSnapshot\(/)
})
