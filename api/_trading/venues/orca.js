import { normalizeCandidate } from "../normalize.js"
import { getFeeBps, getFeeReceiver } from "../fees.js"
import { USDC_MINT } from "./tokens.js"
import { fractionalImpactToBps, validateExactInQuote } from "./contracts.js"
import { fetchProviderJson, ProviderHttpError, providerResponseTime } from "./http.js"
import { associatedTokenAddress, TOKEN_PROGRAM_ID } from "./token-accounts.js"

const JUPITER_BASE = "https://api.jup.ag"

function apiKey() {
  const value = process.env.JUPITER_API_KEY?.trim()
  if (!value) throw new Error("JUPITER_API_KEY is required for Whirlpool via Jupiter")
  return value
}

function appliedFee() {
  const receiver = getFeeReceiver()
  const feeBps = receiver ? getFeeBps() : 0
  return {
    feeBps,
    feeAccount: feeBps > 0 ? associatedTokenAddress(USDC_MINT, receiver, TOKEN_PROGRAM_ID) : null,
  }
}

function quoteParams(variant, inputAmountRaw, feeBps) {
  return new URLSearchParams({
    inputMint: USDC_MINT,
    outputMint: variant.mint,
    amount: String(inputAmountRaw),
    slippageBps: "50",
    dexes: "Whirlpool",
    restrictIntermediateTokens: "true",
    instructionVersion: "V2",
    ...(feeBps > 0 ? { platformFeeBps: String(feeBps) } : {}),
  })
}

function validateWhirlpoolQuote(body, variant, inputAmountRaw) {
  if (body?.error || body?.errorCode != null) throw new Error(body.errorMessage ?? body.error ?? `Jupiter Metis error ${body.errorCode}`)
  const amounts = validateExactInQuote(body, { inputMint: USDC_MINT, outputMint: variant.mint, inputAmount: inputAmountRaw })
  if (!Array.isArray(body.routePlan) || !body.routePlan.length) throw new Error("No Whirlpool route")
  const labels = body.routePlan.map((hop) => String(hop?.swapInfo?.label ?? ""))
  if (labels.some((label) => !/whirlpool|orca/i.test(label))) throw new Error("Jupiter returned a non-Orca route for the Whirlpool adapter")
  return { ...amounts, labels: [...new Set(labels)] }
}

function deterministicNoRoute(error) {
  if (!(error instanceof ProviderHttpError) || error.status !== 400) return false
  return /no.routes.found|could.not.find.any.route|token.not.tradable|route.plan.does.not.consume|no route/i.test(`${error.code ?? ""} ${error.message}`)
}

async function getQuote(variant, inputAmountRaw, feeBps, { cacheTtlMs = 0, timeoutMs = 4_000 } = {}) {
  return fetchProviderJson(`${JUPITER_BASE}/swap/v1/quote?${quoteParams(variant, inputAmountRaw, feeBps)}`, { headers: { "x-api-key": apiKey() } }, {
    provider: "jupiter", schedule: "jupiter", cacheTtlMs, cacheErrorTtlMs: 15_000, cacheError: deterministicNoRoute,
    timeoutMs, totalTimeoutMs: Math.max(7_000, timeoutMs),
  })
}

export const orcaVenue = {
  key: "orca",
  label: "Orca",
  adapterKind: "venue_isolated",
  upstream: "jupiter",
  quotaGroup: "jupiter",
  fixtureFactor: 0.9971,

  async quote(stock, variant, inputAmountRaw) {
    const fee = appliedFee()
    const body = await getQuote(variant, inputAmountRaw, fee.feeBps, { cacheTtlMs: 5_000 })
    const amounts = validateWhirlpoolQuote(body, variant, inputAmountRaw)
    return normalizeCandidate({
      stock, variant, venue: "orca", venueLabel: "Orca", routeLabel: "Orca Whirlpool via Jupiter Metis", adapterKind: "venue_isolated",
      inputAmountRaw, outputAmountRaw: amounts.outputAmount, minOutputRaw: amounts.minimumOutput,
      priceImpactBps: fractionalImpactToBps(body.priceImpactPct), expiresAt: new Date(providerResponseTime(body) + 10_000).toISOString(), feeBps: fee.feeBps,
      providerContext: { upstream: "jupiter", router: "metis-v1", routeLabels: amounts.labels, contextSlot: body.contextSlot ?? null },
    })
  },

  async buildOrder(variant, inputAmountRaw, walletAddress) {
    const fee = appliedFee()
    const quote = await getQuote(variant, inputAmountRaw, fee.feeBps, { timeoutMs: 7_000 })
    const amounts = validateWhirlpoolQuote(quote, variant, inputAmountRaw)
    const built = await fetchProviderJson(`${JUPITER_BASE}/swap/v1/swap`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-api-key": apiKey() },
      body: JSON.stringify({
        quoteResponse: quote, userPublicKey: walletAddress, wrapAndUnwrapSol: false, dynamicComputeUnitLimit: true,
        ...(fee.feeAccount ? { feeAccount: fee.feeAccount } : {}),
      }),
    }, { provider: "jupiter", schedule: "jupiter", timeoutMs: 7_000, totalTimeoutMs: 9_000 })
    if (!built.swapTransaction) throw new Error("Orca route did not return a signable transaction")
    return { serializedTransactions: [built.swapTransaction], executionMode: "rpc_send", outputAmountRaw: amounts.outputAmount, minOutputRaw: amounts.minimumOutput, providerContext: { upstream: "jupiter", router: "metis-v1" } }
  },
}
