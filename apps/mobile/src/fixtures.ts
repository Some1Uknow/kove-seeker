import type { Holding, Order, Stock } from "./types"

export const fixtureStocks: Stock[] = [
  {
    assetId: "apple",
    ticker: "AAPL",
    name: "Apple",
    price: 214.38,
    change24h: 1.24,
    sparkline: [44, 46, 45, 48, 50, 49, 53, 55, 57, 56, 60, 62],
    variants: [
      { id: "apple:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AAPLx", mint: "fixture-aaplx", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
      { id: "apple:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "AAPLon", mint: "fixture-aaplon", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
    ],
  },
  {
    assetId: "nvidia",
    ticker: "NVDA",
    name: "Nvidia",
    price: 131.72,
    change24h: 3.41,
    sparkline: [31, 34, 37, 35, 39, 44, 48, 47, 52, 57, 61, 66],
    variants: [
      { id: "nvidia:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "NVDAx", mint: "fixture-nvdax", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "nvidia:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "NVDAon", mint: "fixture-nvdaon", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
    ],
  },
  {
    assetId: "tesla",
    ticker: "TSLA",
    name: "Tesla",
    price: 248.15,
    change24h: -2.18,
    sparkline: [62, 60, 58, 57, 59, 55, 51, 52, 50, 47, 49, 45],
    variants: [
      { id: "tesla:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "tesla:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "TSLAon", mint: "KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
    ],
  },
  {
    assetId: "microsoft",
    ticker: "MSFT",
    name: "Microsoft",
    price: 459.2,
    change24h: 0.67,
    sparkline: [50, 51, 50, 52, 53, 54, 53, 56, 55, 57, 58, 59],
    variants: [
      { id: "microsoft:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "MSFTx", mint: "fixture-msftx", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "microsoft:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "MSFTon", mint: "fixture-msfton", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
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
