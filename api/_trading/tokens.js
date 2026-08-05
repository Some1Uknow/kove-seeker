// Tokens.xyz v1 client for live token market stats + OHLCV history.
// Keyed (x-api-key, same pattern as catalog.js); every failure returns null so
// callers fall back to labeled fixture data honestly.

export const BASE_URL = "https://api.tokens.xyz/v1"

// Mobile ChartRange -> Tokens.xyz interval/range. Intervals: 1m|5m|15m|1H|4H|1D|1W.
// Token history is young; empty candle sets are handled by the caller's fixture fallback.
export const RANGES = {
  "1D": { interval: "1D", range: "1d" },
  "1W": { interval: "1D", range: "1w" },
  "1M": { interval: "1D", range: "1mo" },
  "1Y": { interval: "1D", range: "1y" },
  "5Y": { interval: "1W", range: "5y" },
}

const STATS_TTL_MS = 300_000
const OHLCV_TTL_MS = 120_000
const TIMEOUT_MS = 8_000

const statsCache = new Map() // assetId -> { value, expiresAt }
const ohlcvCache = new Map() // `${assetId}:${range}` -> { value, expiresAt }

function cached(map, key) {
  const entry = map.get(key)
  if (entry && entry.expiresAt > Date.now()) return entry.value
  map.delete(key)
  return undefined
}

function headers() {
  const apiKey = process.env.TOKENS_API_KEY
  return { "User-Agent": "kove", ...(apiKey ? { "x-api-key": apiKey } : {}) }
}

async function fetchWithTimeout(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, { headers: headers(), signal: controller.signal })
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function tokensOhlcv(assetId, interval, range) {
  const key = `${assetId}:${range}`
  const hit = cached(ohlcvCache, key)
  if (hit) return hit
  try {
    const url = `${BASE_URL}/assets/${encodeURIComponent(assetId)}/ohlcv?interval=${interval}&range=${encodeURIComponent(range)}`
    const response = await fetchWithTimeout(url)
    if (!response?.ok) return null
    const payload = await response.json()
    const candles = payload?.candles
    if (!Array.isArray(candles) || candles.length === 0) return null
    const closes = candles
      .map((candle) => candle?.close)
      .filter((value) => typeof value === "number" && Number.isFinite(value))
    if (closes.length === 0) return null
    ohlcvCache.set(key, { value: closes, expiresAt: Date.now() + OHLCV_TTL_MS })
    return closes
  } catch {
    return null
  }
}

export async function tokensAssetStats(assetId) {
  const hit = cached(statsCache, assetId)
  if (hit) return hit
  try {
    const url = `${BASE_URL}/assets/${encodeURIComponent(assetId)}/variants`
    const response = await fetchWithTimeout(url)
    if (!response?.ok) return null
    const payload = await response.json()
    const variants = payload?.variants
    if (!Array.isArray(variants) || variants.length === 0) return null
    // Primary executable variant = highest-liquidity first (API sorts by liquidity).
    const market = variants[0]?.market
    if (!market || typeof market.price !== "number") return null
    const stats = {
      marketCapUsd: market.marketCap ?? 0,
      fdvUsd: typeof market.fdv === "number" ? market.fdv : null,
      priceUsd: market.price,
      change24hPct: typeof market.priceChange24hPercent === "number" ? market.priceChange24hPercent : null,
      volume24hUsd: market.volume24hUSD ?? 0,
      liquidityUsd: typeof market.liquidity === "number" ? market.liquidity : null,
      holders: typeof market.holder === "number" ? market.holder : null,
    }
    statsCache.set(assetId, { value: stats, expiresAt: Date.now() + STATS_TTL_MS })
    return stats
  } catch {
    return null
  }
}

// Test seam: reset in-memory caches between test cases.
export function __resetTokensCaches() {
  statsCache.clear()
  ohlcvCache.clear()
}
