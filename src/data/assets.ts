export type AssetCategory = "stocks" | "metals" | "yield" | "realestate" | "bonds"

export type Asset = {
  category: AssetCategory
  symbol: string
  name: string
  description: string
  price: number
  change: number
  volume?: string
  tvl?: string
  apy?: number
  backing?: string
  kyc?: boolean
  logoUrl: string
  accent: string
  sparkline: number[]
  slug: string
  providers?: AssetProvider[]
  chartSource?: {
    type: "coingecko"
    id: string
  }
}

export type AssetProvider = {
  symbol: string
  name: string
  logoUrl: string
  priceOffsetBps?: number
}

export type Holding = {
  category: string
  symbol: string
  name: string
  qty: number
  avgCost: number
  currentPrice: number
  logoUrl: string
}

const stockLogoUrls: Record<string, string> = {
  "apple.com": "https://upload.wikimedia.org/wikipedia/commons/f/fa/Apple_logo_black.svg",
  "nvidia.com": "https://upload.wikimedia.org/wikipedia/sco/2/21/Nvidia_logo.svg",
  "tesla.com": "https://upload.wikimedia.org/wikipedia/commons/b/bb/Tesla_T_symbol.svg",
  "microsoft.com": "https://upload.wikimedia.org/wikipedia/commons/4/44/Microsoft_logo.svg",
  "meta.com": "https://upload.wikimedia.org/wikipedia/commons/a/ab/Meta-Logo.png",
  "coinbase.com": "https://upload.wikimedia.org/wikipedia/commons/1/1a/Coinbase.svg",
}

