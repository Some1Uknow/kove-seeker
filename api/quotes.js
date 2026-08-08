import { randomUUID } from "node:crypto"
import { waitUntil } from "@vercel/functions"
import { findStock } from "./_trading/catalog.js"
import { quoteStock } from "./_trading/providers.js"
import { rateLimit } from "./_trading/rate-limit.js"
import { storeQuoteSnapshot } from "./_trading/store.js"
import { isPublicRelease, requireWalletSession, sessionWallet } from "./_auth.js"

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store")
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST")
    return response.status(405).json({ error: "Method not allowed" })
  }
  if (!rateLimit(request, { limit: 10, windowMs: 10_000 })) {
    return response.status(429).json({ error: "Too many requests. Slow down." })
  }
  const assetId = String(request.body?.assetId ?? "").trim()
  const inputAmountUsdc = Number(request.body?.inputAmountUsdc)
  const incumbentCandidateId = String(request.body?.incumbentCandidateId ?? "").trim() || null
  const requestedWallet = String(request.body?.walletAddress ?? "")
  if (!assetId || !Number.isFinite(inputAmountUsdc) || inputAmountUsdc < 1 || inputAmountUsdc > 100_000) return response.status(400).json({ error: "Enter a USDC amount between 1 and 100,000" })
  if (isPublicRelease() && requestedWallet && !requireWalletSession(request, response, requestedWallet)) return
  const { stock, mode } = await findStock(assetId)
  if (mode === "unavailable") return response.status(503).json({ error: "Live stock data is temporarily unavailable" })
  if (!stock) return response.status(404).json({ error: "Stock not found" })
  try {
    const result = await quoteStock(stock, inputAmountUsdc, mode, { incumbentId: incumbentCandidateId })
    if (!result.complete) {
      return response.status(503).json({
        error: "Live route comparison is incomplete — keeping the previous complete quote",
        sourcesChecked: result.sourcesChecked,
        upstreamsChecked: result.upstreamsChecked,
        routeStatuses: result.routeStatuses,
        warnings: result.warnings,
        refreshAfterMs: result.refreshAfterMs,
        retryable: true,
      })
    }
    if (!result.candidates.length) return response.status(503).json({ error: "No executable stock route is currently available", sourcesChecked: result.sourcesChecked, routeStatuses: result.routeStatuses, warnings: result.warnings })
    const expiresAt = result.candidates.reduce((earliest, candidate) => new Date(candidate.expiresAt).getTime() < new Date(earliest).getTime() ? candidate.expiresAt : earliest, result.candidates[0].expiresAt)
    const quoteWallet = isPublicRelease() && requestedWallet ? sessionWallet(request) : requestedWallet || null
    const quote = { quoteId: randomUUID(), assetId, inputAmountUsdc: inputAmountUsdc.toFixed(2), winnerId: result.candidates[0].id, candidates: result.candidates, sourcesChecked: result.sourcesChecked, upstreamsChecked: result.upstreamsChecked, routeStatuses: result.routeStatuses, warnings: result.warnings, refreshAfterMs: result.refreshAfterMs, expiresAt, mode: result.mode }
    waitUntil(storeQuoteSnapshot(quote, quoteWallet).catch((error) => console.error("quote snapshot error", error)))
    return response.status(200).json(quote)
  } catch (error) {
    console.error("quote error", error)
    return response.status(503).json({ error: "Quotes unavailable — try again in a moment" })
  }
}
