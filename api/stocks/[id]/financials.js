import { findStock } from "../../_trading/catalog.js"
import { getCompanyFinancials } from "../../_market/alpha-vantage.js"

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
    const financials = await getCompanyFinancials(stock.ticker)
    response.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=1800")
    return response.status(200).json({ source: "live", asOf: new Date().toISOString(), financials })
  } catch (error) {
    console.error("financials error", error)
    response.setHeader("Cache-Control", "no-store")
    return response.status(503).json({ error: "Financial data is temporarily unavailable" })
  }
}