const stockLogo = (domain: string) => {
  const knownLogo = stockLogoUrls[domain]
  if (knownLogo) return knownLogo

  const logo = { label: domain.slice(0, 1).toUpperCase(), bg: "#1a1917", fg: "#ffffff" }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${logo.bg}"/><text x="32" y="39" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" fill="${logo.fg}">${logo.label}</text></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export const categories: Array<{ id: AssetCategory | "portfolio"; label: string }> = [
  { id: "stocks", label: "Stocks" },
  { id: "metals", label: "Metals" },
  { id: "yield", label: "Yield" },
  { id: "realestate", label: "Real estate" },
  { id: "bonds", label: "Bonds" },
  { id: "portfolio", label: "Portfolio" },
]

export const USDC_LOGO_URL = "https://assets.coingecko.com/coins/images/6319/large/usdc.png"
export const APPLE_LOGO_URL = stockLogo("apple.com")
export const XSTOCKS_LOGO_URL = "https://pbs.twimg.com/profile_images/1924429945050120192/vytRzPuU_400x400.jpg"
export const ONDO_LOGO_URL = "https://assets.coingecko.com/coins/images/26580/large/ONDO.png"
export const PAXG_LOGO_URL = "https://assets.coingecko.com/coins/images/9519/large/paxgold.png"
export const SYRUP_USDC_LOGO_URL = "https://assets.coingecko.com/coins/images/33669/large/sUSDe-Symbol-Color.png"
export const PARCL_LOGO_URL = "https://cdn-icons-png.flaticon.com/512/1787/1787109.png"

export const dexProviders = [
  {
    id: "raydium",
    name: "Raydium",
    logoUrl: "https://assets.coingecko.com/coins/images/13928/large/PSigc4ie_400x400.jpg",
  },
  {
    id: "orca",
    name: "Orca",
    logoUrl: "https://assets.coingecko.com/coins/images/17547/large/Orca_Logo.png",
  },
  {
    id: "meteora",
    name: "Meteora",
    logoUrl: "https://assets.coingecko.com/markets/images/1520/large/meteora.jpeg?1710908196",
  },
]

export const categoryCopy: Record<AssetCategory, { title: string; subtitle: string }> = {
  stocks: {
    title: "Stocks",
    subtitle: "Tokenized US equities, ETFs, and crypto-native public companies.",
  },
  metals: {
    title: "Metals",
    subtitle: "Physically backed gold instruments with audited custody.",
  },
  yield: {
    title: "Yield",
    subtitle: "Permissionless yield-bearing assets and on-chain credit markets.",
  },
  realestate: {
    title: "Real estate",
    subtitle: "City-level property exposure through liquid on-chain markets.",
  },
  bonds: {
    title: "Bonds",
    subtitle: "Tokenized Treasury and bond instruments with transparent yield.",
  },
}

export const assets: Asset[] = [
  {
    category: "stocks",
    symbol: "AAPLx",
    name: "Apple",
    description: "xStocks tokenized Apple exposure with 24/7 secondary liquidity.",
    price: 214.38,
    change: 1.24,
    volume: "$8.2M",
    logoUrl: stockLogo("apple.com"),
    accent: "#111111",
    sparkline: [44, 46, 45, 48, 50, 49, 53, 55, 57, 56, 60, 62],
    slug: "apple",
    providers: [{ symbol: "AAPLx", name: "xStocks Apple", logoUrl: stockLogo("apple.com") }],
  },
  {
    category: "stocks",
    symbol: "NVDAx",
    name: "Nvidia",
    description: "Tokenized Nvidia exposure routed across Solana liquidity venues.",
    price: 131.72,
    change: 3.41,
    volume: "$12.1M",
    logoUrl: stockLogo("nvidia.com"),
    accent: "#76b900",
    sparkline: [31, 34, 37, 35, 39, 44, 48, 47, 52, 57, 61, 66],
    slug: "nvidia",
    providers: [{ symbol: "NVDAx", name: "xStocks Nvidia", logoUrl: stockLogo("nvidia.com") }],
  },
  {
    category: "stocks",
    symbol: "TSLAx",
    name: "Tesla",
    description: "Tesla synthetic equity exposure with continuous DEX routing.",
    price: 248.15,
    change: -2.18,
    volume: "$6.4M",
    logoUrl: stockLogo("tesla.com"),
    accent: "#cc0000",
    sparkline: [62, 60, 58, 57, 59, 55, 51, 52, 50, 47, 49, 45],
    slug: "tesla",
    providers: [{ symbol: "TSLAx", name: "xStocks Tesla", logoUrl: stockLogo("tesla.com") }],
  },
  {
    category: "stocks",
    symbol: "MSFTx",
    name: "Microsoft",
    description: "Tokenized Microsoft exposure for round-the-clock portfolio access.",
    price: 459.2,
    change: 0.67,
    volume: "$4.8M",
    logoUrl: stockLogo("microsoft.com"),
    accent: "#00a4ef",
    sparkline: [50, 51, 50, 52, 53, 54, 53, 56, 55, 57, 58, 59],
    slug: "microsoft",
    providers: [{ symbol: "MSFTx", name: "xStocks Microsoft", logoUrl: stockLogo("microsoft.com") }],
  },
  {
    category: "stocks",
    symbol: "METAx",
    name: "Meta",
    description: "Meta stock exposure with aggregated on-chain provider quotes.",
    price: 612.44,
    change: 1.93,
    volume: "$5.2M",
    logoUrl: stockLogo("meta.com"),
    accent: "#0866ff",
    sparkline: [40, 41, 44, 43, 46, 48, 47, 51, 54, 53, 56, 58],
    slug: "meta",
    providers: [{ symbol: "METAx", name: "xStocks Meta", logoUrl: stockLogo("meta.com") }],
  },
  {
    category: "stocks",
    symbol: "COINx",
    name: "Coinbase",
    description: "Tokenized Coinbase exposure for crypto-native portfolios.",
    price: 388.5,
    change: -0.88,
    volume: "$3.3M",
    logoUrl: stockLogo("coinbase.com"),
    accent: "#0052ff",
    sparkline: [59, 57, 55, 56, 54, 53, 51, 52, 49, 50, 48, 47],
    slug: "coinbase",
    providers: [{ symbol: "COINx", name: "xStocks Coinbase", logoUrl: stockLogo("coinbase.com") }],
  },
  {
    category: "metals",
    symbol: "GOLD",
    name: "Gold",
    description: "Curated tokenized gold exposure routed through PAXG, XAUT, and XAUm.",
    price: 3284.5,
    change: 0.82,
    volume: "$1.8M",
    backing: "Physical gold, Brink's London vaults",
    logoUrl: "https://upload.wikimedia.org/wikipedia/commons/6/69/Gold_nugget_%28Australia%29_4_%2816848647509%29.jpg",
    accent: "#c9a227",
    sparkline: [55, 56, 57, 56, 58, 59, 61, 60, 62, 64, 63, 65],
    slug: "gold",
    chartSource: { type: "coingecko", id: "pax-gold" },
    providers: [
      { symbol: "PAXG", name: "Pax Gold", logoUrl: "https://assets.coingecko.com/coins/images/9519/large/paxgold.png" },
      { symbol: "XAUT", name: "Tether Gold", logoUrl: "https://assets.coingecko.com/coins/images/10481/large/Tether_Gold.png", priceOffsetBps: 7 },
      { symbol: "XAUm", name: "Matrixdock Gold", logoUrl: "https://assets.coingecko.com/coins/images/35318/large/matrixdock.png", priceOffsetBps: 10 },
    ],
  },
  {
    category: "yield",
    symbol: "syrupUSDC",
    name: "USDC Yield",
    description: "Maple Finance private credit yield token for USDC depositors.",
    price: 1.035,
    change: 0.08,
    apy: 8.4,
    tvl: "$420M",
    logoUrl: SYRUP_USDC_LOGO_URL,
    accent: "#7a4bff",
    sparkline: [43, 45, 45, 46, 47, 48, 49, 49, 50, 51, 52, 53],
    slug: "usdc-yield",
    chartSource: { type: "coingecko", id: "usd-coin" },
    providers: [
      { symbol: "syrupUSDC", name: "Maple syrupUSDC", logoUrl: SYRUP_USDC_LOGO_URL },
      { symbol: "sUSDe", name: "Ethena sUSDe", logoUrl: "https://assets.coingecko.com/coins/images/33669/large/sUSDe-Symbol-Color.png" },
    ],
  },
  {
    category: "yield",
    symbol: "USDY",
    name: "Treasury Note Yield",
    description: "Tokenized note secured by short-term US Treasuries and bank deposits.",
    price: 1.074,
    change: 0.04,
    apy: 4.7,
    tvl: "$380M",
    kyc: true,
    logoUrl: "https://assets.coingecko.com/coins/images/31700/large/usdy.png",
    accent: "#124c2f",
    sparkline: [45, 46, 47, 47, 48, 48, 49, 50, 50, 51, 52, 52],
    slug: "treasury-note-yield",
    providers: [{ symbol: "USDY", name: "Ondo USDY", logoUrl: "https://assets.coingecko.com/coins/images/31700/large/usdy.png" }],
  },
  {
    category: "realestate",
    symbol: "NYC",
    name: "NYC Housing",
    description: "Manhattan, Brooklyn, and Queens residential property market exposure.",
    price: 1204,
    change: 2.3,
    volume: "$4.2M",
    logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787109.png",
    accent: "#6d5741",
    sparkline: [42, 44, 46, 45, 48, 49, 52, 51, 54, 56, 58, 60],
    slug: "nyc-housing",
    providers: [{ symbol: "NYC-PERP", name: "Parcl NYC Market", logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787109.png" }],
  },
  {
    category: "realestate",
    symbol: "LA",
    name: "LA Housing",
    description: "LA County metro real estate index with long and short market access.",
    price: 874,
    change: -0.8,
    volume: "$2.1M",
    logoUrl: "https://cdn-icons-png.flaticon.com/512/619/619153.png",
    accent: "#a85f2a",
    sparkline: [56, 55, 54, 55, 53, 52, 51, 52, 50, 49, 50, 48],
    slug: "la-housing",
    providers: [{ symbol: "LA-PERP", name: "Parcl LA Market", logoUrl: "https://cdn-icons-png.flaticon.com/512/619/619153.png" }],
  },
  {
    category: "realestate",
    symbol: "MIA",
    name: "Miami Housing",
    description: "Miami-Dade metro area price exposure through Parcl-style markets.",
    price: 692,
    change: 4.1,
    volume: "$1.8M",
    logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787077.png",
    accent: "#0f766e",
    sparkline: [37, 39, 42, 41, 45, 47, 51, 50, 55, 58, 61, 65],
    slug: "miami-housing",
    providers: [{ symbol: "MIA-PERP", name: "Parcl Miami Market", logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787077.png" }],
  },
  {
    category: "realestate",
    symbol: "SF",
    name: "SF Housing",
    description: "Bay Area property market exposure using city-level price feeds.",
    price: 1102,
    change: -1.2,
    volume: "$1.3M",
    logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787095.png",
    accent: "#b45309",
    sparkline: [61, 59, 58, 56, 57, 55, 53, 54, 52, 51, 49, 48],
    slug: "sf-housing",
    providers: [{ symbol: "SF-PERP", name: "Parcl SF Market", logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787095.png" }],
  },
  {
    category: "bonds",
    symbol: "UST",
    name: "US Treasuries",
    description: "Curated short-term US Treasury exposure through tokenized bond providers.",
    price: 109.82,
    change: 0.03,
    apy: 5.1,
    tvl: "$290M",
    kyc: true,
    logoUrl: "https://upload.wikimedia.org/wikipedia/commons/4/4c/Seal_of_the_United_States_Department_of_the_Treasury.svg",
    accent: "#0f5132",
    sparkline: [47, 48, 48, 49, 50, 50, 51, 51, 52, 53, 53, 54],
    slug: "us-treasuries",
    providers: [
      { symbol: "OUSG", name: "Ondo OUSG", logoUrl: "https://assets.coingecko.com/coins/images/26580/large/ONDO.png" },
      { symbol: "bIB01", name: "Backed IB01", logoUrl: "https://assets.coingecko.com/coins/images/31880/large/backed.png", priceOffsetBps: 4 },
    ],
  },
]

export const holdings: Holding[] = [
  {
    category: "Stocks",
    symbol: "NVDAx",
    name: "Nvidia Corp",
    qty: 4.2,
    avgCost: 118.4,
    currentPrice: 131.72,
    logoUrl: stockLogo("nvidia.com"),
  },
  {
    category: "Stocks",
    symbol: "AAPLx",
    name: "Apple Inc",
    qty: 3,
    avgCost: 198.1,
    currentPrice: 214.38,
    logoUrl: stockLogo("apple.com"),
  },
  {
    category: "Metals",
    symbol: "PAXG",
    name: "Pax Gold",
    qty: 0.15,
    avgCost: 3100,
    currentPrice: 3284.5,
    logoUrl: "https://assets.coingecko.com/coins/images/9519/large/paxgold.png",
  },
  {
    category: "Yield",
    symbol: "syrupUSDC",
    name: "syrupUSDC",
    qty: 500,
    avgCost: 1,
    currentPrice: 1.035,
    logoUrl: SYRUP_USDC_LOGO_URL,
  },
  {
    category: "Real Estate",
    symbol: "NYC",
    name: "NYC Real Estate",
    qty: 200,
    avgCost: 1,
    currentPrice: 1.023,
    logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787109.png",
  },
]

export function getAssetsByCategory(category: AssetCategory) {
  return assets.filter((asset) => asset.category === category)
}

export function getAsset(category: string | undefined, symbol: string | undefined) {
  return assets.find(
    (asset) =>
      asset.category === category &&
      asset.slug.toLowerCase() === String(symbol ?? "").toLowerCase(),
  )
}

export function fmt(n: number, dec = 2) {
  return Number(n).toLocaleString("en-US", {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  })
}
