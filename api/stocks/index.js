import { getCatalog } from "../_trading/catalog.js"

export default async function handler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET")
    return response.status(405).json({ error: "Method not allowed" })
  }
  // Keep provider refreshes cache-aware; clients cannot bypass the cache to
  // create an unbounded upstream fan-out.
  const catalog = await getCatalog()
  if (catalog.mode === "unavailable") {
    response.setHeader("Cache-Control", "no-store")
    return response.status(503).json({ error: "Live stock data is temporarily unavailable", reason: catalog.reason })
  }
  const query = String(request.query?.q ?? "").trim().toLowerCase()
  const stocks = query ? catalog.stocks.filter((stock) => stock.name.toLowerCase().includes(query) || stock.ticker.toLowerCase().includes(query) || stock.variants.some((variant) => variant.symbol.toLowerCase().includes(query))) : catalog.stocks
  response.setHeader("Cache-Control", catalog.mode === "live" ? "s-maxage=60, stale-while-revalidate=300" : "no-store")
  return response.status(200).json({ stocks, mode: catalog.mode, reason: catalog.reason })
}
