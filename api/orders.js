import { PublicKey } from "@solana/web3.js"
import { requireWalletSession } from "./_auth.js"
import { findStock } from "./_trading/catalog.js"
import { buildJupiterOrder, buildOrcaOrder, buildRaydiumOrder } from "./_trading/providers.js"
import { exceedsOutputDeteriorationBps, scaleRawAmount } from "./_trading/normalize.js"
import { rateLimit } from "./_trading/rate-limit.js"
import { createStoredOrder, findIdempotencyOrderId, getQuoteSnapshot, getStoredOrder, listStoredOrders, recordIdempotency, storeEligibility, transactionMessageHash, updateStoredOrder } from "./_trading/store.js"

const hardRestricted = new Set(["US", "GB", "CA", "AU"])

function validAddress(value) {
  try { return new PublicKey(value).toBase58() === value } catch { return false }
}

function assertEligibility(countryCode, mode) {
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new Error("A valid two-letter country code is required")
  if (hardRestricted.has(countryCode)) throw new Error("Tokenized-stock trading is not available in this jurisdiction")
  if (mode === "fixture") return
  if (process.env.TRADING_ENABLED !== "true") throw new Error("Live trading is disabled")
  const allowed = new Set(String(process.env.ALLOWED_COUNTRY_CODES ?? "").split(",").map((code) => code.trim().toUpperCase()).filter(Boolean))
  if (!allowed.size || !allowed.has(countryCode)) throw new Error("This country is not enabled for the private beta")
}

