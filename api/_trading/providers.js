import { fixtureQuoteCandidates } from "./fixtures.js"
import { deriveMultiplier, normalizeCandidate, rankCandidates } from "./normalize.js"

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
const JUPITER_BASE = "https://api.jup.ag"
const RAYDIUM_BASE = "https://transaction-v1.raydium.io"
const multiplierCache = globalThis.__koveMultiplierCache ?? new Map()
globalThis.__koveMultiplierCache = multiplierCache

async function fetchJson(url, init = {}, timeoutMs = 4_000) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? body.message ?? `${new URL(url).hostname} returned ${response.status}`)
  return body
}

async function quoteJupiter(stock, variant, inputAmountRaw) {
  if (!process.env.JUPITER_API_KEY) throw new Error("JUPITER_API_KEY is not configured")
  const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw })
  const body = await fetchJson(`${JUPITER_BASE}/swap/v2/order?${params}`, { headers: { "x-api-key": process.env.JUPITER_API_KEY } })
  return normalizeCandidate({
    stock, variant, venue: "jupiter", venueLabel: "Jupiter", routeLabel: body.router ? `Jupiter ${body.router}` : "Jupiter best route", adapterKind: "meta",
    inputAmountRaw, outputAmountRaw: body.outAmount, minOutputRaw: body.otherAmountThreshold ?? body.outAmount,
    priceImpactBps: Number(body.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
  })
}

async function quoteRaydium(stock, variant, inputAmountRaw) {
  const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, slippageBps: "50", txVersion: "V0" })
  const body = await fetchJson(`${RAYDIUM_BASE}/compute/swap-base-in?${params}`)
  if (!body.success || !body.data) throw new Error(body.msg ?? "No Raydium route")
  return normalizeCandidate({
    stock, variant, venue: "raydium", venueLabel: "Raydium", routeLabel: "Raydium direct route", adapterKind: "direct",
    inputAmountRaw, outputAmountRaw: body.data.outputAmount, minOutputRaw: body.data.otherAmountThreshold ?? body.data.minOutputAmount,
    priceImpactBps: Number(body.data.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
  })
}

async function quoteOrca(stock, variant, inputAmountRaw) {
  if (!process.env.JUPITER_API_KEY) throw new Error("JUPITER_API_KEY is not configured")
  const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, slippageBps: "50", dexes: "Whirlpool" })
  const body = await fetchJson(`${JUPITER_BASE}/swap/v1/quote?${params}`, { headers: { "x-api-key": process.env.JUPITER_API_KEY } })
  return normalizeCandidate({
    stock, variant, venue: "orca", venueLabel: "Orca", routeLabel: "Orca venue-isolated route", adapterKind: "venue_isolated",
    inputAmountRaw, outputAmountRaw: body.outAmount, minOutputRaw: body.otherAmountThreshold,
    priceImpactBps: Number(body.priceImpactPct ?? 0) * 10_000, expiresAt: new Date(Date.now() + 10_000).toISOString(),
  })
}

const quoteFunctions = { jupiter: quoteJupiter, raydium: quoteRaydium, orca: quoteOrca }

async function resolveVariantMultiplier(variant) {
  if (variant.tokenProgram !== "token-2022") return variant
  const cached = multiplierCache.get(variant.mint)
  if (cached?.expiresAt > Date.now()) return { ...variant, ...cached.value }
  if (!process.env.SOLANA_RPC_URL) throw new Error(`SOLANA_RPC_URL is required to verify ${variant.symbol}'s scaled UI multiplier`)
  const body = await fetchJson(process.env.SOLANA_RPC_URL, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method: "getTokenSupply", params: [variant.mint, { commitment: "confirmed" }] }),
  })
  if (body.error || !body.result?.value) throw new Error(body.error?.message ?? `Could not read ${variant.symbol}'s token supply`)
  const value = body.result.value
  if (!value.uiAmountString) throw new Error(`${variant.symbol} did not return a scaled UI amount`)
  const resolved = { decimals: Number(value.decimals), multiplier: deriveMultiplier(value.amount, value.decimals, value.uiAmountString) }
  multiplierCache.set(variant.mint, { value: resolved, expiresAt: Date.now() + 30_000 })
  return { ...variant, ...resolved }
}

