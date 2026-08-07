import { getCatalog } from "../../_trading/catalog.js"
import { RANGES, tokensAssetStats, tokensBestOhlcvSeries } from "../../_trading/tokens.js"

// GET /api/stocks/:assetId/detail — live token market stats + price history from
// Tokens.xyz (the same keyed source as the catalog). A provider outage is an
// explicit 503; the public app never substitutes synthetic history.
const CACHE_TTL_MS = 60_000
const detailCache = new Map() // assetId -> { value, expiresAt }

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET")
    return response.status(405).json({ error: "Method not allowed" })
  }

  const assetId = String(request.query?.id ?? request.query?.assetId ?? "").trim()
  if (!assetId) return response.status(400).json({ error: "Missing asset id" })

  const cachedDetail = detailCache.get(assetId)
  if (cachedDetail && cachedDetail.expiresAt > Date.now()) {
    response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300")
    return response.status(200).json({ detail: cachedDetail.value })
  }

  const catalog = await getCatalog()
  if (catalog.mode === "unavailable") {
    response.setHeader("Cache-Control", "no-store")
    return response.status(503).json({ error: "Live stock data is temporarily unavailable" })
  }
  const stock = catalog.stocks.find((item) => item.assetId === assetId)
  if (!stock) return response.status(404).json({ error: "Unknown asset" })

  const financials = await tokensAssetStats(assetId)
  if (!financials) {
    response.setHeader("Cache-Control", "no-store")
    return response.status(503).json({ error: "Live market data is temporarily unavailable" })
  }

  const rangeResults = await Promise.all(Object.entries(RANGES).map(async ([range, config]) => {
    const result = await tokensBestOhlcvSeries(assetId, config)
    return { range, points: result.points ?? [], interval: result.interval }
  }))
  const history = Object.fromEntries(rangeResults.map(({ range, points }) => [range, points]))
  const historyIntervals = Object.fromEntries(rangeResults.map(({ range, interval }) => [range, interval]))

  const detail = {
    source: "live",
    asOf: new Date().toISOString(),
    financials,
    history,
    historyIntervals,
  }

  detailCache.set(assetId, { value: detail, expiresAt: Date.now() + CACHE_TTL_MS })
  response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300")
  return response.status(200).json({ detail })
}

// Test seam: reset the in-memory detail cache between test cases.
export function __resetDetailCache() {
  detailCache.clear()
}
