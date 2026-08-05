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

export const orcaVenue = {
  key: "orca",
  label: "Orca",
  adapterKind: "venue_isolated",
  fixtureFactor: 0.9971,

  async quote(stock, variant, inputAmountRaw) {
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, slippageBps: "50", dexes: "Whirlpool", ...feeParams() })
    const body = await fetchJson(`${JUPITER_BASE}/swap/v1/quote?${params}`, process.env.JUPITER_API_KEY ? { headers: { "x-api-key": process.env.JUPITER_API_KEY } } : {})
    return normalizeCandidate({
      stock, variant, venue: "orca", venueLabel: "Orca", routeLabel: "Orca venue-isolated route", adapterKind: "venue_isolated",
      inputAmountRaw, outputAmountRaw: body.outAmount, minOutputRaw: body.otherAmountThreshold,
      priceImpactBps: Number(body.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
    })
  },

  async buildOrder(variant, inputAmountRaw, walletAddress) {
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, slippageBps: "50", dexes: "Whirlpool", ...feeParams() })
    const quote = await fetchJson(`${JUPITER_BASE}/swap/v1/quote?${params}`, process.env.JUPITER_API_KEY ? { headers: { "x-api-key": process.env.JUPITER_API_KEY } } : {})
    const built = await fetchJson(`${JUPITER_BASE}/swap/v1/swap`, {
      method: "POST", headers: { "Content-Type": "application/json", ...(process.env.JUPITER_API_KEY ? { "x-api-key": process.env.JUPITER_API_KEY } : {}) },
      body: JSON.stringify({ quoteResponse: quote, userPublicKey: walletAddress, wrapAndUnwrapSol: false, dynamicComputeUnitLimit: true }),
    }, 7_000)
    if (!built.swapTransaction) throw new Error("Orca route did not return a signable transaction")
    return { serializedTransactions: [built.swapTransaction], executionMode: "rpc_send", providerContext: {} }
  },
}
