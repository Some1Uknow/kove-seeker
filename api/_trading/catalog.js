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
const mintMetadataCache = globalThis.__koveMintMetadataCache ?? new Map()
globalThis.__koveMintMetadataCache = mintMetadataCache
const VARIANT_TTL_MS = 60_000
const VARIANT_QUERY = "?variantsMode=all&primaryVariantStrategy=execution_quality"
const TOKEN_PROGRAM_OWNERS = new Map([
  ["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "spl-token"],
  ["TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", "token-2022"],
])

function nullableNumber(value) {
  if (value == null || value === "") return null
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : null
}

function collectVariants(row, { allowMissingDecimals = false } = {}) {
  const candidates = [
    ...(Array.isArray(row.variants) ? row.variants : []),
    ...(Array.isArray(row.variantGroups?.tokenizedEquity) ? row.variantGroups.tokenizedEquity : []),
    ...(row.primaryVariant ? [row.primaryVariant] : []),
  ]
  const unique = new Map()
  for (const variant of candidates) {
    if (!variant?.mint || unique.has(variant.mint)) continue
    const tokenProgram = variant.tokenProgram === "spl-token" ? "spl-token" : variant.tokenProgram === "token-2022" ? "token-2022" : null
    const decimals = Number(variant.market?.decimals ?? variant.decimals)
    // Mint program and decimals determine raw units and token-account
    // derivation. Unknown metadata is not safely defaultable.
    const validDecimals = Number.isInteger(decimals) && decimals >= 0 && decimals <= 18
    if (!validDecimals && !allowMissingDecimals) continue
    const issuer = resolveIssuer(variant, row)
    unique.set(variant.mint, {
      id: variant.variantId ?? `${row.assetId}:${issuer.issuer}:${variant.mint}`,
      ...issuer,
      symbol: variant.symbol ?? variant.label ?? row.symbol,
      mint: variant.mint,
      decimals: validDecimals ? decimals : null,
      multiplier: String(variant.multiplier ?? variant.uiAmountMultiplier ?? 1),
      tokenProgram,
      stockVariantTier: variant.stockVariantTier,
    })
  }
  // Provider ordering is a ranking, not identity. Keep the catalog order
  // deterministic so a primary-variant change cannot reshuffle the quote
  // fan-out or make the UI appear to switch assets between refreshes.
  return [...unique.values()].sort((a, b) => {
    // Keep the established issuer presentation order while making ordering
    // independent of the upstream variant ranking.
    const issuerRank = (value) => value === "xstocks" ? 0 : value === "ondo" ? 1 : 2
    return issuerRank(a.issuer) - issuerRank(b.issuer) || a.id.localeCompare(b.id) || a.mint.localeCompare(b.mint)
  })
}

async function verifyVariantMetadata(variants) {
  const mints = [...new Set(variants.map((variant) => variant.mint))]
  const missing = mints.filter((mint) => mintMetadataCache.get(mint)?.expiresAt <= Date.now() || !mintMetadataCache.has(mint))
  if (missing.length) {
    if (!process.env.SOLANA_RPC_URL) throw new Error("SOLANA_RPC_URL is required to verify token program ownership")
    const body = await fetch(process.env.SOLANA_RPC_URL, {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(5_000),
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "getMultipleAccounts", params: [missing, { encoding: "jsonParsed", commitment: "confirmed" }] }),
    }).then(async (response) => {
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || payload.error) throw new Error(payload.error?.message ?? `Solana RPC returned ${response.status}`)
      return payload
    })
    const accounts = body.result?.value
    if (!Array.isArray(accounts) || accounts.length !== missing.length) throw new Error("Solana RPC returned incomplete mint metadata")
    for (let index = 0; index < missing.length; index += 1) {
      const account = accounts[index]
      const tokenProgram = TOKEN_PROGRAM_OWNERS.get(account?.owner) ?? null
      const decimals = Number(account?.data?.parsed?.info?.decimals)
      const value = tokenProgram && Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? { tokenProgram, decimals } : null
      mintMetadataCache.set(missing[index], { value, expiresAt: Date.now() + 10 * 60_000 })
    }
  }
  return variants.flatMap((variant) => {
    const verified = mintMetadataCache.get(variant.mint)?.value
    return verified ? [{ ...variant, ...verified }] : []
  })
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
      const response = await fetch(`${TOKENS_BASE_URL}/assets/${encodeURIComponent(assetId)}/variants${VARIANT_QUERY}`, {
        headers: { "x-api-key": process.env.TOKENS_API_KEY },
        signal: AbortSignal.timeout(3_000),
      })
      if (!response.ok) throw new Error(`Tokens variants returned ${response.status}`)
      const payload = await response.json()
      const rawVariants = Array.isArray(payload.variants) ? payload.variants : []
      const fetchedVariants = collectVariants({ assetId, symbol: fallbackStock?.ticker, variants: rawVariants }, { allowMissingDecimals: true })
      // Never replace a known catalog variant with a provider response that
      // only contains the current primary. The catalog snapshot is the source
      // of truth for the asset universe; hydration may only add identities.
      const variants = collectVariants({
        assetId,
        symbol: fallbackStock?.ticker,
        variants: [...(fallbackStock?.variants ?? []), ...fetchedVariants],
      }, { allowMissingDecimals: true })
      const verifiedVariants = await verifyVariantMetadata(variants)
      if (!verifiedVariants.length) throw new Error(`Tokens returned no verifiable variants for ${assetId}`)
      const primary = rawVariants.find((variant) => variant.mint === fallbackStock?.variants?.[0]?.mint) ?? rawVariants[0] ?? {}
      const ticker = fallbackStock?.ticker ?? canonicalTicker(primary.symbol, assetId)
      const market = primary.market ?? {}
      const stock = {
        assetId,
        ticker,
        name: fallbackStock?.name ?? canonicalName(primary.name, ticker),
        logoUrl: fallbackStock?.logoUrl ?? market.logoURI ?? market.logoUri ?? null,
        // Price belongs to the asset snapshot, not whichever issuer the
        // provider happened to rank first in this response.
        price: Number(fallbackStock?.price ?? market.price ?? 0),
        change24h: nullableNumber(market.priceChange24hPercent ?? fallbackStock?.change24h),
        sparkline: fallbackStock?.sparkline ?? [],
        variants: verifiedVariants,
      }
      variantCache.set(assetId, { stock, variants: verifiedVariants, expiresAt: Date.now() + VARIANT_TTL_MS })
      return stock
    })()
    pendingVariants.set(assetId, pending)
  }

  try {
    return await pending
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
    try {
      const liveStock = await hydrateLiveVariants(cachedCatalogStock ?? assetId)
      if (liveStock) return { stock: liveStock, mode: "live", reason: "live" }
    } catch (error) {
      console.error("live variant verification error", error)
      const catalog = await getCatalog()
      const knownStock = catalog.stocks.find((item) => item.assetId === assetId) ?? null
      if (!knownStock) return { stock: null, mode: catalog.mode, reason: catalog.reason }
      return { stock: null, mode: "unavailable", reason: "variant-verification-failed" }
    }
  }
  const catalog = await getCatalog()
  const stock = catalog.stocks.find((item) => item.assetId === assetId) ?? null
  if (!stock || catalog.mode !== "live") return { stock, mode: catalog.mode, reason: catalog.reason }
  try {
    return { stock: await hydrateLiveVariants(stock), mode: "live", reason: "live" }
  } catch (error) {
    console.error("live variant verification error", error)
    return { stock: null, mode: "unavailable", reason: "variant-verification-failed" }
  }
}

// Test seam for refresh/primary-variant regression coverage. Production state
// remains process-local and can be safely discarded between serverless turns.
export function __resetCatalogCaches({ keepCatalog = false } = {}) {
  if (!keepCatalog) {
    cache.value = null
    cache.expiresAt = 0
  }
  variantCache.clear()
  pendingVariants.clear()
  mintMetadataCache.clear()
}
