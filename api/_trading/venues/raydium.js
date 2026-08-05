import { normalizeCandidate } from "../normalize.js"
import { getFeeReceiver } from "../fees.js"
import { USDC_MINT } from "./tokens.js"

const RAYDIUM_BASE = "https://transaction-v1.raydium.io"

async function fetchJson(url, init = {}, timeoutMs = 4_000) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? body.message ?? `${new URL(url).hostname} returned ${response.status}`)
  return body
}

export const raydiumVenue = {
  key: "raydium",
  label: "Raydium",
  adapterKind: "direct",
  fixtureFactor: 1,

  async quote(stock, variant, inputAmountRaw) {
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, slippageBps: "50", txVersion: "V0" })
    const body = await fetchJson(`${RAYDIUM_BASE}/compute/swap-base-in?${params}`)
    if (!body.success || !body.data) throw new Error(body.msg ?? "No Raydium route")
    return normalizeCandidate({
      stock, variant, venue: "raydium", venueLabel: "Raydium", routeLabel: "Raydium direct route", adapterKind: "direct",
      inputAmountRaw, outputAmountRaw: body.data.outputAmount, minOutputRaw: body.data.otherAmountThreshold ?? body.data.minOutputAmount,
      priceImpactBps: Number(body.data.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
    })
  },

  async buildOrder(variant, inputAmountRaw, walletAddress) {
    const { PublicKey } = await import("@solana/web3.js")
    const { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID } = await import("@solana/spl-token")
    const tokenProgram = variant.tokenProgram === "token-2022" ? TOKEN_2022_PROGRAM_ID : TOKEN_PROGRAM_ID
    const owner = new PublicKey(walletAddress)
    const inputAccount = getAssociatedTokenAddressSync(new PublicKey(USDC_MINT), owner, false, TOKEN_PROGRAM_ID).toBase58()
    const outputAccount = getAssociatedTokenAddressSync(new PublicKey(variant.mint), owner, false, tokenProgram).toBase58()
    const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, slippageBps: "50", txVersion: "V0" })
    const quote = await fetchJson(`${RAYDIUM_BASE}/compute/swap-base-in?${params}`)
    if (!quote.success || !quote.data) throw new Error("Raydium quote expired")
    const built = await fetchJson(`${RAYDIUM_BASE}/transaction/swap-base-in`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet: walletAddress, swapResponse: quote, txVersion: "V0", computeUnitPriceMicroLamports: "200000", wrapSol: false, unwrapSol: false, inputAccount, outputAccount, ...(getFeeReceiver() ? { referrerWallet: getFeeReceiver() } : {}) }),
    }, 7_000)
    const transactions = built.data ?? built.transactions ?? []
    const serializedTransactions = transactions.map((item) => item.transaction ?? item).filter((item) => typeof item === "string")
    if (!serializedTransactions.length) throw new Error("Raydium did not return a signable transaction")
    return { serializedTransactions, executionMode: "rpc_send", providerContext: {} }
  },
}
