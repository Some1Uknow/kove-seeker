import AsyncStorage from "@react-native-async-storage/async-storage"
import { fixtureDetailFor, fixtureHoldings, fixtureOrders, fixtureStocks } from "./fixtures"
import type { Holding, Order, QuoteCandidate, QuoteResponse, Stock, StockDetailData } from "./types"

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://10.0.2.2:3000"

const CATALOG_CACHE_KEY = "kove_catalog_cache"
const CATALOG_CACHE_TTL_MS = 5 * 60_000

async function request<T>(path: string, init?: RequestInit): Promise<T> {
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
  } finally {
    clearTimeout(timeout)
  }
}

export async function getStocks(): Promise<{ stocks: Stock[]; mode: "live" | "fixture"; fromCache?: boolean }> {
  try {
    const result = await request<{ stocks: Stock[]; mode: "live" | "fixture" }>("/api/stocks")
    AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ ...result, cachedAt: Date.now() })).catch(() => {})
    return result
  } catch {
    try {
      const cached = await AsyncStorage.getItem(CATALOG_CACHE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached) as { stocks: Stock[]; mode: "live" | "fixture"; cachedAt: number }
        if (Date.now() - parsed.cachedAt < CATALOG_CACHE_TTL_MS) {
          return { stocks: parsed.stocks, mode: parsed.mode, fromCache: true }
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
    // server unavailable or endpoint not wired yet — fixture detail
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
    { id: "titan", label: "Titan", factor: 0.9991, kind: "meta" as const },
  ]
  const routeLabelFor = (venue: { label: string; kind: "direct" | "meta" | "venue_isolated" }) =>
    venue.kind === "direct" ? `${venue.label} direct pool` : venue.kind === "venue_isolated" ? `${venue.label} venue-isolated route` : `${venue.label} best route`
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
    warnings: ["Fixture quotes are active because live provider keys are not configured."],
    expiresAt: expiry,
    mode: "fixture",
  }
}

export async function getQuotes(stock: Stock, amount: string, walletAddress?: string | null): Promise<QuoteResponse> {
  try {
    return await request("/api/quotes", {
      method: "POST",
      body: JSON.stringify({ assetId: stock.assetId, inputAmountUsdc: amount, walletAddress }),
    })
  } catch {
    return fixtureQuotes(stock, amount)
  }
}

export async function getHoldings(walletAddress?: string | null): Promise<Holding[]> {
  if (!walletAddress) return fixtureHoldings
  try {
    const result = await request<{ holdings: Holding[] }>(`/api/holdings?walletAddress=${encodeURIComponent(walletAddress)}`)
    return result.holdings
  } catch {
    return fixtureHoldings
  }
}

export async function getOrders(walletAddress?: string | null): Promise<Order[]> {
  if (!walletAddress) return fixtureOrders
  try {
    const result = await request<{ orders: Order[] }>(`/api/orders?walletAddress=${encodeURIComponent(walletAddress)}`)
    return result.orders
  } catch {
    return fixtureOrders
  }
}

export async function createOrder(candidate: QuoteCandidate, countryCode: string, walletAddress: string) {
  return request<{
    order: Order
    serializedTransactions: string[]
    executionMode: "jupiter_execute" | "rpc_send" | "fixture"
  }>("/api/orders", {
    method: "POST",
    body: JSON.stringify({ candidate, countryCode, walletAddress }),
  })
}

export async function submitOrder(orderId: string, signedTransactions: string[]) {
  return request<{ order: Order }>("/api/order-submit", {
    method: "POST",
    body: JSON.stringify({ orderId, signedTransactions }),
  })
}
