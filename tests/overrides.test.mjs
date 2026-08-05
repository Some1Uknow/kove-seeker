import assert from "node:assert/strict"
import test from "node:test"

import { loadOverrides, mergeCatalog } from "../api/_trading/overrides.js"

const baseStock = (assetId, price, variants) => ({ assetId, ticker: assetId.toUpperCase(), name: assetId, price, change24h: 0, sparkline: [], variants })

const fixtureLike = [
  baseStock("aapl", 214.38, [
    { id: "apple:xstock", symbol: "AAPLx", mint: "fixture-aaplx", decimals: 8, multiplier: "1", tokenProgram: "spl-token", issuer: "xstocks", issuerLabel: "xStocks" },
    { id: "apple:ondo", symbol: "AAPLon", mint: "fixture-aaplon", decimals: 8, multiplier: "1", tokenProgram: "spl-token", issuer: "ondo", issuerLabel: "Ondo" },
  ]),
]

test("loadOverrides reads the seeded catalog-overrides file", () => {
  const overrides = loadOverrides()
  assert.ok(Array.isArray(overrides.assets))
  assert.ok(overrides.assets.length >= 10, `expected >=10 override assets, got ${overrides.assets.length}`)
  for (const asset of overrides.assets) {
    assert.ok(asset.assetId && asset.ticker && asset.name, "override needs identity fields")
    assert.ok(asset.variants?.length > 0 && asset.variants[0].mint, "override needs a real mint")
  }
})

test("mergeCatalog adds new assets to the base", () => {
  const overrides = [{ assetId: "coin", ticker: "COIN", name: "Coinbase", priceUsd: 150.43, change24h: 0, sparkline: [], variants: [{ id: "coin:xstocks", symbol: "COIN", mint: "J25jdsEgTnAwB4nVq3dEQhwekbXCnVTGzFpVMPScXRgK", decimals: 8, multiplier: "1", tokenProgram: "spl-token", issuer: "xstocks", issuerLabel: "xStocks" }] }]
  const merged = mergeCatalog(fixtureLike, overrides)
  assert.equal(merged.length, 2)
  assert.equal(merged.find((s) => s.assetId === "coin").price, 150.43)
})

test("mergeCatalog merges variants into overlapping assets and applies the real price", () => {
  const overrides = [{ assetId: "aapl", ticker: "AAPL", name: "Apple Inc", priceUsd: 309.25, change24h: 0, sparkline: [], variants: [{ id: "aapl:xstocks", symbol: "AAPL", mint: "8bpRdBGPt354VfABL5xugP3pmYZ2tQjzRcqjg2kmwfbF", decimals: 8, multiplier: "1", tokenProgram: "spl-token", issuer: "xstocks", issuerLabel: "xStocks" }] }]
  const merged = mergeCatalog(fixtureLike, overrides)
  const aapl = merged.find((s) => s.assetId === "aapl")
  assert.equal(aapl.price, 309.25)
  assert.equal(aapl.variants.length, 3, "base demo variants preserved, real variant added")
  assert.ok(aapl.variants.some((v) => v.mint === "8bpRdBGPt354VfABL5xugP3pmYZ2tQjzRcqjg2kmwfbF"))
  assert.ok(aapl.variants.some((v) => v.mint === "fixture-aaplx"), "demo variant kept")
})

test("mergeCatalog skips override entries without a usable price", () => {
  const overrides = [{ assetId: "noprice", ticker: "NOPRICE", name: "No Price", priceUsd: null, variants: [{ id: "noprice:x", symbol: "NOPRICE", mint: "Mint", decimals: 8, multiplier: "1", tokenProgram: "spl-token", issuer: "xstocks", issuerLabel: "xStocks" }] }]
  const merged = mergeCatalog(fixtureLike, overrides)
  assert.equal(merged.length, 1, "unpriced overrides are dropped")
})

test("mergeCatalog is deterministic and idempotent", () => {
  const overrides = [{ assetId: "coin", ticker: "COIN", name: "Coinbase", priceUsd: 150.43, change24h: 0, sparkline: [], variants: [{ id: "coin:xstocks", symbol: "COIN", mint: "J25jdsEgTnAwB4nVq3dEQhwekbXCnVTGzFpVMPScXRgK", decimals: 8, multiplier: "1", tokenProgram: "spl-token", issuer: "xstocks", issuerLabel: "xStocks" }] }]
  const first = mergeCatalog(fixtureLike, overrides)
  const second = mergeCatalog(fixtureLike, overrides)
  assert.deepEqual(first, second)
})
