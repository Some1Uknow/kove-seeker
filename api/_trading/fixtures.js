export const fixtureStocks = [
  {
    assetId: "apple", ticker: "AAPL", name: "Apple", price: 309.255, change24h: 1.24,
    sparkline: [44, 46, 45, 48, 50, 49, 53, 55, 57, 56, 60, 62],
    variants: [
      { id: "apple:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "AAPLx", mint: "fixture-aaplx", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
      { id: "apple:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "AAPLon", mint: "fixture-aaplon", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
    ],
  },
  {
    assetId: "nvidia", ticker: "NVDA", name: "Nvidia", price: 219.32, change24h: 3.41,
    sparkline: [31, 34, 37, 35, 39, 44, 48, 47, 52, 57, 61, 66],
    variants: [
      { id: "nvidia:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "NVDAx", mint: "fixture-nvdax", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "nvidia:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "NVDAon", mint: "fixture-nvdaon", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
    ],
  },
  {
    assetId: "tesla", ticker: "TSLA", name: "Tesla", price: 322.335, change24h: -2.18,
    sparkline: [62, 60, 58, 57, 59, 55, 51, 52, 50, 47, 49, 45],
    variants: [
      { id: "tesla:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "TSLAx", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
      { id: "tesla:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "TSLAon", mint: "KeGv7bsfR4MheC1CkmnAVceoApjrkvBhHYjWb67ondo", decimals: 8, multiplier: "1", tokenProgram: "token-2022", stockVariantTier: "cash_redeemable" },
    ],
  },
  {
    assetId: "microsoft", ticker: "MSFT", name: "Microsoft", price: 488.06, change24h: 0.67,
    sparkline: [50, 51, 50, 52, 53, 54, 53, 56, 55, 57, 58, 59],
    variants: [
      { id: "microsoft:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "MSFTx", mint: "fixture-msftx", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "microsoft:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "MSFTon", mint: "fixture-msfton", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
    ],
  },
  {
    assetId: "meta", ticker: "META", name: "Meta", price: 612.44, change24h: 1.93,
    sparkline: [40, 41, 44, 43, 46, 48, 47, 51, 54, 53, 56, 58],
    variants: [
      { id: "meta:xstock", issuer: "xstocks", issuerLabel: "xStocks", symbol: "METAx", mint: "fixture-metax", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
      { id: "meta:ondo", issuer: "ondo", issuerLabel: "Ondo", symbol: "METAon", mint: "fixture-metaon", decimals: 8, multiplier: "1", tokenProgram: "token-2022" },
    ],
  },
]

import { venueRegistry } from "./venues.js"
import { getFeeBps, estimatedFeeUsd } from "./fees.js"

function venueRouteLabel(adapter) {
  if (adapter.adapterKind === "direct") return `${adapter.label} direct pool`
  if (adapter.adapterKind === "venue_isolated") return `${adapter.label} venue-isolated route`
  return `${adapter.label} best route`
}

function fixtureVenues() {
  return venueRegistry.list().map((adapter) => ({
    venue: adapter.key,
    venueLabel: adapter.label,
    factor: adapter.fixtureFactor,
    adapterKind: adapter.adapterKind,
    routeLabel: venueRouteLabel(adapter),
  }))
}

export function fixtureQuoteCandidates(stock, inputAmountUsdc) {
  const input = Number(inputAmountUsdc)
  const expiresAt = new Date(Date.now() + 10_000).toISOString()
  const venues = fixtureVenues()
  return stock.variants.flatMap((variant, variantIndex) => venues.map((route, routeIndex) => {
    const scaledOutput = (input / stock.price) * route.factor * (variantIndex === 0 ? 1 : 0.998)
    return {
      id: `${variant.id}:${route.venue}`,
      assetId: stock.assetId,
      variantId: variant.id,
      issuer: variant.issuer,
      issuerLabel: variant.issuerLabel,
      symbol: variant.symbol,
      outputMint: variant.mint,
      venue: route.venue,
      venueLabel: route.venueLabel,
      routeLabel: route.routeLabel,
      adapterKind: route.adapterKind,
      inputAmountRaw: String(Math.round(input * 1_000_000)),
      outputAmountRaw: String(Math.floor(scaledOutput * 10 ** variant.decimals)),
      scaledOutput: scaledOutput.toFixed(8),
      effectivePriceUsd: (input / scaledOutput).toFixed(6),
      minOutputRaw: String(Math.floor(scaledOutput * 0.995 * 10 ** variant.decimals)),
      priceImpactBps: 8 + routeIndex * 4 + variantIndex * 2,
      estimatedNetworkFeeUsd: "0.0012",
      feeBps: getFeeBps(),
      estimatedKoveFeeUsd: Number(estimatedFeeUsd(input, getFeeBps()).toFixed(6)),
      expiresAt,
      executable: true,
    }
  })).sort((a, b) => Number(a.effectivePriceUsd) - Number(b.effectivePriceUsd))
}
