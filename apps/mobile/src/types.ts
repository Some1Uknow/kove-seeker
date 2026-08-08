export type AppSection = "stocks" | "gold" | "yield"
export type StocksTab = "explore" | "holdings"

export type SortOption = "alphabetical" | "price" | "gainer" | "loser"

export type StockVariant = {
  id: string
  issuer: "xstocks" | "ondo" | string
  issuerLabel: string
  symbol: string
  mint: string
  decimals: number
  multiplier: string
  tokenProgram: "spl-token" | "token-2022"
  stockVariantTier?: "share_redeemable" | "cash_redeemable" | "not_redeemable"
}

export type Stock = {
  assetId: string
  ticker: string
  name: string
  logoUrl?: string | null
  price: number
  change24h: number | null
  sparkline: number[]
  variants: StockVariant[]
}

export type QuoteCandidate = {
  id: string
  assetId: string
  variantId: string
  issuer: string
  issuerLabel: string
  symbol: string
  outputMint: string
  venue: "jupiter" | "raydium" | "orca" | string
  venueLabel: string
  routeLabel: string
  adapterKind: "meta" | "direct" | "venue_isolated" | "fixture"
  inputAmountRaw: string
  outputAmountRaw: string
  scaledOutput: string
  effectivePriceUsd: string
  minOutputRaw: string
  priceImpactBps: number
  estimatedNetworkFeeUsd: string | null
  feeBps?: number
  estimatedKoveFeeUsd?: number
  expiresAt: string
  executable: boolean
  executionState?: "price_available" | "buildable" | "executable"
  providerContext?: {
    upstream?: string
    router?: string | null
    routeLabels?: string[]
    providerFeeBps?: number | null
    providerFeeMint?: string | null
    [key: string]: unknown
  }
}

export type RouteStatus = {
  variantId: string
  issuer: string
  issuerLabel: string
  symbol: string
  venue: string
  venueLabel: string
  status: "available" | "unavailable"
  reasonCode: "timeout" | "rate_limited" | "market_closed" | "unsupported_token" | "unsupported_product" | "no_route" | "provider_error" | "high_price_impact" | "not_executable" | "expired" | null
  reason: string | null
  candidateId: string | null
  upstream?: string
  latencyMs?: number
}

export type QuoteResponse = {
  quoteId: string
  assetId: string
  inputAmountUsdc: string
  winnerId: string | null
  candidates: QuoteCandidate[]
  sourcesChecked: string[]
  upstreamsChecked?: string[]
  routeStatuses: RouteStatus[]
  warnings: string[]
  refreshAfterMs: number
  expiresAt: string
  mode: "live" | "fixture"
}

export type HoldingVariant = {
  variantId: string
  issuerLabel: string
  symbol: string
  rawAmount: string
  scaledAmount: string
  valueUsd: number
  averageCostUsd: number | null
}

export type Holding = {
  assetId: string
  ticker: string
  name: string
  valueUsd: number
  change24h: number
  variants: HoldingVariant[]
}

export type OrderStatus =
  | "awaiting_signature"
  | "submitted"
  | "confirmed"
  | "failed"
  | "expired"
  | "cancelled"

export type Order = {
  id: string
  assetId: string
  ticker: string
  name: string
  issuerLabel: string
  symbol: string
  venueLabel: string
  inputAmountUsdc: string
  scaledOutput: string
  status: OrderStatus
  signature?: string | null
  createdAt: string
  errorMessage?: string | null
}

export type ChartRange = "1D" | "1W" | "1M" | "1Y" | "5Y"

export type ChartPoint = { timestamp: number; close: number }

export type CompanyFinancials = {
  marketCapUsd: number | null
  peRatio: number | null
  eps: number | null
  dividendYield: number | null
  beta: number | null
  fiftyTwoWeekHigh: number | null
  fiftyTwoWeekLow: number | null
  revenueTtmUsd: number | null
  profitMargin: number | null
  sector: string | null
  fiscalYearEnd: string | null
}

// Token market stats (Tokens.xyz): these are the TOKEN's stats — not the
// underlying equity's fundamentals (no P/E etc. exists for a tokenized stock).
export type StockFinancials = {
  marketCapUsd: number
  fdvUsd: number | null
  priceUsd: number
  change24hPct: number | null
  volume24hUsd: number
  liquidityUsd: number | null
  holders: number | null
}

export type NewsItem = {
  id: string
  title: string
  source: string
  url?: string | null
  publishedAt?: string | null
  minutesAgo?: number
}

export type StockDetailData = {
  source: "live"
  asOf?: string
  financials: StockFinancials
  history: Record<ChartRange, ChartPoint[] | number[]>
  historyIntervals?: Partial<Record<ChartRange, string>>
}
