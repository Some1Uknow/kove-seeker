import { fixtureQuoteCandidates } from "./fixtures.js"
import { deriveMultiplier, rankCandidates } from "./normalize.js"
import { venueRegistry } from "./venues.js"

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"

const multiplierCache = globalThis.__koveMultiplierCache ?? new Map()
globalThis.__koveMultiplierCache = multiplierCache
const pendingMultipliers = globalThis.__kovePendingMultipliers ?? new Map()
globalThis.__kovePendingMultipliers = pendingMultipliers

async function fetchJson(url, init = {}, timeoutMs = 4_000) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? body.message ?? `${new URL(url).hostname} returned ${response.status}`)
  return body
}

async function resolveVariantMultiplier(variant) {
  if (variant.tokenProgram !== "token-2022") return variant
  const cached = multiplierCache.get(variant.mint)
  if (cached?.expiresAt > Date.now()) return { ...variant, ...cached.value }
  let pending = pendingMultipliers.get(variant.mint)
  if (!pending) {
    pending = (async () => {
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
      return resolved
    })()
    pendingMultipliers.set(variant.mint, pending)
  }
  try {
    return { ...variant, ...await pending }
  } finally {
    if (pendingMultipliers.get(variant.mint) === pending) pendingMultipliers.delete(variant.mint)
  }
}

export async function quoteSingle(stock, variant, venue, inputAmountRaw) {
  const adapter = venueRegistry.get(venue)
  if (!adapter) throw new Error(`Unsupported venue: ${venue}`)
  return adapter.quote(stock, await resolveVariantMultiplier(variant), inputAmountRaw)
}

export async function quoteStock(stock, inputAmountUsdc, mode) {
  const inputAmountRaw = String(Math.round(Number(inputAmountUsdc) * 1_000_000))
  if (mode === "fixture" || stock.variants.some((variant) => variant.mint.startsWith("fixture-"))) {
    const candidates = fixtureQuoteCandidates(stock, inputAmountUsdc)
    return { candidates, sourcesChecked: venueRegistry.list().map((venue) => venue.key), warnings: ["Fixture quotes are active because live catalog/provider configuration is incomplete."], mode: "fixture" }
  }
  // Only venues that can build a signable order belong in a live buy quote.
  // Titan remains available for isolated price/fixture tests until its swap
  // credentials and order builder are production-ready.
  const liveVenues = venueRegistry.list().filter((adapter) => adapter.orderCapable !== false)
  const attempts = stock.variants.flatMap((variant) => liveVenues.map(async (adapter) => {
    try { return { candidate: await adapter.quote(stock, await resolveVariantMultiplier(variant), inputAmountRaw), error: null, source: adapter.key } }
    catch (error) { return { candidate: null, error: `${variant.symbol} on ${adapter.key}: ${error instanceof Error ? error.message : "unavailable"}`, source: adapter.key } }
  }))
  const results = await Promise.all(attempts)
  const candidates = rankCandidates(results.flatMap((result) => result.candidate ? [result.candidate] : []))
  return { candidates, sourcesChecked: [...new Set(results.map((result) => result.source))], warnings: results.flatMap((result) => result.error ? [result.error] : []), mode: "live" }
}

export async function buildJupiterOrder(variant, inputAmountRaw, walletAddress) {
  return venueRegistry.get("jupiter").buildOrder(variant, inputAmountRaw, walletAddress)
}

export async function buildRaydiumOrder(variant, inputAmountRaw, walletAddress) {
  return venueRegistry.get("raydium").buildOrder(variant, inputAmountRaw, walletAddress)
}

export async function buildOrcaOrder(variant, inputAmountRaw, walletAddress) {
  return venueRegistry.get("orca").buildOrder(variant, inputAmountRaw, walletAddress)
}

export async function executeJupiter(signedTransaction, providerContext) {
  return venueRegistry.get("jupiter").execute(signedTransaction, providerContext)
}
