import assert from "node:assert/strict"
import test from "node:test"

import { registerIssuer, resolveIssuer } from "../api/_trading/issuers.js"

const xstocksVariant = { symbol: "AAPLx", issuer: "xstocks", label: "xStocks", name: "Apple", mint: "MintX" }
const ondoVariant = { symbol: "AAPLon", issuer: "ondo", label: "Ondo", name: "Apple", mint: "MintO" }
const bareVariant = { symbol: "GOLDB", issuer: "backed", label: "Backed", name: "Gold", mint: "MintB" }
const unknownVariant = { symbol: "SOMECO", issuer: "someco", label: "SomeCo", name: "Something", mint: "MintS" }

test("resolves xstocks variants via registry rules", () => {
  assert.deepEqual(resolveIssuer(xstocksVariant, {}), { issuer: "xstocks", issuerLabel: "xStocks" })
})

test("resolves ondo variants via registry rules", () => {
  assert.deepEqual(resolveIssuer(ondoVariant, {}), { issuer: "ondo", issuerLabel: "Ondo" })
})

test("resolves a new issuer declared only via registerIssuer", () => {
  registerIssuer({ key: "backed", label: "Backed", match: { symbolSuffix: "b" } })
  assert.deepEqual(resolveIssuer(bareVariant, {}), { issuer: "backed", issuerLabel: "Backed" })
})

test("falls back to variant issuer metadata when no rule matches", () => {
  assert.deepEqual(resolveIssuer(unknownVariant, {}), { issuer: "someco", issuerLabel: "SomeCo" })
})

test("falls back to unknown label when variant carries no issuer metadata", () => {
  assert.deepEqual(resolveIssuer({ symbol: "NOPE", mint: "MintN" }, {}), { issuer: "unknown", issuerLabel: "Other" })
})

test("does not mislabel unrelated SpaceX products merely because their symbols end in X", () => {
  assert.deepEqual(resolveIssuer({ symbol: "SPCX", issuer: "Backpack Securities", label: "Backpack Securities", mint: "Mint" }, {}), { issuer: "backpack securities", issuerLabel: "Backpack Securities" })
  assert.deepEqual(resolveIssuer({ symbol: "TSPX", issuer: "RWA.xyz", label: "TSPX", mint: "Mint" }, {}), { issuer: "rwa.xyz", issuerLabel: "TSPX" })
  assert.deepEqual(resolveIssuer({ symbol: "SPACEX", label: "PreStocks", mint: "Mint" }, {}), { issuer: "prestocks", issuerLabel: "PreStocks" })
})

test("issuer resolution is idempotent and preserves a normalized display label", () => {
  assert.deepEqual(resolveIssuer({ symbol: "SPCX", issuer: "backpack securities", issuerLabel: "Backpack Securities", mint: "Mint" }, {}), { issuer: "backpack securities", issuerLabel: "Backpack Securities" })
})

test("registry rules are order-sensitive: most recently registered wins", () => {
  registerIssuer({ key: "first", label: "First", match: { symbolSuffix: "x" } })
  registerIssuer({ key: "second", label: "Second", match: { symbolSuffix: "x" } })
  assert.equal(resolveIssuer(xstocksVariant, {}).issuer, "second")
})
