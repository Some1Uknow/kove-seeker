import { randomUUID } from "node:crypto"
import { findStock } from "./_trading/catalog.js"
import { quoteStock } from "./_trading/providers.js"
import { rateLimit } from "./_trading/rate-limit.js"
import { storeQuoteSnapshot } from "./_trading/store.js"
import { getTitanPrices } from "./_trading/venues/titan.js"

const SOL_MINT = "So11111111111111111111111111111111111111112"
const solPriceCache = { value: null, expiresAt: 0 }

async function getSolUsd() {
  if (solPriceCache.expiresAt > Date.now()) return solPriceCache.value
  try {
    const prices = await getTitanPrices([SOL_MINT])
    solPriceCache.value = prices[SOL_MINT] ?? null
  } catch {
    solPriceCache.value = null
  }
  solPriceCache.expiresAt = Date.now() + 30_000
  return solPriceCache.value
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST")
    return response.status(405).json({ error: "Method not allowed" })
  }
  if (!rateLimit(request, { limit: 10, windowMs: 10_000 })) {
    return response.status(429).json({ error: "Too many requests. Slow down." })
  }
  const assetId = String(request.body?.assetId ?? "").trim()
  const inputAmountUsdc = Number(request.body?.inputAmountUsdc)
  if (!assetId || !Number.isFinite(inputAmountUsdc) || inputAmountUsdc < 1 || inputAmountUsdc > 100_000) return response.status(400).json({ error: "Enter a USDC amount between 1 and 100,000" })
  const { stock, mode } = await findStock(assetId)
  if (!stock) return response.status(404).json({ error: "Stock not found" })
  try {
    const result = await quoteStock(stock, inputAmountUsdc, mode)
    if (!result.candidates.length) return response.status(503).json({ error: "No executable stock route is currently available", warnings: result.warnings })
    const expiresAt = result.candidates.reduce((earliest, candidate) => new Date(candidate.expiresAt).getTime() < new Date(earliest).getTime() ? candidate.expiresAt : earliest, result.candidates[0].expiresAt)
    const quote = { quoteId: randomUUID(), assetId, inputAmountUsdc: inputAmountUsdc.toFixed(2), winnerId: result.candidates[0].id, candidates: result.candidates, sourcesChecked: result.sourcesChecked, warnings: result.warnings, expiresAt, mode: result.mode, solUsd: await getSolUsd() }
    await storeQuoteSnapshot(quote, request.body?.walletAddress ?? null).catch((error) => console.error("quote snapshot error", error))
    return response.status(200).json(quote)
  } catch (error) {
    console.error("quote error", error)
    return response.status(503).json({ error: error instanceof Error ? error.message : "Quotes unavailable" })
  }
}
