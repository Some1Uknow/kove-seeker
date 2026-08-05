import { fixtureStocks } from "./fixtures.js"
import { resolveIssuer } from "./issuers.js"
import { loadOverrides, mergeCatalog } from "./overrides.js"
import { getTitanPrices } from "./venues/titan.js"

const TOKENS_BASE_URL = "https://api.tokens.xyz/v1"
const cache = globalThis.__koveCatalogCache ?? { value: null, expiresAt: 0 }
globalThis.__koveCatalogCache = cache
const titanPriceCache = { value: null, expiresAt: 0 }

function collectVariants(row) {
  const candidates = [
    ...(Array.isArray(row.variants) ? row.variants : []),
    ...(Array.isArray(row.variantGroups?.tokenizedEquity) ? row.variantGroups.tokenizedEquity : []),
    ...(row.primaryVariant ? [row.primaryVariant] : []),
  ]
  const unique = new Map()
  for (const variant of candidates) {
    if (!variant?.mint || unique.has(variant.mint)) continue
    const issuer = resolveIssuer(variant, row)
    unique.set(variant.mint, {
      id: variant.variantId ?? `${row.assetId}:${issuer.issuer}:${variant.mint}`,
      ...issuer,
      symbol: variant.symbol ?? variant.label ?? row.symbol,
      mint: variant.mint,
      decimals: Number(variant.market?.decimals ?? variant.decimals ?? 8),
      multiplier: String(variant.multiplier ?? variant.uiAmountMultiplier ?? 1),
      tokenProgram: variant.tokenProgram === "spl-token" ? "spl-token" : "token-2022",
      stockVariantTier: variant.stockVariantTier,
    })
  }
  return [...unique.values()]
}

function normalizeResponse(payload) {
  const rows = payload.assets ?? payload.items ?? payload.results ?? payload.data ?? []
  if (!Array.isArray(rows)) return []
  return rows.map((row) => ({
    assetId: row.assetId,
    ticker: row.symbol ?? row.ticker ?? String(row.assetId).toUpperCase(),
    name: row.name ?? row.profile?.name ?? row.symbol ?? row.assetId,
    logoUrl: row.imageUrl ?? row.logoUrl ?? null,
    price: Number(row.stats?.price ?? row.canonicalMarket?.price ?? row.price ?? 0),
    change24h: Number(row.stats?.priceChange24hPercent ?? row.change24h ?? 0),
    sparkline: row.sparkline ?? [45, 47, 46, 50, 49, 53, 55, 54, 58, 57, 61, 63],
    variants: collectVariants(row),
  })).filter((stock) => stock.assetId && stock.variants.length > 0)
}

async function enrichPrices(stocks) {
  if (titanPriceCache.expiresAt <= Date.now()) {
    try {
      const mints = [...new Set(stocks.flatMap((stock) => stock.variants.map((variant) => variant.mint)).filter((mint) => mint && !String(mint).startsWith("fixture-")))]
      titanPriceCache.value = mints.length ? await getTitanPrices(mints) : null
    } catch {
      titanPriceCache.value = null
    }
    titanPriceCache.expiresAt = Date.now() + 30_000
  }
  const prices = titanPriceCache.value ?? {}
  for (const stock of stocks) {
    for (const variant of stock.variants) {
      const price = prices[variant.mint]
      if (typeof price === "number" && price > 0) stock.price = price
    }
  }
}

async function finalize(stocks, mode, reason) {
  const merged = mergeCatalog(stocks, loadOverrides().assets)
  await enrichPrices(merged)
  return { stocks: merged, mode, reason }
}

export async function getCatalog({ force = false } = {}) {
  if (!force && cache.value && cache.expiresAt > Date.now()) return cache.value
  if (!process.env.TOKENS_API_KEY) return finalize(fixtureStocks, "fixture", "missing-tokens-key")
  try {
    const response = await fetch(`${TOKENS_BASE_URL}/assets/curated?list=stocks&groupBy=asset&limit=500&variantsMode=all&primaryVariantStrategy=execution_quality`, {
      headers: { "x-api-key": process.env.TOKENS_API_KEY },
      signal: AbortSignal.timeout(6_000),
    })
    if (!response.ok) throw new Error(`Tokens API returned ${response.status}`)
    const stocks = normalizeResponse(await response.json())
    if (!stocks.length) throw new Error("Tokens API returned no stock variants")
    cache.value = await finalize(stocks, "live", "live")
    cache.expiresAt = Date.now() + 60 * 60 * 1_000
    return cache.value
  } catch (error) {
    console.error("catalog fallback", error)
    return finalize(fixtureStocks, "fixture", "upstream-error")
  }
}

export async function findStock(assetId) {
  const catalog = await getCatalog()
  return { stock: catalog.stocks.find((item) => item.assetId === assetId) ?? null, mode: catalog.mode, reason: catalog.reason }
}