async function createOrder(request, response) {
  const publicRelease = process.env.KOVE_PUBLIC_RELEASE === "true"
  const quoteId = String(request.body?.quoteId ?? "").trim()
  const candidateId = String(request.body?.candidateId ?? "").trim()
  let candidate = request.body?.candidate
  const walletAddress = String(request.body?.walletAddress ?? "")
  const countryCode = String(request.body?.countryCode ?? "").trim().toUpperCase()
  const idempotencyKey = String(request.body?.idempotencyKey ?? "").trim()
  if (publicRelease) {
    if (!validAddress(walletAddress)) return response.status(400).json({ error: "A valid Solana wallet is required" })
    if (!requireWalletSession(request, response, walletAddress)) return
  }
  if (quoteId || candidateId || publicRelease) {
    if (!quoteId || !candidateId) return response.status(400).json({ error: "A live quote snapshot is required" })
    const snapshot = await getQuoteSnapshot(quoteId, walletAddress || null)
    if (!snapshot) return response.status(409).json({ error: "Quote expired — request a fresh quote" })
    candidate = snapshot.candidates.find((item) => item.id === candidateId)
    if (!candidate || candidate.id !== snapshot.winnerId) return response.status(409).json({ error: "The selected route is no longer the best live route" })
    if (snapshot.assetId !== candidate.assetId) return response.status(400).json({ error: "Quote asset mismatch" })
  }
  if (!candidate?.assetId || !candidate?.variantId || !candidate?.venue) return response.status(400).json({ error: "A quote candidate is required" })
  if (!validAddress(walletAddress)) return response.status(400).json({ error: "A valid Solana wallet is required" })
  if (!requireWalletSession(request, response, walletAddress)) return
  const { stock, mode } = await findStock(candidate.assetId)
  if (mode === "unavailable") return response.status(503).json({ error: "Live stock data is temporarily unavailable" })
  if (!stock) return response.status(404).json({ error: "Stock not found" })
  const variant = stock.variants.find((item) => item.id === candidate.variantId && item.mint === candidate.outputMint)
  if (!variant) return response.status(400).json({ error: "Issuer variant no longer matches the catalog" })
  if (idempotencyKey) {
    const replayedId = findIdempotencyOrderId(idempotencyKey)
    if (replayedId) {
      const replayed = await getStoredOrder(replayedId)
      if (replayed) {
        return response.status(200).json({
          order: replayed,
          serializedTransactions: [],
          executionMode: replayed.buildContext?.executionMode ?? "fixture",
          replayed: true,
        })
      }
    }
  }
  try {
    assertEligibility(countryCode, mode) // fail-closed gate — specific, user-facing error
  } catch (error) {
    return response.status(400).json({ error: error instanceof Error ? error.message : "Trading is not available in this country" })
  }
  try {
    await storeEligibility(walletAddress, countryCode)
    const inputAmountRaw = String(candidate.inputAmountRaw)
    if (mode === "fixture" || candidate.adapterKind === "fixture" || variant.mint.startsWith("fixture-")) {
      if (request.headers?.["x-demo-allowed"] !== "1") return response.status(403).json({ error: "Demo mode — orders are not executed. Configure API keys to enable live trading." })
      const order = await createStoredOrder({ walletAddress, assetId: stock.assetId, ticker: stock.ticker, name: stock.name, variantId: variant.id, issuerLabel: variant.issuerLabel, symbol: variant.symbol, venue: candidate.venue, venueLabel: candidate.venueLabel, inputAmountUsdc: (Number(inputAmountRaw) / 1_000_000).toFixed(2), scaledOutput: candidate.scaledOutput, buildContext: { fixture: true, executionMode: "fixture" } })
      if (idempotencyKey) recordIdempotency(idempotencyKey, order.id)
      const confirmed = await updateStoredOrder(order.id, "confirmed", { signature: null })
      return response.status(200).json({ order: confirmed, serializedTransactions: [], executionMode: "fixture" })
    }
    const builders = { jupiter: buildJupiterOrder, raydium: buildRaydiumOrder, orca: buildOrcaOrder }
    const builder = builders[candidate.venue]
    if (!builder) return response.status(400).json({ error: "Selected venue cannot build transactions" })
    // Each provider builder now quotes exactly once and threads that same
    // provider response into the transaction it returns. Validate the output
    // attached to the actual signable transaction, not a throwaway preflight.
    const built = await builder(variant, inputAmountRaw, walletAddress)
    if (!/^\d+$/.test(String(built.outputAmountRaw ?? "")) || BigInt(built.outputAmountRaw) <= 0n) throw new Error("Provider build did not include a valid output amount")
    const builtScaledOutput = scaleRawAmount(built.outputAmountRaw, variant.decimals, variant.multiplier, 10)
    if (exceedsOutputDeteriorationBps(candidate.outputAmountRaw, built.outputAmountRaw, 25)) return response.status(409).json({ error: "Price moved by more than 0.25%. Review a fresh quote." })
    const messageHashes = built.serializedTransactions.map(transactionMessageHash)
    const order = await createStoredOrder({ walletAddress, assetId: stock.assetId, ticker: stock.ticker, name: stock.name, variantId: variant.id, issuerLabel: variant.issuerLabel, symbol: variant.symbol, venue: candidate.venue, venueLabel: candidate.venueLabel, inputAmountUsdc: (Number(inputAmountRaw) / 1_000_000).toFixed(2), scaledOutput: builtScaledOutput, buildContext: { ...built.providerContext, executionMode: built.executionMode, quotedOutputAmountRaw: String(built.outputAmountRaw), minimumOutputAmountRaw: String(built.minOutputRaw ?? built.outputAmountRaw), messageHashes } })
    if (idempotencyKey) recordIdempotency(idempotencyKey, order.id)
    return response.status(200).json({ order, serializedTransactions: built.serializedTransactions, executionMode: built.executionMode })
  } catch (error) {
    console.error("order create error", error)
    return response.status(400).json({ error: "Could not create the order — try again" })
  }
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store")
  if (request.method === "GET") {
    const walletAddress = String(request.query?.walletAddress ?? "")
    if (!validAddress(walletAddress)) return response.status(400).json({ error: "A valid Solana wallet is required" })
    if (!requireWalletSession(request, response, walletAddress)) return
    try {
      return response.status(200).json({ orders: await listStoredOrders(walletAddress) })
    } catch (error) {
      console.error("orders list error", error)
      return response.status(503).json({ error: "Orders are temporarily unavailable" })
    }
  }
  if (request.method === "POST") {
    if (!rateLimit(request, { limit: 5, windowMs: 60_000 })) {
      return response.status(429).json({ error: "Too many requests. Slow down." })
    }
    return createOrder(request, response)
  }
  response.setHeader("Allow", "GET, POST")
  return response.status(405).json({ error: "Method not allowed" })
}
