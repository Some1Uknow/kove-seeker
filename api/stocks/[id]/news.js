import { findStock } from "../../_trading/catalog.js"
import { getCompanyNews } from "../../_market/alpha-vantage.js"

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET")
    return response.status(405).json({ error: "Method not allowed" })
  }
  const assetId = String(request.query?.id ?? "").trim()
  if (!assetId) return response.status(400).json({ error: "Missing asset id" })
  const { stock, mode } = await findStock(assetId)
  if (mode === "unavailable") return response.status(503).json({ error: "Live stock data is temporarily unavailable" })
  if (!stock) return response.status(404).json({ error: "Unknown asset" })
  try {
    const news = await getCompanyNews(stock.ticker)
    response.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=300")
    return response.status(200).json({ source: "live", asOf: new Date().toISOString(), news })
  } catch (error) {
    console.error("news error", error)
    response.setHeader("Cache-Control", "no-store")
    return response.status(503).json({ error: "News is temporarily unavailable" })
  }
}
