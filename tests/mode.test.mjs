import assert from "node:assert/strict"
import test from "node:test"

import { getCatalog } from "../api/_trading/catalog.js"
import { fixtureStocks } from "../api/_trading/fixtures.js"

function resetCatalogCache() {
  globalThis.__koveCatalogCache = { value: null, expiresAt: 0 }
}

async function withFetch(stub, fn) {
  const original = globalThis.fetch
  globalThis.fetch = stub
  try {
    return await fn()
  } finally {
    globalThis.fetch = original
  }
}

test("catalog reports missing-tokens-key reason when no key is configured", async () => {
  resetCatalogCache()
  const previous = process.env.TOKENS_API_KEY
  delete process.env.TOKENS_API_KEY
  try {
    const result = await getCatalog({ force: true })
    assert.equal(result.mode, "fixture")
    assert.equal(result.reason, "missing-tokens-key")
    assert.ok(result.stocks.length > fixtureStocks.length, "override assets expand the catalog")
    for (const stock of fixtureStocks) assert.ok(result.stocks.some((s) => s.assetId === stock.assetId), `base stock ${stock.assetId} present`)
    assert.ok(result.stocks.some((s) => s.assetId === "coin"), "override-only assets present")
  } finally {
    if (previous !== undefined) process.env.TOKENS_API_KEY = previous
  }
})

test("catalog reports upstream-error reason when the tokens API fails", async () => {
  resetCatalogCache()
  const previous = process.env.TOKENS_API_KEY
  process.env.TOKENS_API_KEY = "test-key"
  try {
    const result = await withFetch(async () => {
      throw new Error("network down")
    }, () => getCatalog({ force: true }))
    assert.equal(result.mode, "fixture")
    assert.equal(result.reason, "upstream-error")
    assert.ok(result.stocks.length > fixtureStocks.length, "override assets expand the catalog")
    for (const stock of fixtureStocks) assert.ok(result.stocks.some((s) => s.assetId === stock.assetId), `base stock ${stock.assetId} present`)
  } finally {
    if (previous !== undefined) process.env.TOKENS_API_KEY = previous
  }
})

test("catalog reports live reason when the tokens API succeeds", async () => {
  resetCatalogCache()
  const previous = process.env.TOKENS_API_KEY
  process.env.TOKENS_API_KEY = "test-key"
  try {
    const payload = {
      assets: [
        {
          assetId: "apple",
          symbol: "AAPL",
          name: "Apple",
          stats: { price: 214.38, priceChange24hPercent: 1.24 },
          sparkline: [1, 2, 3],
          imageUrl: null,
          primaryVariant: {
            variantId: "v1",
            symbol: "AAPLx",
            mint: "MintXxx",
            issuer: "xstocks",
            tokenProgram: "token-2022",
            market: { decimals: 8, logoURI: "https://api.tokens.xyz/logos/apple-token.png" },
          },
          variants: [
            {
              variantId: "v1",
              symbol: "AAPLx",
              mint: "MintXxx",
              issuer: "xstocks",
              tokenProgram: "token-2022",
              market: { decimals: 8 },
            },
          ],
        },
      ],
    }
    const stub = async () => ({
      ok: true,
      json: async () => payload,
    })
    const result = await withFetch(stub, () => getCatalog({ force: true }))
    assert.equal(result.mode, "live")
    assert.equal(result.reason, "live")
    assert.ok(result.stocks.length > 1, "live base merged with override assets")
    assert.ok(result.stocks.some((s) => s.assetId === "apple"), "live asset present")
    assert.ok(result.stocks.some((s) => s.assetId === "coin"), "override asset merged into live mode")
    assert.equal(result.stocks.find((s) => s.assetId === "apple").ticker, "AAPL")
    assert.equal(result.stocks.find((s) => s.assetId === "apple").logoUrl, "https://api.tokens.xyz/logos/apple-token.png")
  } finally {
    if (previous !== undefined) process.env.TOKENS_API_KEY = previous
  }
})

test("catalog preserves an unavailable 24-hour change instead of inventing +0.00%", async () => {
  resetCatalogCache()
  const previousKey = process.env.TOKENS_API_KEY
  const previousRelease = process.env.KOVE_PUBLIC_RELEASE
  process.env.TOKENS_API_KEY = "test-key"
  process.env.KOVE_PUBLIC_RELEASE = "true"
  try {
    const payload = {
      assets: [
        {
          assetId: "apple",
          symbol: "AAPL",
          name: "Apple",
          stats: { price: 214.38 },
          variants: [{ variantId: "v1", symbol: "AAPLx", mint: "MintXxx", issuer: "xstocks", tokenProgram: "token-2022", market: { decimals: 8 } }],
        },
      ],
    }
    const result = await withFetch(async () => ({ ok: true, json: async () => payload }), () => getCatalog({ force: true }))
    assert.equal(result.stocks[0].change24h, null)
  } finally {
    if (previousKey === undefined) delete process.env.TOKENS_API_KEY
    else process.env.TOKENS_API_KEY = previousKey
    if (previousRelease === undefined) delete process.env.KOVE_PUBLIC_RELEASE
    else process.env.KOVE_PUBLIC_RELEASE = previousRelease
  }
})

test("getCatalog never throws", async () => {
  resetCatalogCache()
  const previous = process.env.TOKENS_API_KEY
  delete process.env.TOKENS_API_KEY
  try {
    await assert.doesNotReject(() => getCatalog({ force: true }))
  } finally {
    if (previous !== undefined) process.env.TOKENS_API_KEY = previous
  }
})