export async function quoteSingle(stock, variant, venue, inputAmountRaw) {
  const quote = quoteFunctions[venue]
  if (!quote) throw new Error(`Unsupported venue: ${venue}`)
  return quote(stock, await resolveVariantMultiplier(variant), inputAmountRaw)
}

export async function quoteStock(stock, inputAmountUsdc, mode) {
  const inputAmountRaw = String(Math.round(Number(inputAmountUsdc) * 1_000_000))
  if (mode === "fixture" || stock.variants.some((variant) => variant.mint.startsWith("fixture-"))) {
    const candidates = fixtureQuoteCandidates(stock, inputAmountUsdc)
    return { candidates, sourcesChecked: ["jupiter", "raydium", "orca"], warnings: ["Fixture quotes are active because live catalog/provider configuration is incomplete."], mode: "fixture" }
  }
  const attempts = stock.variants.flatMap((variant) => Object.keys(quoteFunctions).map(async (venue) => {
    try { return { candidate: await quoteSingle(stock, variant, venue, inputAmountRaw), error: null, source: venue } }
    catch (error) { return { candidate: null, error: `${variant.symbol} on ${venue}: ${error instanceof Error ? error.message : "unavailable"}`, source: venue } }
  }))
  const results = await Promise.all(attempts)
  const candidates = rankCandidates(results.flatMap((result) => result.candidate ? [result.candidate] : []))
  return { candidates, sourcesChecked: [...new Set(results.map((result) => result.source))], warnings: results.flatMap((result) => result.error ? [result.error] : []), mode: "live" }
}

export async function buildJupiterOrder(variant, inputAmountRaw, walletAddress) {
  const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, taker: walletAddress })
  const body = await fetchJson(`${JUPITER_BASE}/swap/v2/order?${params}`, { headers: { "x-api-key": process.env.JUPITER_API_KEY } }, 7_000)
  if (!body.transaction || !body.requestId) throw new Error("Jupiter did not return a signable order")
  return { serializedTransactions: [body.transaction], executionMode: "jupiter_execute", providerContext: { requestId: body.requestId, lastValidBlockHeight: body.lastValidBlockHeight } }
}

export async function buildRaydiumOrder(variant, inputAmountRaw, walletAddress) {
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
    body: JSON.stringify({ wallet: walletAddress, swapResponse: quote, txVersion: "V0", computeUnitPriceMicroLamports: "200000", wrapSol: false, unwrapSol: false, inputAccount, outputAccount }),
  }, 7_000)
  const transactions = built.data ?? built.transactions ?? []
  const serializedTransactions = transactions.map((item) => item.transaction ?? item).filter((item) => typeof item === "string")
  if (!serializedTransactions.length) throw new Error("Raydium did not return a signable transaction")
  return { serializedTransactions, executionMode: "rpc_send", providerContext: {} }
}

export async function buildOrcaOrder(variant, inputAmountRaw, walletAddress) {
  const params = new URLSearchParams({ inputMint: USDC_MINT, outputMint: variant.mint, amount: inputAmountRaw, slippageBps: "50", dexes: "Whirlpool" })
  const quote = await fetchJson(`${JUPITER_BASE}/swap/v1/quote?${params}`, { headers: { "x-api-key": process.env.JUPITER_API_KEY } })
  const built = await fetchJson(`${JUPITER_BASE}/swap/v1/swap`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-api-key": process.env.JUPITER_API_KEY },
    body: JSON.stringify({ quoteResponse: quote, userPublicKey: walletAddress, wrapAndUnwrapSol: false, dynamicComputeUnitLimit: true }),
  }, 7_000)
  if (!built.swapTransaction) throw new Error("Orca route did not return a signable transaction")
  return { serializedTransactions: [built.swapTransaction], executionMode: "rpc_send", providerContext: {} }
}

export async function executeJupiter(signedTransaction, providerContext) {
  return fetchJson(`${JUPITER_BASE}/swap/v2/execute`, {
    method: "POST", headers: { "Content-Type": "application/json", "x-api-key": process.env.JUPITER_API_KEY },
    body: JSON.stringify({ signedTransaction, requestId: providerContext.requestId, lastValidBlockHeight: providerContext.lastValidBlockHeight }),
  }, 20_000)
}
