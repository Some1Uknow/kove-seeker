import { fixtureStocks } from "./fixtures.js"

const TOKENS_BASE_URL = "https://api.tokens.xyz/v1"
const cache = globalThis.__koveCatalogCache ?? { value: null, expiresAt: 0 }
globalThis.__koveCatalogCache = cache

function issuerDetails(variant) {
  const haystack = `${variant.issuer ?? ""} ${variant.label ?? ""} ${variant.symbol ?? ""} ${variant.name ?? ""} ${variant.mint ?? ""}`.toLowerCase()
  const symbol = String(variant.symbol ?? "").toLowerCase()
  const mint = String(variant.mint ?? "").toLowerCase()
  if (haystack.includes("ondo") || symbol.endsWith("on") || mint.endsWith("ondo")) return { issuer: "ondo", issuerLabel: "Ondo" }
  if (haystack.includes("xstock") || String(variant.symbol ?? "").endsWith("x")) return { issuer: "xstocks", issuerLabel: "xStocks" }
  return { issuer: String(variant.issuer ?? variant.label ?? "unknown").toLowerCase(), issuerLabel: String(variant.issuer ?? variant.label ?? "Other") }
}

function collectVariants(row) {
  const candidates = [
    ...(Array.isArray(row.variants) ? row.variants : []),
    ...(Array.isArray(row.variantGroups?.tokenizedEquity) ? row.variantGroups.tokenizedEquity : []),
    ...(row.primaryVariant ? [row.primaryVariant] : []),
  ]
  const unique = new Map()
  for (const variant of candidates) {
    if (!variant?.mint || unique.has(variant.mint)) continue
    const issuer = issuerDetails(variant)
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

export async function getCatalog({ force = false } = {}) {
  if (!force && cache.value && cache.expiresAt > Date.now()) return cache.value
  if (!process.env.TOKENS_API_KEY) return { stocks: fixtureStocks, mode: "fixture", reason: "missing-tokens-key" }
  try {
    const response = await fetch(`${TOKENS_BASE_URL}/assets/curated?list=stocks&groupBy=asset&limit=500&variantsMode=all&primaryVariantStrategy=execution_quality`, {
      headers: { "x-api-key": process.env.TOKENS_API_KEY },
      signal: AbortSignal.timeout(6_000),
    })
    if (!response.ok) throw new Error(`Tokens API returned ${response.status}`)
    const stocks = normalizeResponse(await response.json())
    if (!stocks.length) throw new Error("Tokens API returned no stock variants")
    cache.value = { stocks, mode: "live", reason: "live" }
    cache.expiresAt = Date.now() + 60 * 60 * 1_000
    return cache.value
  } catch (error) {
    console.error("catalog fallback", error)
    return { stocks: fixtureStocks, mode: "fixture", reason: "upstream-error" }
  }
}

export async function findStock(assetId) {
  const catalog = await getCatalog()
  return { stock: catalog.stocks.find((item) => item.assetId === assetId) ?? null, mode: catalog.mode, reason: catalog.reason }
}
