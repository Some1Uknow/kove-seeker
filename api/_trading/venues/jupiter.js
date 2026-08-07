import { normalizeCandidate } from "../normalize.js"
import { getFeeBps, getFeeReceiver } from "../fees.js"
import { USDC_MINT } from "./tokens.js"

const JUPITER_BASE = "https://api.jup.ag"

async function fetchJson(url, init = {}, timeoutMs = 4_000) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? body.message ?? `${new URL(url).hostname} returned ${response.status}`)
  return body
}

function feeParams() {
  const receiver = getFeeReceiver()
  if (!receiver) return {}
  return { feeBps: String(getFeeBps()), feeReceiver: receiver, feeMint: USDC_MINT }
}

export const jupiterVenue = {
  key: "jupiter",
  label: "Jupiter",
  adapterKind: "meta",
  fixtureFactor: 0.9988,

  async quote(stock, variant, inputAmountRaw) {
    const apiKey = process.env.JUPITER_API_KEY
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, ...feeParams() })
    if (apiKey) {
      // Keyed tier: order-shape quote via the swap v2 endpoint.
      const body = await fetchJson(`${JUPITER_BASE}/swap/v2/order?${params}`, { headers: { "x-api-key": apiKey } })
      return normalizeCandidate({
        stock, variant, venue: "jupiter", venueLabel: "Jupiter", routeLabel: body.router ? `Jupiter ${body.router}` : "Jupiter best route", adapterKind: "meta",
        inputAmountRaw, outputAmountRaw: body.outAmount, minOutputRaw: body.otherAmountThreshold ?? body.outAmount,
        priceImpactBps: Number(body.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
      })
    }
    // Public tier: keyless quote.
    const body = await fetchJson(`${JUPITER_BASE}/swap/v1/quote?${params}`, {})
    return normalizeCandidate({
      stock, variant, venue: "jupiter", venueLabel: "Jupiter", routeLabel: "Jupiter best route", adapterKind: "meta",
      inputAmountRaw, outputAmountRaw: body.outAmount, minOutputRaw: body.otherAmountThreshold ?? body.outAmount,
      priceImpactBps: Number(body.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
    })
  },

  async buildOrder(variant, inputAmountRaw, walletAddress) {
    const apiKey = process.env.JUPITER_API_KEY
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, taker: walletAddress, ...feeParams() })
    if (apiKey) {
      const body = await fetchJson(`${JUPITER_BASE}/swap/v2/order?${params}`, { headers: { "x-api-key": apiKey } }, 7_000)
      if (!body.transaction || !body.requestId) throw new Error("Jupiter did not return a signable order")
      return { serializedTransactions: [body.transaction], executionMode: "jupiter_execute", providerContext: { requestId: body.requestId, lastValidBlockHeight: body.lastValidBlockHeight } }
    }
    // Public tier: build a plain swap transaction, broadcast via RPC.
    const quote = await fetchJson(`${JUPITER_BASE}/swap/v1/quote?${params}`, {}, 7_000)
    const built = await fetchJson(`${JUPITER_BASE}/swap/v1/swap`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quoteResponse: quote, userPublicKey: walletAddress, wrapAndUnwrapSol: false, dynamicComputeUnitLimit: true }),
    }, 7_000)
    if (!built.swapTransaction) throw new Error("Jupiter did not return a signable transaction")
    return { serializedTransactions: [built.swapTransaction], executionMode: "rpc_send", providerContext: {} }
  },

  async execute(signedTransaction, providerContext) {
    return fetchJson(`${JUPITER_BASE}/swap/v2/execute`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(process.env.JUPITER_API_KEY ? { "x-api-key": process.env.JUPITER_API_KEY } : {}) },
      body: JSON.stringify({ signedTransaction, requestId: providerContext.requestId, lastValidBlockHeight: providerContext.lastValidBlockHeight }),
    }, 20_000)
  },
}
