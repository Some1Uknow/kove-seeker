import AsyncStorage from "@react-native-async-storage/async-storage"
import { fixtureDetailFor, fixtureStocks } from "./fixtures"
import type { Holding, Order, QuoteCandidate, QuoteResponse, Stock, StockDetailData } from "./types"

// ── API configuration ────────────────────────────────────────────────────
// EXPO_PUBLIC_API_URL is required for release builds. In development the
// Android-emulator loopback is used as a convenience default. Release builds
// without a configured URL get a visible ConfigScreen — never silent fixture mode.
const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "")
export const API_URL = ENV_API_URL ?? (__DEV__ ? "http://10.0.2.2:3000" : "")

export function getApiConfig() {
  return { configured: Boolean(API_URL), url: API_URL, isLocal: /^http:\/\//.test(API_URL) }
}

// ── Typed errors ──────────────────────────────────────────────────────────
export class NetworkError extends Error {
  constructor(message = "Network unavailable") {
    super(message)
    this.name = "NetworkError"
  }
}

export class ApiUnconfiguredError extends NetworkError {
  constructor() {
    super("API not configured")
    this.name = "ApiUnconfiguredError"
  }
}

const CATALOG_CACHE_KEY = "kove_catalog_cache"
const CATALOG_CACHE_TTL_MS = 5 * 60_000

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_URL) throw new ApiUnconfiguredError()
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8_000)
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      throw new Error(typeof body.error === "string" ? body.error : `Request failed (${response.status})`)
    }
    return response.json() as Promise<T>
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new NetworkError("Request timed out")
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

export async function getStocks(): Promise<{ stocks: Stock[]; mode: "live" | "fixture"; fromCache?: boolean; cachedAt?: number }> {
  try {
    const result = await request<{ stocks: Stock[]; mode: "live" | "fixture" }>("/api/stocks")
    AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ ...result, cachedAt: Date.now() })).catch(() => {})
    return result
  } catch (error) {
    if (error instanceof ApiUnconfiguredError) throw error
    try {
      const cached = await AsyncStorage.getItem(CATALOG_CACHE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached) as { stocks: Stock[]; mode: "live" | "fixture"; cachedAt: number }
        if (Date.now() - parsed.cachedAt < CATALOG_CACHE_TTL_MS) {
          return { stocks: parsed.stocks, mode: parsed.mode, fromCache: true, cachedAt: parsed.cachedAt }
        }
      }
    } catch {
      // cache unreadable — fall through to fixtures
    }
    return { stocks: fixtureStocks, mode: "fixture" }
  }
}

export async function getStockDetail(stock: Stock): Promise<StockDetailData> {
  try {
    const result = await request<{ detail: StockDetailData }>(`/api/stocks/${encodeURIComponent(stock.assetId)}/detail`)
    if (result?.detail) return result.detail
  } catch {
    // server unavailable or endpoint not wired yet — fixture detail (labeled)
  }
  return fixtureDetailFor(stock)
}

function fixtureQuotes(stock: Stock, amount: string): QuoteResponse {
  const input = Number(amount)
  const expiry = new Date(Date.now() + 10_000).toISOString()
  const venues = [
    { id: "raydium", label: "Raydium", factor: 1, kind: "direct" as const },
    { id: "jupiter", label: "Jupiter", factor: 0.9988, kind: "meta" as const },
    { id: "orca", label: "Orca", factor: 0.9971, kind: "venue_isolated" as const },
  ]
  const routeLabelFor = (venue: { label: string; kind: "direct" | "meta" | "venue_isolated" }) =>
    venue.kind === "direct" ? `${venue.label} direct pool` : venue.kind === "venue_isolated" ? `${venue.label} pool route` : `${venue.label} best route`
  const candidates: QuoteCandidate[] = stock.variants.flatMap((variant, variantIndex) =>
    venues.map((venue, venueIndex) => {
      const issuerFactor = variantIndex === 0 ? 1 : 0.998
      const scaled = (input / stock.price) * venue.factor * issuerFactor
      return {
        id: `${variant.id}:${venue.id}`,
        assetId: stock.assetId,
        variantId: variant.id,
        issuer: variant.issuer,
        issuerLabel: variant.issuerLabel,
        symbol: variant.symbol,
        outputMint: variant.mint,
        venue: venue.id,
        venueLabel: venue.label,
        routeLabel: routeLabelFor(venue),
        adapterKind: venue.kind,
        inputAmountRaw: String(Math.round(input * 1_000_000)),
        outputAmountRaw: String(Math.floor(scaled * 10 ** variant.decimals)),
        scaledOutput: scaled.toFixed(6),
        effectivePriceUsd: (input / scaled).toFixed(4),
        minOutputRaw: String(Math.floor(scaled * 0.995 * 10 ** variant.decimals)),
        priceImpactBps: 8 + venueIndex * 4 + variantIndex * 2,
        estimatedNetworkFeeUsd: "0.0012",
        feeBps: 10,
        estimatedKoveFeeUsd: Number((input * 0.001).toFixed(6)),
        expiresAt: expiry,
        executable: true,
      }
    }),
  ).sort((a, b) => Number(a.effectivePriceUsd) - Number(b.effectivePriceUsd))

  return {
    quoteId: `fixture-${Date.now()}`,
    assetId: stock.assetId,
    inputAmountUsdc: Number(amount).toFixed(2),
    winnerId: candidates[0]?.id ?? null,
    candidates,
    sourcesChecked: ["jupiter", "raydium", "orca", "titan"],
    warnings: ["Demo quotes — live provider keys are not configured or the server is unreachable."],
    expiresAt: expiry,
    mode: "fixture",
    solUsd: null,
  }
}

export async function getQuotes(stock: Stock, amount: string, walletAddress?: string | null): Promise<QuoteResponse> {
  try {
    return await request<QuoteResponse>("/api/quotes", {
      method: "POST",
      body: JSON.stringify({ assetId: stock.assetId, inputAmountUsdc: amount, walletAddress }),
    })
  } catch (error) {
    if (error instanceof NetworkError) return fixtureQuotes(stock, amount)
    throw error // server answered — surface its error (validation, no routes, …)
  }
}

export async function getHoldings(walletAddress?: string | null): Promise<Holding[]> {
  if (!walletAddress) return [] // never show demo holdings to an unconnected user
  return request<{ holdings: Holding[] }>(`/api/holdings?walletAddress=${encodeURIComponent(walletAddress)}`).then((result) => result.holdings)
}

export async function getOrders(walletAddress?: string | null): Promise<Order[]> {
  if (!walletAddress) return [] // never show demo orders to an unconnected user
  return request<{ orders: Order[] }>(`/api/orders?walletAddress=${encodeURIComponent(walletAddress)}`).then((result) => result.orders)
}

export async function createOrder(candidate: QuoteCandidate, countryCode: string, walletAddress: string, idempotencyKey?: string) {
  return request<{
    order: Order
    serializedTransactions: string[]
    executionMode: "jupiter_execute" | "rpc_send" | "fixture"
    replayed?: boolean
  }>("/api/orders", {
    method: "POST",
    body: JSON.stringify({ candidate, countryCode, walletAddress, ...(idempotencyKey ? { idempotencyKey } : {}) }),
  })
}

export async function submitOrder(orderId: string, signedTransactions: string[]) {
  return request<{ order: Order }>("/api/order-submit", {
    method: "POST",
    body: JSON.stringify({ orderId, signedTransactions }),
  })
}
