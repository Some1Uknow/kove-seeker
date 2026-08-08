import { normalizeCandidate } from "../normalize.js"
import { USDC_MINT } from "./tokens.js"
import { fractionalImpactToBps, percentImpactToBps, validateExactInQuote } from "./contracts.js"
import { fetchProviderJson, providerResponseTime } from "./http.js"

const JUPITER_BASE = "https://api.jup.ag"
const QUOTE_TTL_MS = 10_000

function apiKey() {
  const value = process.env.JUPITER_API_KEY?.trim()
  if (!value) throw new Error("JUPITER_API_KEY is required for Jupiter Swap V2")
  return value
}

function headers() {
  return { "x-api-key": apiKey() }
}

function paramsFor(variant, inputAmountRaw, walletAddress = null) {
  return new URLSearchParams({
    inputMint: USDC_MINT,
    outputMint: variant.mint,
    amount: String(inputAmountRaw),
    ...(walletAddress ? { taker: walletAddress } : {}),
  })
}

function validateOrder(body, variant, inputAmountRaw, { requireTransaction = false } = {}) {
  if (body.error || body.errorCode != null) throw new Error(body.errorMessage ?? body.error ?? `Jupiter order error ${body.errorCode}`)
  const amounts = validateExactInQuote(body, { inputMint: USDC_MINT, outputMint: variant.mint, inputAmount: inputAmountRaw })
  if (!body.router || !body.requestId) throw new Error("Jupiter returned incomplete order provenance")
  if (requireTransaction && typeof body.transaction !== "string") throw new Error("Jupiter did not return a signable order")
  if (requireTransaction && !body.transaction) throw new Error(body.errorMessage ?? "Jupiter could quote but could not build the transaction")
  return amounts
}

function priceImpactBps(body) {
  if (body.priceImpact != null) return percentImpactToBps(body.priceImpact, "priceImpact")
  // Temporary compatibility fallback while V2 still emits its deprecated
  // fractional field. Missing both fields is a contract failure, never zero.
  return fractionalImpactToBps(body.priceImpactPct, "priceImpactPct")
}

function quoteExpiry(body) {
  const providerExpiry = Date.parse(body.expireAt ?? "")
  const localExpiry = providerResponseTime(body) + QUOTE_TTL_MS
  if (Number.isFinite(providerExpiry) && providerExpiry > Date.now()) return new Date(Math.min(providerExpiry, localExpiry)).toISOString()
  return new Date(localExpiry).toISOString()
}

export const jupiterVenue = {
  key: "jupiter",
  label: "Jupiter",
  adapterKind: "meta",
  upstream: "jupiter",
  quotaGroup: "jupiter",
  fixtureFactor: 0.9988,

  async quote(stock, variant, inputAmountRaw) {
    const body = await fetchProviderJson(`${JUPITER_BASE}/swap/v2/order?${paramsFor(variant, inputAmountRaw)}`, { headers: headers() }, {
      provider: "jupiter", schedule: "jupiter", cacheTtlMs: 5_000, timeoutMs: 4_000, totalTimeoutMs: 7_000,
    })
    const amounts = validateOrder(body, variant, inputAmountRaw)
    return normalizeCandidate({
      stock, variant, venue: "jupiter", venueLabel: "Jupiter", routeLabel: body.router ? `Jupiter ${body.router}` : "Jupiter best route", adapterKind: "meta",
      inputAmountRaw, outputAmountRaw: amounts.outputAmount, minOutputRaw: amounts.minimumOutput,
      priceImpactBps: priceImpactBps(body), expiresAt: quoteExpiry(body),
      // A wallet-less /order response is price-only. The adapter can build it
      // atomically at approval time, but this response is not itself a tx.
      executionState: "price_available", feeBps: 0,
      providerContext: {
        upstream: "jupiter", router: body.router, requestId: body.requestId, quoteId: body.quoteId ?? null,
        providerFeeBps: Number.isFinite(Number(body.feeBps)) ? Number(body.feeBps) : null,
        providerFeeMint: body.feeMint ?? null,
        routeLabels: Array.isArray(body.routePlan) ? [...new Set(body.routePlan.map((hop) => hop?.swapInfo?.label).filter(Boolean))] : [],
      },
    })
  },

  async buildOrder(variant, inputAmountRaw, walletAddress) {
    const body = await fetchProviderJson(`${JUPITER_BASE}/swap/v2/order?${paramsFor(variant, inputAmountRaw, walletAddress)}`, { headers: headers() }, {
      provider: "jupiter", schedule: "jupiter", timeoutMs: 7_000, totalTimeoutMs: 9_000,
    })
    const amounts = validateOrder(body, variant, inputAmountRaw, { requireTransaction: true })
    return {
      serializedTransactions: [body.transaction], executionMode: "jupiter_execute",
      outputAmountRaw: amounts.outputAmount, minOutputRaw: amounts.minimumOutput,
      providerContext: { requestId: body.requestId, lastValidBlockHeight: body.lastValidBlockHeight, expireAt: body.expireAt ?? null, router: body.router, quoteId: body.quoteId ?? null },
    }
  },

  async execute(signedTransaction, providerContext) {
    const body = await fetchProviderJson(`${JUPITER_BASE}/swap/v2/execute`, {
      method: "POST", headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify({ signedTransaction, requestId: providerContext.requestId, ...(providerContext.lastValidBlockHeight ? { lastValidBlockHeight: providerContext.lastValidBlockHeight } : {}) }),
    }, { provider: "jupiter", schedule: "jupiter", timeoutMs: 20_000, totalTimeoutMs: 22_000 })
    if (body.status !== "Success" || Number(body.code) !== 0 || typeof body.signature !== "string" || !body.signature) {
      throw new Error(body.error ?? `Jupiter execution failed with code ${body.code ?? "unknown"}`)
    }
    return body
  },
}
