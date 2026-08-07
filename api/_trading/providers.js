import { fixtureQuoteCandidates } from "./fixtures.js"
import { deriveMultiplier, rankCandidates } from "./normalize.js"
import { venueRegistry } from "./venues.js"

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"

const multiplierCache = globalThis.__koveMultiplierCache ?? new Map()
globalThis.__koveMultiplierCache = multiplierCache
const pendingMultipliers = globalThis.__kovePendingMultipliers ?? new Map()
globalThis.__kovePendingMultipliers = pendingMultipliers
const MAX_PRICE_IMPACT_BPS = 200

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

function providerFailure(error) {
  const message = error instanceof Error ? error.message : "Provider unavailable"
  const normalized = message.toLowerCase()
  if (normalized.includes("abort") || normalized.includes("timed out") || normalized.includes("timeout")) return { reasonCode: "timeout", reason: "Venue timed out" }
  if (normalized.includes("too many requests") || normalized.includes("rate limit") || normalized.includes("429")) return { reasonCode: "rate_limited", reason: "Venue rate-limited this refresh" }
  if (normalized.includes("jupiterz") || normalized.includes("market hours") || normalized.includes("market closed")) return { reasonCode: "market_closed", reason: "Available through Jupiter during market hours" }
  if (normalized.includes("not tradable") || normalized.includes("does not support")) return { reasonCode: "unsupported_token", reason: "This venue does not support this token" }
  if (normalized.includes("no route") || normalized.includes("route_not_found")) return { reasonCode: "no_route", reason: "No executable pool" }
  return { reasonCode: "provider_error", reason: "Venue temporarily unavailable" }
}

function rejectedCandidate(candidate) {
  if (!candidate.executable) return { reasonCode: "not_executable", reason: "Route cannot build an executable order" }
  if (candidate.priceImpactBps > MAX_PRICE_IMPACT_BPS) return { reasonCode: "high_price_impact", reason: `Price impact ${(candidate.priceImpactBps / 100).toFixed(2)}% exceeds the 2.00% safety limit` }
  if (new Date(candidate.expiresAt).getTime() <= Date.now()) return { reasonCode: "expired", reason: "Route expired before comparison completed" }
  return { reasonCode: "provider_error", reason: "Route was rejected by safety checks" }
}

export async function quoteStock(stock, inputAmountUsdc, mode) {
  const inputAmountRaw = String(Math.round(Number(inputAmountUsdc) * 1_000_000))
  if (mode === "fixture" || stock.variants.some((variant) => variant.mint.startsWith("fixture-"))) {
    const candidates = fixtureQuoteCandidates(stock, inputAmountUsdc)
    const routeStatuses = candidates.map((candidate) => ({
      variantId: candidate.variantId, issuer: candidate.issuer, issuerLabel: candidate.issuerLabel, symbol: candidate.symbol,
      venue: candidate.venue, venueLabel: candidate.venueLabel, status: "available", reasonCode: null, reason: null, candidateId: candidate.id,
    }))
    return { candidates, routeStatuses, sourcesChecked: venueRegistry.list().map((venue) => venue.key), warnings: ["Fixture quotes are active because live catalog/provider configuration is incomplete."], mode: "fixture" }
  }
  // Only venues that can build a signable order belong in a live buy quote.
  // Titan remains available for isolated price/fixture tests until its swap
  // credentials and order builder are production-ready.
  const liveVenues = venueRegistry.list().filter((adapter) => adapter.orderCapable !== false)
  const attempts = stock.variants.flatMap((variant) => liveVenues.map(async (adapter) => {
    try { return { variant, adapter, candidate: await adapter.quote(stock, await resolveVariantMultiplier(variant), inputAmountRaw), failure: null } }
    catch (error) { return { variant, adapter, candidate: null, failure: providerFailure(error) } }
  }))
  const results = await Promise.all(attempts)
  const candidates = rankCandidates(results.flatMap((result) => result.candidate ? [result.candidate] : []), MAX_PRICE_IMPACT_BPS)
  const acceptedIds = new Set(candidates.map((candidate) => candidate.id))
  const routeStatuses = results.map(({ variant, adapter, candidate, failure }) => {
    const rejected = candidate && !acceptedIds.has(candidate.id) ? rejectedCandidate(candidate) : null
    const unavailable = failure ?? rejected
    return {
      variantId: variant.id, issuer: variant.issuer, issuerLabel: variant.issuerLabel, symbol: variant.symbol,
      venue: adapter.key, venueLabel: adapter.label,
      status: unavailable ? "unavailable" : "available",
      reasonCode: unavailable?.reasonCode ?? null,
      reason: unavailable?.reason ?? null,
      candidateId: unavailable ? null : candidate.id,
    }
  })
  const warnings = routeStatuses.filter((route) => route.status === "unavailable").map((route) => `${route.symbol} on ${route.venue}: ${route.reason}`)
  return { candidates, routeStatuses, sourcesChecked: [...new Set(results.map((result) => result.adapter.key))], warnings, mode: "live" }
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
