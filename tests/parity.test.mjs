// Fixture price parity guard.
//
// catalog-overrides.json is the single source of truth for fixture prices.
// This test fails if the server fixtures (api/_trading/fixtures.js) or the
// mobile fixtures (apps/mobile/src/fixtures.ts) drift from it for any shared
// assetId — a list price that disagrees with the quote price is a
// consumer-visible defect.

import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import test from "node:test"

const ROOT = new URL("../", import.meta.url)

function extractPrices(filePath) {
  const text = readFileSync(new URL(filePath, ROOT), "utf8")
  const prices = {}
  for (const match of text.matchAll(/assetId:\s*"([a-z0-9]+)"[^]*?price:\s*([\d.]+)/g)) {
    prices[match[1]] = Number(match[2])
  }
  return prices
}

function extractOverrides() {
  const raw = JSON.parse(readFileSync(new URL("api/_trading/catalog-overrides.json", ROOT), "utf8"))
  const prices = {}
  for (const asset of raw.assets ?? []) prices[asset.assetId] = Number(asset.priceUsd)
  return prices
}

test("server fixture prices match catalog-overrides for shared assets", () => {
  const serverFixtures = extractPrices("api/_trading/fixtures.js")
  const overrides = extractOverrides()
  const shared = Object.keys(serverFixtures).filter((id) => overrides[id] !== undefined)
  assert.ok(shared.length > 0, "expected at least one shared asset")
  for (const assetId of shared) {
    assert.equal(
      serverFixtures[assetId],
      overrides[assetId],
      `server fixture price for ${assetId} (${serverFixtures[assetId]}) drifted from override (${overrides[assetId]})`,
    )
  }
})

test("mobile fixture prices match catalog-overrides for shared assets", () => {
  const mobileFixtures = extractPrices("apps/mobile/src/fixtures.ts")
  const overrides = extractOverrides()
  const shared = Object.keys(mobileFixtures).filter((id) => overrides[id] !== undefined)
  assert.ok(shared.length > 0, "expected at least one shared asset")
  for (const assetId of shared) {
    assert.equal(
      mobileFixtures[assetId],
      overrides[assetId],
      `mobile fixture price for ${assetId} (${mobileFixtures[assetId]}) drifted from override (${overrides[assetId]})`,
    )
  }
})
