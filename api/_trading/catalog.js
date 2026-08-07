import { fixtureStocks } from "./fixtures.js"
import { resolveIssuer } from "./issuers.js"
import { loadOverrides, mergeCatalog } from "./overrides.js"
import { getTitanPrices } from "./venues/titan.js"

const TOKENS_BASE_URL = "https://api.tokens.xyz/v1"
const cache = globalThis.__koveCatalogCache ?? { value: null, expiresAt: 0 }
globalThis.__koveCatalogCache = cache
const titanPriceCache = { value: null, expiresAt: 0 }
const variantCache = globalThis.__koveVariantCache ?? new Map()
globalThis.__koveVariantCache = variantCache
const pendingVariants = globalThis.__kovePendingVariants ?? new Map()
globalThis.__kovePendingVariants = pendingVariants
const VARIANT_TTL_MS = 60_000

function nullableNumber(value) {
  if (value == null || value === "") return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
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
    logoUrl: row.imageUrl ?? row.logoUrl ?? row.primaryVariant?.market?.logoURI ?? row.primaryVariant?.market?.logoUri ?? null,
    price: Number(row.stats?.price ?? row.canonicalMarket?.price ?? row.price ?? 0),
    change24h: nullableNumber(row.stats?.priceChange24hPercent ?? row.change24h),
    // A missing sparkline is an unavailable data point, never a synthetic chart.
    sparkline: Array.isArray(row.sparkline) ? row.sparkline.filter((value) => typeof value === "number" && Number.isFinite(value)) : [],
    variants: collectVariants(row),
  })).filter((stock) => stock.assetId && stock.variants.length > 0)
}

function canonicalTicker(symbol, assetId) {
  const value = String(symbol ?? "").trim()
  if (/on$/i.test(value)) return value.slice(0, -2)
  if (/x$/i.test(value)) return value.slice(0, -1)
  return value || String(assetId).toUpperCase()
}

function canonicalName(name, ticker) {
  return String(name ?? ticker).replace(/\s+\(Ondo Tokenized\)$/i, "").replace(/\s+xStock$/i, "").trim()
}

async function hydrateLiveVariants(stockOrAssetId) {
  const fallbackStock = typeof stockOrAssetId === "string" ? null : stockOrAssetId
  const assetId = typeof stockOrAssetId === "string" ? stockOrAssetId : stockOrAssetId.assetId
  const cached = variantCache.get(assetId)
  if (cached?.expiresAt > Date.now()) return cached.stock ?? (fallbackStock ? { ...fallbackStock, variants: cached.variants } : null)

  let pending = pendingVariants.get(assetId)
  if (!pending) {
    pending = (async () => {
      const response = await fetch(`${TOKENS_BASE_URL}/assets/${encodeURIComponent(assetId)}/variants`, {
        headers: { "x-api-key": process.env.TOKENS_API_KEY },
        signal: AbortSignal.timeout(3_000),
      })
      if (!response.ok) throw new Error(`Tokens variants returned ${response.status}`)
      const payload = await response.json()
      const rawVariants = Array.isArray(payload.variants) ? payload.variants : []
      const variants = collectVariants({ assetId, symbol: fallbackStock?.ticker, variants: rawVariants })
      if (!variants.length) throw new Error(`Tokens returned no variants for ${assetId}`)
      const primary = rawVariants[0] ?? {}
      const ticker = fallbackStock?.ticker ?? canonicalTicker(primary.symbol, assetId)
      const market = primary.market ?? {}
      const stock = {
        assetId,
        ticker,
        name: fallbackStock?.name ?? canonicalName(primary.name, ticker),
        logoUrl: fallbackStock?.logoUrl ?? market.logoURI ?? market.logoUri ?? null,
        price: Number(market.price ?? fallbackStock?.price ?? 0),
        change24h: nullableNumber(market.priceChange24hPercent ?? fallbackStock?.change24h),
        sparkline: fallbackStock?.sparkline ?? [],
        variants,
      }
      variantCache.set(assetId, { stock, variants, expiresAt: Date.now() + VARIANT_TTL_MS })
      return stock
    })()
    pendingVariants.set(assetId, pending)
  }

  try {
    return await pending
  } catch {
    // Keep the catalog's primary variant usable if live variant expansion fails.
    return fallbackStock
  } finally {
    if (pendingVariants.get(assetId) === pending) pendingVariants.delete(assetId)
  }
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
  const publicRelease = process.env.KOVE_PUBLIC_RELEASE === "true"
  // Static overrides are a test/development seam. A public live catalog must
  // be the provider's canonical universe so stale mints, prices, or logos
  // cannot leak back into a healthy response.
  const merged = publicRelease && mode === "live" ? structuredClone(stocks) : mergeCatalog(stocks, loadOverrides().assets)
  await enrichPrices(merged)
  return { stocks: merged.filter((stock) => Number.isFinite(stock.price) && stock.price > 0), mode, reason }
}

export async function getCatalog({ force = false } = {}) {
  const publicRelease = process.env.KOVE_PUBLIC_RELEASE === "true"
  if (!force && cache.value && cache.expiresAt > Date.now() && (!publicRelease || cache.value.mode === "live")) return cache.value
  if (!process.env.TOKENS_API_KEY) {
    if (publicRelease) return { stocks: [], mode: "unavailable", reason: "missing-tokens-key" }
    return finalize(fixtureStocks, "fixture", "missing-tokens-key")
  }
  try {
    const response = await fetch(`${TOKENS_BASE_URL}/assets/curated?list=stocks&groupBy=asset&limit=500&variantsMode=all&primaryVariantStrategy=execution_quality`, {
      headers: { "x-api-key": process.env.TOKENS_API_KEY },
      signal: AbortSignal.timeout(6_000),
    })
    if (!response.ok) throw new Error(`Tokens API returned ${response.status}`)
    const stocks = normalizeResponse(await response.json())
    if (!stocks.length) throw new Error("Tokens API returned no stock variants")
    cache.value = await finalize(stocks, "live", "live")
    // Keep list prices/logos reasonably fresh without turning every pull-to-refresh
    // into an unbounded provider fan-out. Quotes remain independently live.
    cache.expiresAt = Date.now() + 60_000
    return cache.value
  } catch (error) {
    console.error("catalog upstream error", error)
    if (publicRelease) return { stocks: [], mode: "unavailable", reason: "upstream-error" }
    return finalize(fixtureStocks, "fixture", "upstream-error")
  }
}

export async function findStock(assetId) {
  if (process.env.TOKENS_API_KEY) {
    const cachedCatalogStock = cache.value?.mode === "live" ? cache.value.stocks.find((item) => item.assetId === assetId) ?? null : null
    const liveStock = await hydrateLiveVariants(cachedCatalogStock ?? assetId)
    if (liveStock) return { stock: liveStock, mode: "live", reason: "live" }
  }
  const catalog = await getCatalog()
  const stock = catalog.stocks.find((item) => item.assetId === assetId) ?? null
  return { stock: stock && catalog.mode === "live" ? await hydrateLiveVariants(stock) : stock, mode: catalog.mode, reason: catalog.reason }
}
