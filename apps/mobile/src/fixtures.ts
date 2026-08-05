import type { ChartRange, Holding, NewsItem, Order, Stock, StockDetailData, StockFinancials } from "./types"

export const fixtureStocks: Stock[] = [
  {
    assetId: "apple",
    ticker: "AAPL",
    name: "Apple",
    price: 309.255,
    change24h: 1.24,
    sparkline: [44, 46, 45, 48, 50, 49, 53, 55, 57, 56, 60, 62],
    variants: [
      { id: "apple:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AAPLx", mint: "fixture-aaplx", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
      { id: "apple:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "AAPLon", mint: "fixture-aaplon", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
      { id: "apple:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AAPL", mint: "8bpRdBGPt354VfABL5xugP3pmYZ2tQjzRcqjg2kmwfbF", decimals: 8, multiplier: "1", tokenProgram: "spl-token" },
    ],
  },
  {
    assetId: "nvidia",
    ticker: "NVDA",
    name: "Nvidia",
    price: 219.32,
    change24h: 3.41,
    sparkline: [31, 34, 37, 35, 39, 44, 48, 47, 52, 57, 61, 66],
    variants: [
      { id: "nvidia:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "NVDAx", mint: "fixture-nvdax", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "nvidia:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "NVDAon", mint: "fixture-nvdaon", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "nvidia:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "NVDA", mint: "GpM58T33eTrGEdHmeFnSVksJjJT6JVdTvim59ipTgTNh", decimals: 8, multiplier: "1", tokenProgram: "spl-token" },
    ],
  },
  {
    assetId: "tesla",
    ticker: "TSLA",
    name: "Tesla",
    price: 322.335,
    change24h: -2.18,
    sparkline: [62, 60, 58, 57, 59, 55, 51, 52, 50, 47, 49, 45],
    variants: [
      { id: "tesla:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "tesla:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "TSLAon", mint: "KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "tesla:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "TSLA", mint: "2inRoG4DuMRRzZxAt913CCdNZCu2eGsDD9kZTrsj2DAZ", decimals: 8, multiplier: "1", tokenProgram: "spl-token" },
    ],
  },
  {
    assetId: "microsoft",
    ticker: "MSFT",
    name: "Microsoft",
    price: 488.06,
    change24h: 0.67,
    sparkline: [50, 51, 50, 52, 53, 54, 53, 56, 55, 57, 58, 59],
    variants: [
      { id: "microsoft:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "MSFTx", mint: "fixture-msftx", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "microsoft:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "MSFTon", mint: "fixture-msfton", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "microsoft:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "MSFT", mint: "3vhcrQfEn8ashuBfE82F3MtEDFcBCEFfFw1ZgM3xj1s8", decimals: 8, multiplier: "1", tokenProgram: "spl-token" },
    ],
  },
  {
    assetId: "meta",
    ticker: "META",
    name: "Meta",
    price: 612.44,
    change24h: 1.93,
    sparkline: [40, 41, 44, 43, 46, 48, 47, 51, 54, 53, 56, 58],
    variants: [
      { id: "meta:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "METAx", mint: "fixture-metax", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "meta:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "METAon", mint: "fixture-metaon", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
    ],
  },
  {
    assetId: "mstr",
    ticker: "MSTR",
    name: "MicroStrategy",
    price: 96.52,
    change24h: 0,
    sparkline: [40, 41, 42, 43, 42, 44, 45, 44, 46, 47, 48, 49],
    variants: [{ id: "mstr:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "MSTR", mint: "ASwYCbLedk85mRdPnkzrUXbbYbwe26m71af9rzrhC2Qz", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "coin",
    ticker: "COIN",
    name: "Coinbase",
    price: 150.43,
    change24h: 0,
    sparkline: [38, 39, 40, 39, 41, 42, 41, 43, 44, 43, 45, 46],
    variants: [{ id: "coin:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "COIN", mint: "J25jdsEgTnAwB4nVq3dEQhwekbXCnVTGzFpVMPScXRgK", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "amd",
    ticker: "AMD",
    name: "AMD",
    price: 486.88,
    change24h: 0,
    sparkline: [42, 44, 43, 45, 46, 45, 47, 48, 47, 49, 50, 52],
    variants: [{ id: "amd:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AMD", mint: "7grgNP3tAJh7DRELmotHzC5Efth4e4SoBvgmFYTX9jPB", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "amzn",
    ticker: "AMZN",
    name: "Amazon",
    price: 272.43,
    change24h: 0,
    sparkline: [44, 45, 44, 46, 47, 46, 48, 49, 48, 50, 51, 52],
    variants: [{ id: "amzn:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AMZN", mint: "3bjpzTTK49eP8m1bYxw6HYAFGtzyWjvEyGYcFS4gbRAx", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "gld",
    ticker: "GLD",
    name: "SPDR Gold",
    price: 388.26,
    change24h: 0,
    sparkline: [46, 46, 47, 47, 48, 48, 47, 48, 49, 49, 50, 50],
    variants: [{ id: "gld:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "GLD", mint: "9HyU5EEyPvkxeuekNUwsHzmMCJoiw8FZBGWaNih2oux1", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "googl",
    ticker: "GOOGL",
    name: "Alphabet",
    price: 357.0,
    change24h: 0,
    sparkline: [48, 49, 48, 50, 51, 50, 52, 53, 52, 54, 55, 56],
    variants: [{ id: "googl:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "GOOGL", mint: "7uzWUPC6XsWkgFAuDjpZgPVH9p3WqeKTvTJqLM1RXX6w", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "nflx",
    ticker: "NFLX",
    name: "Netflix",
    price: 73.675,
    change24h: 0,
    sparkline: [36, 37, 38, 37, 39, 40, 39, 41, 42, 41, 43, 44],
    variants: [{ id: "nflx:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "NFLX", mint: "Hfbh3GU8AdYCw4stirFy2RPGtwQbbzToG2DgFozAymUb", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "spy",
    ticker: "SPY",
    name: "SPDR S&P 500",
    price: 769.975,
    change24h: 0,
    sparkline: [50, 51, 50, 52, 53, 52, 54, 55, 54, 56, 57, 58],
    variants: [{ id: "spy:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "SPY", mint: "CS4tNS523VCLiTsGnYEAd6GqfrZNLtA14C98DC6gE47g", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
  {
    assetId: "uber",
    ticker: "UBER",
    name: "Uber",
    price: 66.79,
    change24h: 0,
    sparkline: [34, 35, 34, 36, 37, 36, 38, 39, 38, 40, 41, 42],
    variants: [{ id: "uber:xstocks", issuer: "xstocks", issuerLabel: "xStocks", symbol: "UBER", mint: "4kmVbBDCzYam3S4e9XqKQkLCEz16gu3dTTo65KbhShuv", decimals: 8, multiplier: "1", tokenProgram: "spl-token" }],
  },
]

export const fixtureHoldings: Holding[] = [
  {
    assetId: "apple",
    ticker: "AAPL",
    name: "Apple",
    valueUsd: 643.14,
    change24h: 1.24,
    variants: [
      { variantId: "apple:xstock", issuerLabel: "xStocks", symbol: "AAPLx", rawAmount: "2", scaledAmount: "2", valueUsd: 428.76, averageCostUsd: 207.2 },
      { variantId: "apple:ondo", issuerLabel: "Ondo", symbol: "AAPLon", rawAmount: "1", scaledAmount: "1", valueUsd: 214.38, averageCostUsd: 211.5 },
    ],
  },
]

export const fixtureOrders: Order[] = [
  {
    id: "demo-order",
    assetId: "apple",
    ticker: "AAPL",
    name: "Apple",
    issuerLabel: "xStocks",
    symbol: "AAPLx",
    venueLabel: "Raydium",
    inputAmountUsdc: "500.00",
    scaledOutput: "2.3321",
    status: "confirmed",
    signature: null,
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
  },
]

// ── Deterministic detail data (fixture mode) ──────────────────────────────
// History is generated once at module load from a seeded PRNG so every render
// shows the same chart. Financials/news are fixture placeholders; a real
// finance API (Yahoo/Stooq) swaps in later — see APPROVALS.md.

function seededRandom(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const RANGE_POINTS: Record<ChartRange, number> = { "1D": 24, "1W": 32, "1M": 30, "1Y": 52, "5Y": 60 }
const RANGE_SPREAD: Record<ChartRange, number> = { "1D": 0.015, "1W": 0.045, "1M": 0.09, "1Y": 0.28, "5Y": 0.6 }

function buildHistory(seed: number, price: number): Record<ChartRange, number[]> {
  const history = {} as Record<ChartRange, number[]>
  ;(Object.keys(RANGE_POINTS) as ChartRange[]).forEach((range) => {
    const points = RANGE_POINTS[range]
    const random = seededRandom(seed + range.charCodeAt(0) * 31)
    const series: number[] = []
    let value = price * (1 - RANGE_SPREAD[range] / 2)
    for (let index = 0; index < points; index += 1) {
      value *= 1 + (random() - 0.48) * RANGE_SPREAD[range] * 1.6
      series.push(Number(value.toFixed(2)))
    }
    series[series.length - 1] = price
    history[range] = series
  })
  return history
}

type DetailSeed = {
  financials: StockFinancials
  sentimentScore: number
  sentimentLabel: string
  news: Omit<NewsItem, "id">[]
}

const detailSeeds: Record<string, DetailSeed> = {
  apple: {
    financials: { marketCapUsd: 3_420_000_000_000, peRatio: 33.5, dividendYieldPct: 0.44, volume: 48_200_000, avgVolume: 52_100_000, week52High: 312.4, week52Low: 164.8, sector: "Consumer Electronics" },
    sentimentScore: 8, sentimentLabel: "Bullish",
    news: [
      { title: "Analysts lift Apple price targets after services revenue beats", source: "Bloomberg", minutesAgo: 34 },
      { title: "Apple supplier checks point to strong iPhone cycle", source: "CNBC", minutesAgo: 180 },
      { title: "Institutional buying picks up ahead of earnings", source: "Reuters", minutesAgo: 420 },
    ],
  },
  nvidia: {
    financials: { marketCapUsd: 5_210_000_000_000, peRatio: 45.2, dividendYieldPct: 0.03, volume: 213_400_000, avgVolume: 228_700_000, week52High: 221.9, week52Low: 74.6, sector: "Semiconductors" },
    sentimentScore: 9, sentimentLabel: "Strongly Bullish",
    news: [
      { title: "Nvidia data-center backlog extends into next year", source: "Reuters", minutesAgo: 52 },
      { title: "Hyperscaler capex outlook boosts GPU demand", source: "WSJ", minutesAgo: 210 },
      { title: "New accelerator roadmap draws analyst praise", source: "Benzinga", minutesAgo: 540 },
    ],
  },
  tesla: {
    financials: { marketCapUsd: 1_030_000_000_000, peRatio: 118.2, dividendYieldPct: null, volume: 92_300_000, avgVolume: 101_500_000, week52High: 331.2, week52Low: 138.9, sector: "Automotive" },
    sentimentScore: 3, sentimentLabel: "Bearish",
    news: [
      { title: "Tesla deliveries miss estimates, shares slip", source: "Bloomberg", minutesAgo: 75 },
      { title: "Margin pressure persists as price cuts continue", source: "CNBC", minutesAgo: 260 },
      { title: "Robotaxi timeline questioned by analysts", source: "Reuters", minutesAgo: 600 },
    ],
  },
  microsoft: {
    financials: { marketCapUsd: 3_610_000_000_000, peRatio: 36.8, dividendYieldPct: 0.68, volume: 21_900_000, avgVolume: 23_400_000, week52High: 491.2, week52Low: 312.5, sector: "Software" },
    sentimentScore: 7, sentimentLabel: "Bullish",
    news: [
      { title: "Azure growth accelerates on AI workloads", source: "Reuters", minutesAgo: 41 },
      { title: "Microsoft cloud margins expand despite capex", source: "WSJ", minutesAgo: 200 },
      { title: "Copilot adoption drives seat expansion", source: "CNBC", minutesAgo: 480 },
    ],
  },
  meta: {
    financials: { marketCapUsd: 1_550_000_000_000, peRatio: 28.9, dividendYieldPct: 0.33, volume: 14_100_000, avgVolume: 15_800_000, week52High: 618.9, week52Low: 382.4, sector: "Internet Content" },
    sentimentScore: 7, sentimentLabel: "Bullish",
    news: [
      { title: "Meta ad pricing climbs on AI targeting", source: "Bloomberg", minutesAgo: 90 },
      { title: "Reality Labs losses narrow sequentially", source: "CNBC", minutesAgo: 310 },
      { title: "WhatsApp monetization progress noted by analysts", source: "Reuters", minutesAgo: 720 },
    ],
  },
  mstr: {
    financials: { marketCapUsd: 24_100_000_000, peRatio: 68.4, dividendYieldPct: null, volume: 9_200_000, avgVolume: 11_800_000, week52High: 101.5, week52Low: 54.2, sector: "Software / Bitcoin Treasury" },
    sentimentScore: 6, sentimentLabel: "Neutral",
    news: [
      { title: "MicroStrategy adds to bitcoin treasury position", source: "CoinDesk", minutesAgo: 120 },
      { title: "Premium to NAV watched closely by investors", source: "Bloomberg", minutesAgo: 380 },
      { title: "Convertible note raise funds further purchases", source: "Reuters", minutesAgo: 660 },
    ],
  },
  coin: {
    financials: { marketCapUsd: 38_400_000_000, peRatio: 32.1, dividendYieldPct: null, volume: 11_300_000, avgVolume: 12_900_000, week52High: 162.8, week52Low: 94.3, sector: "Financial Exchanges" },
    sentimentScore: 6, sentimentLabel: "Neutral",
    news: [
      { title: "Crypto volumes rebound lifts Coinbase trading revenue", source: "Reuters", minutesAgo: 66 },
      { title: "Regulatory clarity expected to broaden US listings", source: "WSJ", minutesAgo: 240 },
      { title: "Stablecoin revenue mix diversifies", source: "CNBC", minutesAgo: 560 },
    ],
  },
  amd: {
    financials: { marketCapUsd: 790_000_000_000, peRatio: 41.3, dividendYieldPct: null, volume: 48_600_000, avgVolume: 52_300_000, week52High: 502.1, week52Low: 94.8, sector: "Semiconductors" },
    sentimentScore: 7, sentimentLabel: "Bullish",
    news: [
      { title: "AMD data-center share gains continue vs incumbents", source: "CNBC", minutesAgo: 55 },
      { title: "MI-series ramp supports margin outlook", source: "Bloomberg", minutesAgo: 230 },
      { title: "PC recovery adds upside to client segment", source: "Reuters", minutesAgo: 520 },
    ],
  },
  amzn: {
    financials: { marketCapUsd: 2_850_000_000_000, peRatio: 34.2, dividendYieldPct: null, volume: 40_100_000, avgVolume: 43_600_000, week52High: 276.4, week52Low: 151.2, sector: "E-commerce / Cloud" },
    sentimentScore: 7, sentimentLabel: "Bullish",
    news: [
      { title: "AWS re-accelerates on AI infrastructure demand", source: "Reuters", minutesAgo: 44 },
      { title: "Prime day sets record for third-party sellers", source: "CNBC", minutesAgo: 190 },
      { title: "Advertising margins keep climbing", source: "WSJ", minutesAgo: 450 },
    ],
  },
  gld: {
    financials: { marketCapUsd: 92_000_000_000, peRatio: null, dividendYieldPct: 0.0, volume: 8_400_000, avgVolume: 9_100_000, week52High: 396.8, week52Low: 302.1, sector: "Commodity ETF (Gold)" },
    sentimentScore: 6, sentimentLabel: "Neutral",
    news: [
      { title: "Gold holds gains as rate-cut bets firm", source: "Reuters", minutesAgo: 95 },
      { title: "Central bank buying underpins demand", source: "Bloomberg", minutesAgo: 330 },
      { title: "Dollar weakness supports metal prices", source: "WSJ", minutesAgo: 690 },
    ],
  },
  googl: {
    financials: { marketCapUsd: 2_900_000_000_000, peRatio: 24.6, dividendYieldPct: 0.42, volume: 26_400_000, avgVolume: 28_700_000, week52High: 366.9, week52Low: 148.7, sector: "Internet Content" },
    sentimentScore: 6, sentimentLabel: "Neutral",
    news: [
      { title: "Google cloud growth accelerates past 40%", source: "Reuters", minutesAgo: 62 },
      { title: "Search ad resilience questioned on AI competition", source: "WSJ", minutesAgo: 250 },
      { title: "Antitrust remedies scrutiny continues", source: "Bloomberg", minutesAgo: 580 },
    ],
  },
  nflx: {
    financials: { marketCapUsd: 315_000_000_000, peRatio: 38.5, dividendYieldPct: null, volume: 4_300_000, avgVolume: 4_800_000, week52High: 79.2, week52Low: 55.4, sector: "Entertainment" },
    sentimentScore: 6, sentimentLabel: "Neutral",
    news: [
      { title: "Netflix subscriber growth tops forecasts", source: "Bloomberg", minutesAgo: 48 },
      { title: "Ad-tier subscribers double year over year", source: "CNBC", minutesAgo: 210 },
      { title: "Live sports push begins to pay off", source: "WSJ", minutesAgo: 500 },
    ],
  },
  spy: {
    financials: { marketCapUsd: 690_000_000_000, peRatio: null, dividendYieldPct: 1.21, volume: 62_500_000, avgVolume: 68_900_000, week52High: 774.1, week52Low: 461.3, sector: "Index ETF (S&P 500)" },
    sentimentScore: 7, sentimentLabel: "Bullish",
    news: [
      { title: "S&P 500 grinds higher as breadth improves", source: "Reuters", minutesAgo: 30 },
      { title: "Megacap earnings drive index gains", source: "CNBC", minutesAgo: 150 },
      { title: "Flows into equity ETFs stay positive", source: "Bloomberg", minutesAgo: 400 },
    ],
  },
  uber: {
    financials: { marketCapUsd: 140_000_000_000, peRatio: 22.1, dividendYieldPct: null, volume: 15_200_000, avgVolume: 17_400_000, week52High: 69.4, week52Low: 37.8, sector: "Ride-hailing / Delivery" },
    sentimentScore: 5, sentimentLabel: "Neutral",
    news: [
      { title: "Uber trips grow double digits despite competition", source: "Reuters", minutesAgo: 87 },
      { title: "Autonomous partnership deals expand footprint", source: "CNBC", minutesAgo: 290 },
      { title: "Delivery margins steady in mature markets", source: "Bloomberg", minutesAgo: 630 },
    ],
  },
}

export const fixtureDetails: Record<string, StockDetailData> = Object.fromEntries(
  fixtureStocks.map((stock, index) => {
    const seed = detailSeeds[stock.assetId] ?? {
      financials: { marketCapUsd: 50_000_000_000, peRatio: null, dividendYieldPct: null, volume: 5_000_000, avgVolume: 6_000_000, week52High: Number((stock.price * 1.4).toFixed(2)), week52Low: Number((stock.price * 0.6).toFixed(2)), sector: "Equity" },
      sentimentScore: 5,
      sentimentLabel: "Neutral",
      news: [
        { title: `${stock.name} in focus as markets digest latest data`, source: "Reuters", minutesAgo: 100 },
        { title: `Analysts review ${stock.ticker} valuation`, source: "Bloomberg", minutesAgo: 400 },
      ],
    }
    return [
      stock.assetId,
      {
        source: "fixture",
        financials: seed.financials,
        sentiment: { score: seed.sentimentScore, label: seed.sentimentLabel },
        news: seed.news.map((item, newsIndex) => ({ ...item, id: `${stock.assetId}-n${newsIndex}` })),
        history: buildHistory(1337 + index * 97, stock.price),
      },
    ]
  }),
)

export function fixtureDetailFor(stock: Stock): StockDetailData {
  return fixtureDetails[stock.assetId] ?? fixtureDetails.apple!
}
