const BASE_URL = "https://www.alphavantage.co/query"
const TIMEOUT_MS = 8_000
const cache = globalThis.__koveAlphaCache ?? new Map()
globalThis.__koveAlphaCache = cache

function cached(key) {
  const entry = cache.get(key)
  if (entry && entry.expiresAt > Date.now()) return entry.value
  cache.delete(key)
  return null
}

async function fetchAlpha(functionName, symbol) {
  const apiKey = process.env.ALPHAVANTAGE_API_KEY
  if (!apiKey) throw new Error("Alpha Vantage is not configured")
  const cacheKey = `${functionName}:${symbol}`
  const hit = cached(cacheKey)
  if (hit) return hit
  const url = new URL(BASE_URL)
  url.searchParams.set("function", functionName)
  url.searchParams.set("symbol", symbol)
  url.searchParams.set("apikey", apiKey)
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`Alpha Vantage returned ${response.status}`)
  const body = await response.json()
  if (body?.Note || body?.Information || body?.ErrorMessage) throw new Error("Alpha Vantage did not return live data")
  return body
}

function number(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export async function getCompanyFinancials(symbol) {
  const body = await fetchAlpha("OVERVIEW", symbol)
  if (!body?.Symbol || !body?.Name) throw new Error("Company fundamentals unavailable")
  const metrics = {
    marketCapUsd: number(body.MarketCapitalization),
    peRatio: number(body.PERatio),
    eps: number(body.EPS),
    dividendYield: number(body.DividendYield),
    beta: number(body.Beta),
    fiftyTwoWeekHigh: number(body["52WeekHigh"]),
    fiftyTwoWeekLow: number(body["52WeekLow"]),
    revenueTtmUsd: number(body.RevenueTTM),
    profitMargin: number(body.ProfitMargin),
    sector: typeof body.Sector === "string" ? body.Sector : null,
    fiscalYearEnd: typeof body.FiscalYearEnd === "string" ? body.FiscalYearEnd : null,
  }
  cache.set(`OVERVIEW:${symbol}`, { value: metrics, expiresAt: Date.now() + 6 * 60 * 60_000 })
  return metrics
}

export async function getCompanyNews(symbol) {
  const apiKey = process.env.ALPHAVANTAGE_API_KEY
  if (!apiKey) throw new Error("Alpha Vantage is not configured")
  const cacheKey = `NEWS_SENTIMENT:${symbol}`
  const hit = cached(cacheKey)
  if (hit) return hit
  const url = new URL(BASE_URL)
  url.searchParams.set("function", "NEWS_SENTIMENT")
  url.searchParams.set("tickers", symbol)
  url.searchParams.set("sort", "LATEST")
  url.searchParams.set("limit", "20")
  url.searchParams.set("apikey", apiKey)
  const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!response.ok) throw new Error(`Alpha Vantage returned ${response.status}`)
  const body = await response.json()
  if (body?.Note || body?.Information || body?.ErrorMessage) throw new Error("Alpha Vantage did not return live news")
  const articles = Array.isArray(body?.feed) ? body.feed : []
  const news = articles
    .map((item) => {
      const rawPublished = String(item?.time_published ?? "")
      const publishedAt = /^\d{8}T\d{6}$/.test(rawPublished)
        ? Date.parse(`${rawPublished.slice(0, 4)}-${rawPublished.slice(4, 6)}-${rawPublished.slice(6, 8)}T${rawPublished.slice(9, 11)}:${rawPublished.slice(11, 13)}:${rawPublished.slice(13, 15)}Z`)
        : Date.parse(rawPublished)
      const url = typeof item?.url === "string" && /^https:\/\//.test(item.url) ? item.url : null
      return {
        id: url ?? `${symbol}:${item?.title ?? ""}:${item?.time_published ?? ""}`,
        title: typeof item?.title === "string" ? item.title : "Untitled story",
        source: typeof item?.source === "string" ? item.source : "Unknown source",
        url,
        publishedAt: Number.isFinite(publishedAt) ? new Date(publishedAt).toISOString() : null,
      }
    })
    .filter((item) => item.url)
  cache.set(cacheKey, { value: news, expiresAt: Date.now() + 5 * 60_000 })
  return news
}

export function __resetAlphaCache() {
  cache.clear()
}
