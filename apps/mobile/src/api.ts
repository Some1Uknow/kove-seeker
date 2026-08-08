import AsyncStorage from "@react-native-async-storage/async-storage"
import type { CompanyFinancials, Holding, NewsItem, Order, QuoteResponse, Stock, StockDetailData } from "./types"

// ── API configuration ────────────────────────────────────────────────────
// EXPO_PUBLIC_API_URL is required for release builds. In development the
// Android-emulator loopback is used as a convenience default. Release builds
// without a configured URL get a visible ConfigScreen — never silent fixture mode.
const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "")
export const API_URL = ENV_API_URL ?? (__DEV__ ? "http://10.0.2.2:3000" : "")

export function getApiConfig() {
  const isLocal = /^http:\/\//.test(API_URL)
  const isRelease = !__DEV__
  return { configured: Boolean(API_URL) && (!isRelease || /^https:\/\//.test(API_URL)), url: API_URL, isLocal }
}

// ── Typed errors ──────────────────────────────────────────────────────────
export class NetworkError extends Error {
  constructor(message = "Network unavailable") {
    super(message)
    this.name = "NetworkError"
  }
}

export class ApiError extends Error {
  status: number
  details: Record<string, unknown>
  constructor(status: number, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.details = details
  }
}

export class DataUnavailableError extends Error {
  constructor(message = "Live data is temporarily unavailable") {
    super(message)
    this.name = "DataUnavailableError"
  }
}

export class ApiUnconfiguredError extends NetworkError {
  constructor() {
    super("API not configured")
    this.name = "ApiUnconfiguredError"
  }
}

let sessionToken: string | null = null

export function setSessionToken(token: string | null) {
  sessionToken = token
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
      headers: { "Content-Type": "application/json", ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}), ...(init?.headers ?? {}) },
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      throw new ApiError(response.status, typeof body.error === "string" ? body.error : `Request failed (${response.status})`, body)
    }
    return response.json() as Promise<T>
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new NetworkError("Request timed out")
    throw error
  } finally {
    clearTimeout(timeout)
  }
}

export async function getAuthChallenge(walletAddress: string) {
  return request<{ nonce: string; message: string; expiresAt: string }>(`/api/auth/challenge?walletAddress=${encodeURIComponent(walletAddress)}`)
}

export async function verifyAuth(walletAddress: string, nonce: string, message: string, signature: string) {
  return request<{ sessionToken: string; expiresInSeconds: number }>("/api/auth/verify", {
    method: "POST",
    body: JSON.stringify({ walletAddress, nonce, message, signature }),
  })
}

export type StockCatalogResult = { stocks: Stock[]; mode: "live" | "unavailable"; fromCache?: boolean; cachedAt?: number; error?: string; reason?: string }

export async function getStocks(): Promise<StockCatalogResult> {
  try {
    const result = await request<{ stocks: Stock[]; mode: "live" | "fixture" | "unavailable"; reason?: string }>("/api/stocks")
    if (result.mode !== "live") {
      const error = result.reason === "missing-tokens-key"
        ? "Live provider is not configured on the local API. Start it with pnpm api:local."
        : result.reason === "upstream-error"
          ? "Live stock provider is unavailable. Retry in a moment."
          : "Live stock data is not available"
      return { stocks: [], mode: "unavailable", error, reason: result.reason }
    }
    AsyncStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify({ ...result, cachedAt: Date.now() })).catch(() => {})
    return { stocks: result.stocks, mode: "live" }
  } catch (error) {
    if (error instanceof ApiUnconfiguredError) throw error
    try {
      const cached = await AsyncStorage.getItem(CATALOG_CACHE_KEY)
      if (cached) {
        const parsed = JSON.parse(cached) as { stocks: Stock[]; mode: "live" | "fixture"; cachedAt: number }
        if (Date.now() - parsed.cachedAt < CATALOG_CACHE_TTL_MS) {
          if (parsed.mode === "live") return { stocks: parsed.stocks, mode: "live", fromCache: true, cachedAt: parsed.cachedAt }
        }
      }
    } catch {
      // Cache unreadable — show an unavailable state.
    }
    return { stocks: [], mode: "unavailable", error: error instanceof ApiError ? error.message : "Live stock data is unavailable" }
  }
}

export async function getStockDetail(stock: Stock): Promise<StockDetailData> {
  const result = await request<{ detail: StockDetailData }>(`/api/stocks/${encodeURIComponent(stock.assetId)}/detail`)
  if (!result?.detail) throw new DataUnavailableError()
  return result.detail
}

export async function getQuotes(stock: Stock, amount: string, walletAddress?: string | null, incumbentCandidateId?: string | null): Promise<QuoteResponse> {
  return request<QuoteResponse>("/api/quotes", {
    method: "POST",
    body: JSON.stringify({ assetId: stock.assetId, inputAmountUsdc: amount, walletAddress, incumbentCandidateId }),
  })
}

export async function getFinancials(stock: Stock): Promise<{ source: "live"; asOf: string; financials: CompanyFinancials }> {
  return request<{ source: "live"; asOf: string; financials: CompanyFinancials }>(`/api/stocks/${encodeURIComponent(stock.assetId)}/financials`)
}

export async function getNews(stock: Stock): Promise<{ source: "live"; asOf: string; news: NewsItem[] }> {
  return request<{ source: "live"; asOf: string; news: NewsItem[] }>(`/api/stocks/${encodeURIComponent(stock.assetId)}/news`)
}

export async function getHoldings(walletAddress?: string | null): Promise<Holding[]> {
  if (!walletAddress) return [] // never show demo holdings to an unconnected user
  return request<{ holdings: Holding[] }>(`/api/holdings?walletAddress=${encodeURIComponent(walletAddress)}`).then((result) => result.holdings)
}

export async function getOrders(walletAddress?: string | null): Promise<Order[]> {
  if (!walletAddress) return [] // never show demo orders to an unconnected user
  return request<{ orders: Order[] }>(`/api/orders?walletAddress=${encodeURIComponent(walletAddress)}`).then((result) => result.orders)
}

export async function createOrder(quoteId: string, candidateId: string, countryCode: string, walletAddress: string, idempotencyKey?: string) {
  return request<{
    order: Order
    serializedTransactions: string[]
    executionMode: "jupiter_execute" | "rpc_send" | "fixture"
    replayed?: boolean
  }>("/api/orders", {
    method: "POST",
    body: JSON.stringify({ quoteId, candidateId, countryCode, walletAddress, ...(idempotencyKey ? { idempotencyKey } : {}) }),
  })
}

export async function submitOrder(orderId: string, signedTransactions: string[]) {
  return request<{ order: Order }>("/api/order-submit", {
    method: "POST",
    body: JSON.stringify({ orderId, signedTransactions }),
  })
}
