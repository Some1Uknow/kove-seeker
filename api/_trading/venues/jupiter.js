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
  return { feeBps: String(getFeeBps()), feeReceiver: receiver }
}

export const jupiterVenue = {
  key: "jupiter",
  label: "Jupiter",
  adapterKind: "meta",
  fixtureFactor: 0.9988,

  async quote(stock, variant, inputAmountRaw) {
    if (!process.env.JUPITER_API_KEY) throw new Error("JUPITER_API_KEY is not configured")
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, ...feeParams() })
    const body = await fetchJson(`${JUPITER_BASE}/swap/v2/order?${params}`, { headers: { "x-api-key": process.env.JUPITER_API_KEY } })
    return normalizeCandidate({
      stock, variant, venue: "jupiter", venueLabel: "Jupiter", routeLabel: body.router ? `Jupiter ${body.router}` : "Jupiter best route", adapterKind: "meta",
      inputAmountRaw, outputAmountRaw: body.outAmount, minOutputRaw: body.otherAmountThreshold ?? body.outAmount,
      priceImpactBps: Number(body.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
    })
  },

  async buildOrder(variant, inputAmountRaw, walletAddress) {
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, taker: walletAddress, ...feeParams() })
    const body = await fetchJson(`${JUPITER_BASE}/swap/v2/order?${params}`, { headers: { "x-api-key": process.env.JUPITER_API_KEY } }, 7_000)
    if (!body.transaction || !body.requestId) throw new Error("Jupiter did not return a signable order")
    return { serializedTransactions: [body.transaction], executionMode: "jupiter_execute", providerContext: { requestId: body.requestId, lastValidBlockHeight: body.lastValidBlockHeight } }
  },

  async execute(signedTransaction, providerContext) {
    return fetchJson(`${JUPITER_BASE}/swap/v2/execute`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-api-key": process.env.JUPITER_API_KEY },
      body: JSON.stringify({ signedTransaction, requestId: providerContext.requestId, lastValidBlockHeight: providerContext.lastValidBlockHeight }),
    }, 20_000)
  },
}
