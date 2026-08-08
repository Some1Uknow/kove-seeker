import { PublicKey } from "@solana/web3.js"
import { normalizeCandidate } from "../normalize.js"
import { getFeeBps, getFeeReceiver } from "../fees.js"
import { USDC_MINT } from "./tokens.js"
import { raydiumImpactToBps, validateExactInQuote } from "./contracts.js"
import { fetchProviderJson, providerResponseTime } from "./http.js"
import { associatedTokenAddress, tokenProgramId, TOKEN_PROGRAM_ID } from "./token-accounts.js"

const RAYDIUM_BASE = "https://transaction-v1.raydium.io"

function referral() {
  const receiver = getFeeReceiver()
  // Raydium's documented Trade API referral is fixed at 1%. Never claim the
  // app's usual 15 bps was collected by silently sending an unrelated field.
  return receiver && getFeeBps() === 100 ? { wallet: receiver, feeBps: 100 } : { wallet: null, feeBps: 0 }
}

function quoteParams(variant, inputAmountRaw, referralWallet) {
  return new URLSearchParams({
    inputMint: USDC_MINT,
    outputMint: variant.mint,
    amount: String(inputAmountRaw),
    slippageBps: "50",
    txVersion: "V0",
    ...(referralWallet ? { referrer: referralWallet } : {}),
  })
}

function validateRaydiumQuote(body, variant, inputAmountRaw) {
  if (!body.success || !body.data) throw new Error(body.msg ?? "No Raydium route")
  const amounts = validateExactInQuote(body.data, { inputMint: USDC_MINT, outputMint: variant.mint, inputAmount: inputAmountRaw }, { inputAmount: "inputAmount", outputAmount: "outputAmount" })
  return { ...amounts, data: body.data }
}

function priorityFee() {
  const value = Number(process.env.RAYDIUM_COMPUTE_UNIT_PRICE_MICRO_LAMPORTS ?? 200_000)
  if (!Number.isInteger(value) || value < 0 || value > 10_000_000) throw new Error("RAYDIUM_COMPUTE_UNIT_PRICE_MICRO_LAMPORTS is invalid")
  return String(value)
}

async function getQuote(variant, inputAmountRaw, referralWallet, { cacheTtlMs = 0, timeoutMs = 4_000 } = {}) {
  return fetchProviderJson(`${RAYDIUM_BASE}/compute/swap-base-in?${quoteParams(variant, inputAmountRaw, referralWallet)}`, {}, {
    provider: "raydium", cacheTtlMs, timeoutMs, totalTimeoutMs: Math.max(timeoutMs, 7_000),
  })
}

export const raydiumVenue = {
  key: "raydium",
  label: "Raydium",
  adapterKind: "direct",
  upstream: "raydium",
  fixtureFactor: 1,

  async quote(stock, variant, inputAmountRaw) {
    const fee = referral()
    const body = await getQuote(variant, inputAmountRaw, fee.wallet, { cacheTtlMs: 5_000 })
    const quote = validateRaydiumQuote(body, variant, inputAmountRaw)
    return normalizeCandidate({
      stock, variant, venue: "raydium", venueLabel: "Raydium", routeLabel: "Raydium direct route", adapterKind: "direct",
      inputAmountRaw, outputAmountRaw: quote.outputAmount, minOutputRaw: quote.minimumOutput,
      priceImpactBps: raydiumImpactToBps(quote.data.priceImpactPct), expiresAt: new Date(providerResponseTime(body) + 10_000).toISOString(), feeBps: fee.feeBps,
      providerContext: { upstream: "raydium", quoteId: body.id ?? null, routePools: Array.isArray(quote.data.routePlan) ? quote.data.routePlan.map((hop) => hop.poolId).filter(Boolean) : [] },
    })
  },

  async buildOrder(variant, inputAmountRaw, walletAddress) {
    const fee = referral()
    const tokenProgram = tokenProgramId(variant.tokenProgram)
    const owner = new PublicKey(walletAddress)
    const inputAccount = associatedTokenAddress(USDC_MINT, owner, TOKEN_PROGRAM_ID)
    const outputAccount = associatedTokenAddress(variant.mint, owner, tokenProgram)
    const rawQuote = await getQuote(variant, inputAmountRaw, fee.wallet, { timeoutMs: 7_000 })
    const quote = validateRaydiumQuote(rawQuote, variant, inputAmountRaw)
    const built = await fetchProviderJson(`${RAYDIUM_BASE}/transaction/swap-base-in`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        wallet: walletAddress, swapResponse: rawQuote, txVersion: "V0", computeUnitPriceMicroLamports: priorityFee(),
        wrapSol: false, unwrapSol: false, inputAccount, outputAccount,
      }),
    }, { provider: "raydium", timeoutMs: 7_000, totalTimeoutMs: 9_000 })
    if (built.success === false) throw new Error(built.msg ?? "Raydium could not build the transaction")
    const transactions = Array.isArray(built.data) ? built.data : built.data ? [built.data] : Array.isArray(built.transactions) ? built.transactions : []
    const serializedTransactions = transactions.map((item) => item?.transaction ?? item).filter((item) => typeof item === "string" && item)
    if (!serializedTransactions.length) throw new Error("Raydium did not return a signable transaction")
    return { serializedTransactions, executionMode: "rpc_send", outputAmountRaw: quote.outputAmount, minOutputRaw: quote.minimumOutput, providerContext: { upstream: "raydium", quoteId: rawQuote.id ?? null } }
  },
}
