import { getCatalog } from "../../_trading/catalog.js"
import { RANGES, tokensAssetStats, tokensOhlcv } from "../../_trading/tokens.js"

// GET /api/stocks/:assetId/detail — live token market stats + price history from
// Tokens.xyz (same keyed source as the catalog). Falls back to HTTP 503 when the
// provider is unavailable so the mobile client keeps its labeled fixture detail
// (demo chips) instead of silently showing stale data.
const CACHE_TTL_MS = 60_000
const detailCache = new Map() // assetId -> { value, expiresAt }

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET")
    return response.status(405).json({ error: "Method not allowed" })
  }

  const assetId = String(request.query?.assetId ?? "").trim()
  if (!assetId) return response.status(400).json({ error: "Missing asset id" })

  const cachedDetail = detailCache.get(assetId)
  if (cachedDetail && cachedDetail.expiresAt > Date.now()) {
    response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300")
    return response.status(200).json({ detail: cachedDetail.value })
  }

  const catalog = await getCatalog({ force: request.query?.refresh === "1" })
  const stock = catalog.stocks.find((item) => item.assetId === assetId)
  if (!stock) return response.status(404).json({ error: "Unknown asset" })

  const financials = await tokensAssetStats(assetId)
  if (!financials) {
    response.setHeader("Cache-Control", "no-store")
    return response.status(503).json({ error: "Live market data unavailable — fixture detail is labeled" })
  }

  const history = {}
  for (const range of Object.keys(RANGES)) {
    const { interval, range: tokensRange } = RANGES[range]
    const closes = await tokensOhlcv(assetId, interval, tokensRange)
    history[range] = closes ?? [] // empty range -> mobile falls back to its fixture series
  }

  const detail = {
    source: "live",
    financials,
    news: [], // no keyless news source — mobile hides the empty section
    sentiment: { score: 0, label: "—" }, // no sentiment source — mobile hides it
    history,
  }

  detailCache.set(assetId, { value: detail, expiresAt: Date.now() + CACHE_TTL_MS })
  response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300")
  return response.status(200).json({ detail })
}

// Test seam: reset the in-memory detail cache between test cases.
export function __resetDetailCache() {
  detailCache.clear()
}
