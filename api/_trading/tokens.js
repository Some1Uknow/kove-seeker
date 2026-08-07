// Tokens.xyz v1 client for live token market stats + OHLCV history.
// Keyed (x-api-key, same pattern as catalog.js); every failure returns null so
// callers can render an explicit unavailable state.

export const BASE_URL = "https://api.tokens.xyz/v1"

// Mobile ChartRange -> Tokens.xyz interval and Unix time window.
// Intervals: 1m|5m|15m|1H|4H|1D|1W.
// Token history is young; empty candle sets are handled as an unavailable range.
export const RANGES = {
  "1D": { interval: "1m", fallbackIntervals: ["5m", "15m"], durationSeconds: 24 * 60 * 60 },
  "1W": { interval: "1H", durationSeconds: 7 * 24 * 60 * 60 },
  "1M": { interval: "4H", durationSeconds: 30 * 24 * 60 * 60 },
  "1Y": { interval: "1D", durationSeconds: 365 * 24 * 60 * 60 },
  "5Y": { interval: "1W", durationSeconds: 5 * 365 * 24 * 60 * 60 },
}

const STATS_TTL_MS = 300_000
const OHLCV_TTL_MS = 120_000
const MINUTE_OHLCV_TTL_MS = 45_000
const TIMEOUT_MS = 8_000

const statsCache = new Map() // assetId -> { value, expiresAt }
const ohlcvCache = new Map() // `${assetId}:${interval}:${durationSeconds}:${shape}` -> { value, expiresAt }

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

function ohlcvTtlMs(interval) {
  return interval === "1m" ? MINUTE_OHLCV_TTL_MS : OHLCV_TTL_MS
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

function ohlcvUrl(assetId, interval, durationSeconds) {
  const to = Math.floor(Date.now() / 1_000)
  const from = to - durationSeconds
  const params = new URLSearchParams({ interval, from: String(from), to: String(to) })
  return `${BASE_URL}/assets/${encodeURIComponent(assetId)}/ohlcv?${params}`
}

export async function tokensOhlcv(assetId, interval, durationSeconds) {
  const key = `${assetId}:${interval}:${durationSeconds}:closes`
  const hit = cached(ohlcvCache, key)
  if (hit) return hit
  try {
    const url = ohlcvUrl(assetId, interval, durationSeconds)
    const response = await fetchWithTimeout(url)
    if (!response?.ok) return null
    const payload = await response.json()
    const candles = payload?.candles
    if (!Array.isArray(candles) || candles.length === 0) return null
    const closes = candles
      .map((candle) => candle?.close)
      .filter((value) => typeof value === "number" && Number.isFinite(value))
    if (closes.length === 0) return null
    ohlcvCache.set(key, { value: closes, expiresAt: Date.now() + ohlcvTtlMs(interval) })
    return closes
  } catch {
    return null
  }
}

// Same source as tokensOhlcv, but preserves candle timestamps for honest charts.
export async function tokensOhlcvSeries(assetId, interval, durationSeconds) {
  const key = `${assetId}:${interval}:${durationSeconds}:series`
  const hit = cached(ohlcvCache, key)
  if (hit) return hit
  try {
    const url = ohlcvUrl(assetId, interval, durationSeconds)
    const response = await fetchWithTimeout(url)
    if (!response?.ok) return null
    const payload = await response.json()
    const candles = payload?.candles
    if (!Array.isArray(candles) || candles.length === 0) return null
    const series = candles
      .map((candle) => {
        const timestamp = candle?.timestamp ?? candle?.time ?? candle?.t
        const close = candle?.close
        const parsedTime = typeof timestamp === "string" ? Date.parse(timestamp) : Number(timestamp)
        return { timestamp: parsedTime < 10_000_000_000 ? parsedTime * 1_000 : parsedTime, close }
      })
      .filter((point) => Number.isFinite(point.timestamp) && typeof point.close === "number" && Number.isFinite(point.close))
    if (!series.length) return null
    ohlcvCache.set(key, { value: series, expiresAt: Date.now() + ohlcvTtlMs(interval) })
    return series
  } catch {
    return null
  }
}

export async function tokensBestOhlcvSeries(assetId, config) {
  const intervals = [config.interval, ...(config.fallbackIntervals ?? [])]
  for (const interval of intervals) {
    const points = await tokensOhlcvSeries(assetId, interval, config.durationSeconds)
    if (points?.length) return { points, interval }
  }
  return { points: null, interval: config.interval }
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
    const price = Number(market?.price)
    if (!market || !Number.isFinite(price) || price <= 0) return null
    const stats = {
      marketCapUsd: Number(market.marketCap) || 0,
      fdvUsd: Number.isFinite(Number(market.fdv)) ? Number(market.fdv) : null,
      priceUsd: price,
      change24hPct: Number.isFinite(Number(market.priceChange24hPercent)) ? Number(market.priceChange24hPercent) : null,
      volume24hUsd: Number(market.volume24hUSD) || 0,
      liquidityUsd: Number.isFinite(Number(market.liquidity)) ? Number(market.liquidity) : null,
      holders: Number.isFinite(Number(market.holder)) ? Number(market.holder) : null,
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
