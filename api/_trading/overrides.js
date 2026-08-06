// Data-driven catalog overrides.
//
// catalog-overrides.json is the scalable, code-free way to grow the asset
// universe: add a real tokenized stock (mint, ticker, price) as a JSON entry
// and it appears in development/test catalogs — never in the public live
// catalog, which must remain provider-canonical.
//
// Merge semantics (mergeCatalog):
//   - New assetId  -> asset added to the catalog
//   - Existing     -> real price applied, override variants MERGED with the
//                     base's demo variants (demo routes stay visible for
//                     comparison, live-route variants are added alongside)
//   - No price     -> entry skipped (never ships a broken quote)

import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const OVERRIDES_PATH = fileURLToPath(new URL("./catalog-overrides.json", import.meta.url))

let cache = null

export function loadOverrides() {
  if (cache) return cache
  try {
    const raw = JSON.parse(readFileSync(OVERRIDES_PATH, "utf8"))
    cache = { version: raw.version ?? 1, assets: Array.isArray(raw.assets) ? raw.assets : [] }
  } catch (error) {
    cache = { version: 1, assets: [] }
  }
  return cache
}

export function mergeCatalog(baseStocks, overrideAssets) {
  const byAssetId = new Map(baseStocks.map((stock) => [stock.assetId, structuredClone(stock)]))

  for (const entry of overrideAssets ?? []) {
    const price = Number(entry.priceUsd)
    if (!Number.isFinite(price) || price <= 0) continue // never ship an unpriced asset
    const variants = (entry.variants ?? []).filter((v) => v?.mint && v?.symbol).map((v) => ({
      id: v.id ?? `${entry.assetId}:${v.issuer ?? "variant"}`,
      symbol: v.symbol,
      mint: v.mint,
      decimals: Number(v.decimals ?? 8),
      multiplier: v.multiplier ?? "1",
      tokenProgram: v.tokenProgram ?? "spl-token",
      issuer: v.issuer ?? "unknown",
      issuerLabel: v.issuerLabel ?? v.issuer ?? "Other",
    }))
    if (!variants.length) continue

    const existing = byAssetId.get(entry.assetId)
    if (!existing) {
      byAssetId.set(entry.assetId, {
        assetId: entry.assetId,
        ticker: entry.ticker ?? entry.assetId.toUpperCase(),
        name: entry.name ?? entry.ticker ?? entry.assetId,
        price,
        change24h: Number(entry.change24h ?? 0),
        sparkline: entry.sparkline ?? [],
        variants,
      })
      continue
    }

    existing.price = price
    existing.name = entry.name ?? existing.name
    existing.change24h = Number(entry.change24h ?? existing.change24h ?? 0)
    if (entry.sparkline?.length) existing.sparkline = entry.sparkline
    const variantIds = new Set(existing.variants.map((v) => v.id))
    existing.variants = [...existing.variants, ...variants.filter((v) => !variantIds.has(v.id))]
  }

  return [...byAssetId.values()]
}
