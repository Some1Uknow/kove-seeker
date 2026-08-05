import { useEffect, useMemo, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { AreaSeries, createChart, type IChartApi } from "lightweight-charts"
import {
  Link,
  Navigate,
  Route,
  Routes,
  useParams,
} from "react-router-dom"
import { BrowserRouter } from "react-router-dom"
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronRight,
  LockKeyhole,
  Search,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Marquee } from "@/components/ui/marquee"
import koveWordmark from "@/assets/kove-wordmark.png"
import {
  type Asset,
  type AssetCategory,
  assets,
  categories,
  categoryCopy,
  dexProviders,
  fmt,
  getAsset,
  getAssetsByCategory,
  holdings,
  APPLE_LOGO_URL,
  ONDO_LOGO_URL,
  PARCL_LOGO_URL,
  PAXG_LOGO_URL,
  SYRUP_USDC_LOGO_URL,
  USDC_LOGO_URL,
  XSTOCKS_LOGO_URL,
} from "@/data/assets"

const routeFor = (asset: Asset) => `/assets/${asset.category}/${asset.slug}`

function ChangeLabel({ value, suffix = "%" }: { value: number; suffix?: string }) {
  const positive = value >= 0
  return (
    <span className={positive ? "text-positive" : "text-negative"}>
      {positive ? "+" : ""}
      {fmt(value)}
      {suffix}
    </span>
  )
}

function Sparkline({
  points,
  color = "#0a0a0a",
  className = "",
}: {
  points: number[]
  color?: string
  className?: string
}) {
  const path = useMemo(() => {
    const width = 180
    const height = 54
    const min = Math.min(...points)
    const max = Math.max(...points)
    const span = max - min || 1

    return points
      .map((point, index) => {
        const x = (index / (points.length - 1)) * width
        const y = height - ((point - min) / span) * (height - 10) - 5
        return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`
      })
      .join(" ")
  }, [points])

  return (
    <svg className={`sparkline ${className}`} viewBox="0 0 180 54" role="img" aria-label="Price chart">
      <path d={path} fill="none" stroke={color} strokeLinecap="round" strokeWidth="3" />
      <path d={`${path} L180 54 L0 54 Z`} fill={color} opacity="0.08" />
    </svg>
  )
}

function AppNav() {
  return (
    <header className="floating-nav">
      <Link to="/" className="brand" aria-label="kove home">
        <img src={koveWordmark} alt="kove" style={{ padding: "6px" }} />
      </Link>
      <div className="nav-placeholder"> </div>
      <div className="wallet-zone">
        <a href="https://x.com/kove_finance" target="_blank" rel="noreferrer" className="wallet-pill">
          @kove_finance
        </a>
      </div>
    </header>
  )
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-frame">
      <AppNav />
      {children}
    </div>
  )
}

function useWaitlistCount() {
  const [count, setCount] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false

    fetch("/api/waitlist-count")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("Count unavailable"))))
      .then((data: { count?: number }) => {
        if (!cancelled && typeof data.count === "number") setCount(data.count)
      })
      .catch(() => {
        if (!cancelled) setCount(null)
      })

    return () => {
      cancelled = true
    }
  }, [])

  return { count, setCount }
}

function WaitlistForm({
  source,
  count,
  setCount,
}: {
  source: string
  count: number | null
  setCount: React.Dispatch<React.SetStateAction<number | null>>
}) {
  const [email, setEmail] = useState("")
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle")
  const [message, setMessage] = useState("")

  async function submitWaitlist(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const honeypot = String(formData.get("company") ?? "")

    setStatus("submitting")
    setMessage("")

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, source, honeypot }),
      })
      const data = await response.json().catch(() => ({}))

      if (!response.ok || !data.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not join the waitlist")
      }

      if (typeof data.count === "number") setCount(data.count)
      setStatus("success")
      setMessage("You're on the Kove waitlist.")
    } catch (error) {
      setStatus("error")
      setMessage(error instanceof Error ? error.message : "Could not join the waitlist")
    }
  }

  return (
    <form className="waitlist-form" onSubmit={submitWaitlist}>
      <label className="waitlist-honeypot">
        Company
        <input name="company" tabIndex={-1} autoComplete="off" />
      </label>
      <input
        type="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder="you@example.com"
        aria-label="Email address"
        disabled={status === "submitting" || status === "success"}
        required
      />
      <button type="submit" disabled={status === "submitting" || status === "success"}>
        {status === "submitting" ? "Joining..." : status === "success" ? "Joined" : "Join waitlist"}
      </button>
      <span className={status === "error" ? "waitlist-message error" : "waitlist-message"}>
        {message || (count === null ? "Early access is opening soon." : `${count.toLocaleString()} people joined the waitlist.`)}
      </span>
    </form>
  )
}

function LandingPage() {
  const { count, setCount } = useWaitlistCount()

  return (
    <PageFrame>
      <main>
        <section className="hero-section">
          <motion.div
            className="hero-copy"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55 }}
          >
            <h1>
             Trade any RWA.
              <br />
              At Best Price. 
            </h1>
            <p>
              Kove finds the best issuer and the best DEX for every RWA trade.
            </p>
            <div className="hero-actions">
              <WaitlistForm source="hero" count={count} setCount={setCount} />
            </div>
          </motion.div>

          <motion.div
            className="hero-phone-wrap"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.15 }}
          >
            <HeroPhone />
          </motion.div>
        </section>

        <section className="market-tape">
          <Marquee pauseOnHover repeat={3} className="[--duration:24s]">
            {assets.slice(0, 12).map((asset) => (
              <div key={asset.symbol} className="ticker-chip">
                <img src={asset.logoUrl} alt="" />
                <span>{asset.symbol}</span>
                <ChangeLabel value={asset.change} />
              </div>
            ))}
          </Marquee>
        </section>

        <RoutingEngineSection />

        <AnyRwaSection />

        <section className="content-section">
          <div className="section-heading">
            <div>
              <h2>What you can buy</h2>
              <p>Kove brings tokenized markets into one clean RWA desk.</p>
            </div>
            <a href="https://x.com/kove_finance" target="_blank" rel="noreferrer" className="secondary-link">
              Follow Kove on X <ArrowRight size={15} />
            </a>
          </div>
          <div className="category-grid">
            {(categories.filter((item) => item.id !== "portfolio") as Array<{
              id: AssetCategory
              label: string
            }>).map((category) => (
              <div key={category.id} className="category-card">
                <span className="category-logo">
                  <img src={categoryVisuals[category.id].logoUrl} alt={categoryVisuals[category.id].label} />
                </span>
                <strong>{category.label}</strong>
                <span>{categoryCopy[category.id].subtitle}</span>
                <em className="coming-soon">Coming soon</em>
              </div>
            ))}
          </div>
        </section>

        <AppPreviewsSection />

        <WaitlistSection count={count} setCount={setCount} />
      </main>
      <LandingFooter />
    </PageFrame>
  )
}

const categoryVisuals: Record<AssetCategory, { logoUrl: string; label: string }> = {
  stocks: { logoUrl: APPLE_LOGO_URL, label: "Apple stock token" },
  metals: { logoUrl: PAXG_LOGO_URL, label: "Pax Gold token" },
  yield: { logoUrl: SYRUP_USDC_LOGO_URL, label: "Maple yield token" },
  realestate: { logoUrl: PARCL_LOGO_URL, label: "Real estate market token" },
  bonds: { logoUrl: ONDO_LOGO_URL, label: "Ondo bond token" },
}

function IllustrativeNote({ children = "Illustrative preview — not live prices" }: { children?: React.ReactNode }) {
  return <p className="illustrative-note">{children}</p>
}

function PhoneShell({
  children,
  className = "",
  title = "kove",
  activeTab = "home",
}: {
  children: React.ReactNode
  className?: string
  title?: string
  activeTab?: "home" | "swap" | "portfolio"
}) {
  return (
    <div className={`phone-frame ${className}`} aria-label={`${title} mobile app preview`}>
      <div className="phone-screen">
        <div className="phone-status-bar" aria-hidden="true">
          <span>9:41</span>
          <span className="phone-island" />
          <span className="phone-system-icons">
            <i className="signal-bars"><b /><b /><b /></i>
            <i className="wifi-glyph" />
            <i className="battery-glyph" />
          </span>
        </div>
        <div className="phone-app-top">
          <div>
            <img className="phone-wordmark" src={koveWordmark} alt={title} />
          </div>
          <div className="phone-avatar" aria-hidden="true">👤</div>
        </div>
        <div className="phone-app-body">{children}</div>
        <div className="phone-bottom-nav" aria-hidden="true">
          <span className={activeTab === "home" ? "active" : ""}>Home</span>
          <span className={activeTab === "swap" ? "active" : ""}>Swap</span>
          <span className={activeTab === "portfolio" ? "active" : ""}>Portfolio</span>
        </div>
        <div className="phone-home-indicator" aria-hidden="true" />
      </div>
    </div>
  )
}

function HeroPhone() {
  return (
    <>
      <PhoneShell className="hero-phone" title="kove">
      <div className="hero-app-heading">
        <span>2 issuers · 3 DEXs compared</span>
        <strong>Best price for AAPLx</strong>
      </div>

      <div className="app-swap-panel">
        <div className="app-token-card">
          <div>
            <span>You pay</span>
            <strong>500.00</strong>
            <small>Balance 2,840.42 USDC</small>
          </div>
          <em><img src={USDC_LOGO_URL} alt="" /> USDC</em>
        </div>

        <div className="app-swap-control"><ArrowDown size={16} /></div>

        <div className="app-token-card receive">
          <div>
            <span>You receive</span>
            <strong>2.3321</strong>
            <small>Apple xStock via Backed</small>
          </div>
          <em><img src={APPLE_LOGO_URL} alt="" /> AAPLx</em>
        </div>
      </div>

      <div className="phone-route-card">
        <div className="phone-route-title">
          <span>Best route</span>
          <strong>Issuer + DEX optimized</strong>
        </div>
        <div className="phone-route-row selected">
          <span><img src={XSTOCKS_LOGO_URL} alt="" /> xStocks</span>
          <strong>$214.38</strong>
        </div>
        <div className="phone-route-row">
          <span><img src={dexProviders[0].logoUrl} alt="" /> Raydium</span>
          <strong>0.15% fee</strong>
        </div>
      </div>

      <button type="button" className="phone-swap-button" disabled title="Preview — live trading opens with the beta launch">
        Swap now
      </button>
      </PhoneShell>
      <IllustrativeNote />
    </>
  )
}

function RoutingEngineSection() {
  const issuerRoutes = [
    { name: "xStocks AAPLx", logoUrl: XSTOCKS_LOGO_URL, price: "$214.38", detail: "Backed token", selected: true },
    { name: "Ondo AAPL", logoUrl: ONDO_LOGO_URL, price: "$214.52", detail: "Issuer quote", selected: false },
  ]
  const dexRoutes = dexProviders.map((provider, index) => ({
    ...provider,
    price: ["$214.38", "$214.51", "$214.64"][index],
    detail: index === 0 ? "Best execution" : `+${fmt(index * 0.06)}%`,
    selected: index === 0,
  }))

  return (
    <section className="routing-section">
      <div className="routing-heading">
        <h2>Two layers of routing. One better price.</h2>
        <p>Most aggregators find the best DEX. Kove finds the best issuer first, then the best DEX.</p>
      </div>
      <div className="routing-flow">
        <div className="route-node route-start">
          <img src={APPLE_LOGO_URL} alt="" />
          <span>You want</span>
          <strong>Apple stock</strong>
          <small>AAPL exposure on Solana</small>
        </div>
        <div className="route-arrow" aria-hidden="true">→</div>
        <div className="issuer-stack">
          {issuerRoutes.map((route) => (
            <div className={route.selected ? "route-node winner branded-route" : "route-node branded-route"} key={route.name}>
              <img src={route.logoUrl} alt="" />
              <div>
                <span>{route.detail}</span>
                <strong>{route.name}</strong>
              </div>
              <b>{route.price}</b>
              {route.selected ? <em>best</em> : null}
            </div>
          ))}
          <div className="vs-divider">vs</div>
        </div>
        <div className="route-arrow" aria-hidden="true">→</div>
        <div className="dex-stack">
          {dexRoutes.map((route) => (
            <div className={route.selected ? "route-node winner branded-route" : "route-node branded-route"} key={route.id}>
              <img src={route.logoUrl} alt="" />
              <div>
                <span>{route.detail}</span>
                <strong>{route.name}</strong>
              </div>
              <b>{route.price}</b>
              {route.selected ? <em>best</em> : null}
            </div>
          ))}
        </div>
      </div>
      <p className="route-note">Kove picks xStocks, routes through Raydium. You save $0.14 on this trade.</p>
      <IllustrativeNote>Illustrative demo prices — not live quotes</IllustrativeNote>
    </section>
  )
}

function AnyRwaSection() {
  const examples = [
    { from: "AAPLx", to: "PAXG", label: "Equity to gold", fromLogo: APPLE_LOGO_URL, toLogo: PAXG_LOGO_URL },
    { from: "NYC", to: "syrupUSDC", label: "Real estate to yield", fromLogo: PARCL_LOGO_URL, toLogo: SYRUP_USDC_LOGO_URL },
    { from: "PAXG", to: "NVDAx", label: "Gold to tech", fromLogo: PAXG_LOGO_URL, toLogo: assets[1].logoUrl },
  ]
  return (
    <section className="any-rwa-section">
      <div className="rwa-copy">
        <h2>For the first time. Cheapest cross-asset swaps.</h2>
        <p>
          Rotate from Apple stock into gold. Move Miami real estate into Treasury bonds. No USDC round-trip visible to you.
          One swap, one fee, under a second.
        </p>
        <div className="rwa-example-list">
          {examples.map((example) => (
            <div className="rwa-example-card" key={`${example.from}-${example.to}`}>
              <strong>
                <img src={example.fromLogo} alt="" />
                <span>{example.from}</span>
                <em>→</em>
                <img src={example.toLogo} alt="" />
                <span>{example.to}</span>
              </strong>
              <small>{example.label}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="rwa-swap-terminal">
        <div className="rwa-terminal-top">
          <span>MultiSwap</span>
          <strong>Direct RWA route</strong>
        </div>
        <div className="rwa-swap-box">
          <span>From</span>
          <div>
            <strong>3.00</strong>
            <em><img src={APPLE_LOGO_URL} alt="" /> AAPLx</em>
          </div>
          <small>$643.14 available</small>
        </div>
        <button className="rwa-direction" type="button" aria-label="Swap direction" disabled title="Preview terminal">
          <ArrowDown size={16} />
        </button>
        <div className="rwa-swap-box">
          <span>To</span>
          <div>
            <strong>0.1954</strong>
            <em><img src={PAXG_LOGO_URL} alt="" /> PAXG</em>
          </div>
          <small>Routed through USDC internally</small>
        </div>
        <div className="rwa-route-strip">
          <img src={XSTOCKS_LOGO_URL} alt="" />
          <span>xStocks</span>
          <i />
          <img src={dexProviders[0].logoUrl} alt="" />
          <span>Raydium</span>
          <i />
          <img src={PAXG_LOGO_URL} alt="" />
          <span>PAXG</span>
        </div>
        <button className="rwa-swap-submit" type="button" disabled title="Preview — live trading opens with the beta launch">Swap AAPLx to PAXG</button>
      </div>
      <IllustrativeNote>Illustrative demo terminal — not live prices</IllustrativeNote>
    </section>
  )
}

function AppPreviewsSection() {
  return (
    <section className="app-previews-section">
      <h2>Best RWA trading experience. <br/>Optimized for maximum savings and profitability.</h2>
      <p style={{ fontSize: 15, color: "#5C5A54", marginTop: 8, marginBottom: 0 }}>
        Best price routing on every swap. Across every issuer. Across every DEX.
      </p>
      <div className="mini-phone-grid">
        <MiniPhone type="browse" label="Best price, guaranteed" />
        <MiniPhone type="swap" label="Cheapest cross-asset swaps" />
        <MiniPhone type="portfolio" label="Your RWAs, one view" />
      </div>
      <IllustrativeNote>Phone screens are illustrative demo data</IllustrativeNote>
    </section>
  )
}

function MiniPhone({ type, label }: { type: "browse" | "swap" | "portfolio"; label: string }) {
  const activeTab = type === "browse" ? "home" : type

  return (
    <div className="mini-phone-item">
      <PhoneShell className="mini-phone" title="kove" activeTab={activeTab}>
        {type === "browse" ? <BrowseScreen /> : null}
        {type === "swap" ? <MiniSwapScreen /> : null}
        {type === "portfolio" ? <PortfolioScreen /> : null}
      </PhoneShell>
      <strong>{label}</strong>
    </div>
  )
}

function BrowseScreen() {
  const rows = assets.slice(0, 4)

  return (
    <>
      <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
        {["All", "Stocks", "Metals"].map((filter) => (
          <span
            key={filter}
            style={{
              fontSize: 9,
              borderRadius: 20,
              padding: "2px 8px",
              background: filter === "All" ? "#1A1917" : "transparent",
              color: filter === "All" ? "#FFFFFF" : "#5C5A54",
              border: filter === "All" ? "1px solid #1A1917" : "1px solid #D8D4CA",
            }}
          >
            {filter}
          </span>
        ))}
      </div>
      {rows.map((asset, index) => (
        <div className="mini-asset-row" key={asset.symbol}>
          <img src={asset.logoUrl} alt="" />
          <div>
            <strong>
              {index === 0 ? (
                <span
                  aria-hidden="true"
                  style={{
                    display: "inline-block",
                    width: 5,
                    height: 5,
                    borderRadius: 999,
                    background: "#3B6D11",
                    marginRight: 4,
                    verticalAlign: "middle",
                  }}
                />
              ) : null}
              {asset.symbol}
            </strong>
            <span>{asset.name}</span>
          </div>
          <div>
            <strong>${fmt(asset.price, 2)}</strong>
            <em className={asset.change >= 0 ? "up" : "down"}>
              {asset.change >= 0 ? "+" : ""}{fmt(asset.change, 1)}%
            </em>
          </div>
        </div>
      ))}
    </>
  )
}

function MiniSwapScreen() {
  return (
    <div className="mini-swap-screen-inner">
      <div className="mini-token-box">
        <span>From</span>
        <div><strong>3.00</strong><em><img src={APPLE_LOGO_URL} alt="" /> AAPLx</em></div>
      </div>
      <div
        className="mini-best-badge"
        style={{
          fontSize: 9,
          color: "#3B6D11",
          background: "#EAF3DE",
          borderRadius: 4,
          padding: "2px 6px",
          display: "block",
          margin: "3px 0",
          width: "fit-content",
        }}
      >
        ↓ Best issuer: xStocks · $0.14 cheaper
      </div>
      <div className="mini-swap-arrow"><ArrowDown size={13} /></div>
      <div className="mini-token-box">
        <span>To</span>
        <div><strong>0.1954</strong><em><img src={PAXG_LOGO_URL} alt="" /> PAXG</em></div>
      </div>
      <div
        className="mini-best-badge"
        style={{
          fontSize: 9,
          color: "#3B6D11",
          background: "#EAF3DE",
          borderRadius: 4,
          padding: "2px 6px",
          display: "block",
          margin: "3px 0",
          width: "fit-content",
        }}
      >
        ↓ Best DEX: Raydium
      </div>
      <button className="mini-swap-button" type="button" disabled title="Preview — live trading opens with the beta launch">Swap AAPLx → PAXG</button>
    </div>
  )
}

function PortfolioScreen() {
  return (
    <>
      <div className="mini-title">
        <strong>$24,812</strong>
        <span style={{ color: "#3B6D11", fontSize: 10 }}>+$2,104 · +9.3% all time</span>
      </div>
      <div className="mini-allocation"><span /><span /><span /></div>
      {[
        { symbol: "AAPLx", label: "42%", logoUrl: APPLE_LOGO_URL },
        { symbol: "PAXG", label: "34%", logoUrl: PAXG_LOGO_URL },
        { symbol: "syrupUSDC", label: "24%", logoUrl: SYRUP_USDC_LOGO_URL },
      ].map((holding) => (
        <div className="mini-holding" key={holding.symbol}>
          <img src={holding.logoUrl} alt="" />
          <strong>{holding.symbol}</strong>
          <span>{holding.label}</span>
        </div>
      ))}
    </>
  )
}

function WaitlistSection({
  count,
  setCount,
}: {
  count: number | null
  setCount: React.Dispatch<React.SetStateAction<number | null>>
}) {
  return (
    <section className="waitlist-section" id="waitlist">
      <h2>Be first on Kove.</h2>
      <p>Early access opening soon. Join the Kove waitlist.</p>
      <WaitlistForm source="footer" count={count} setCount={setCount} />
    </section>
  )
}

function LandingFooter() {
  return (
    <footer className="landing-footer">
      <img src={koveWordmark} alt="kove" />
      <span>© 2026 Kove · Best-price RWA routing on Solana</span>
      <nav aria-label="Footer links">
        <a href="https://x.com/kove_finance" target="_blank" rel="noreferrer">X · @kove_finance</a>
      </nav>
    </footer>
  )
}

export function CategoryPage() { // reserved for beta catalog launch
  const params = useParams()
  const category = (params.category ?? "stocks") as AssetCategory
  const categoryAssets = getAssetsByCategory(category)
  const [query, setQuery] = useState("")
  const [sort, setSort] = useState<"popular" | "price" | "change">("popular")
  const [swapAsset, setSwapAsset] = useState<Asset | null>(null)

  if (!categoryCopy[category]) return <Navigate to="/app/stocks" replace />

  const filtered = categoryAssets
    .filter((asset) => `${asset.symbol} ${asset.name}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => {
      if (sort === "price") return b.price - a.price
      if (sort === "change") return b.change - a.change
      return 0
    })

  return (
    <PageFrame>
      <main className="workspace">
        <section className="page-heading">
          <div>
            <span className="eyebrow">
              <Building2 size={14} /> Market shelf
            </span>
            <h1>{categoryCopy[category].title}</h1>
            <p>{categoryCopy[category].subtitle}</p>
          </div>
          <div className="search-box">
            <Search size={16} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search assets" />
          </div>
        </section>

        <div className="filter-row">
          {[
            ["popular", "Popular"],
            ["price", "Price"],
            ["change", "24h change"],
          ].map(([value, label]) => (
            <button
              key={value}
              className={sort === value ? "active" : ""}
              onClick={() => setSort(value as typeof sort)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>

        <div className={`asset-workbench ${swapAsset ? "has-swap" : ""}`}>
          <motion.div className="asset-grid" layout>
            {filtered.map((asset, index) => (
              <AssetCard key={asset.slug} asset={asset} index={index} onTrade={setSwapAsset} />
            ))}
          </motion.div>
          <SwapDrawer asset={swapAsset} onClose={() => setSwapAsset(null)} />
        </div>
      </main>
    </PageFrame>
  )
}

function AssetCard({
  asset,
  index,
  onTrade,
}: {
  asset: Asset
  index: number
  onTrade: (asset: Asset) => void
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: index * 0.025 }}
    >
      <div className="asset-card" onClick={() => onTrade(asset)} role="button" tabIndex={0}>
        <div className="compact-asset-main">
          <img src={asset.logoUrl} alt={`${asset.name} logo`} />
          <div>
            <strong>{asset.symbol}</strong>
            <span>{asset.name}</span>
          </div>
          {asset.kyc ? <em>KYC mint</em> : null}
          <Sparkline points={asset.sparkline} color={asset.accent} />
        </div>
        <div className="asset-metrics compact">
          <div>
            <span>{asset.apy ? "APY" : asset.category === "realestate" ? "Price/sqft" : "Price"}</span>
            <strong>{asset.apy ? `${asset.apy}%` : `$${fmt(asset.price, asset.price < 2 ? 3 : 2)}`}</strong>
          </div>
          <div>
            <span>{asset.tvl ? "TVL" : "24h"}</span>
            <strong>{asset.tvl ?? <ChangeLabel value={asset.change} />}</strong>
          </div>
          <button className="card-action primary" onClick={(event) => { event.stopPropagation(); onTrade(asset) }} type="button">
            Trade
          </button>
          <Link className="card-action" to={routeFor(asset)} onClick={(event) => event.stopPropagation()}>
            Info <ChevronRight size={13} />
          </Link>
        </div>
      </div>
    </motion.div>
  )
}

function generateChartData(asset: Asset, range: string) {
  const multiplier = range === "1D" ? 1 : range === "1W" ? 1.8 : range === "1M" ? 3 : 5
  const base = asset.price
  return asset.sparkline.concat(asset.sparkline).map((point, index) => {
    const drift = (point - asset.sparkline[0]) / 100
    const wave = Math.sin(index * 0.8) * 0.006 * multiplier
    return {
      time: `2026-06-${String(index + 1).padStart(2, "0")}`,
      value: Number((base * (1 + drift * 0.12 * multiplier + wave)).toFixed(asset.price < 2 ? 4 : 2)),
    }
  })
}

function RealAssetChart({ asset, range, onLive }: { asset: Asset; range: string; onLive?: (live: boolean) => void }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const liveRef = useRef(onLive)
  liveRef.current = onLive

  useEffect(() => {
    if (!ref.current) return

    const chart: IChartApi = createChart(ref.current, {
      autoSize: true,
      layout: {
        background: { color: "transparent" },
        textColor: "#66635c",
      },
      grid: {
        vertLines: { color: "rgba(230, 226, 218, 0.55)" },
        horzLines: { color: "rgba(230, 226, 218, 0.55)" },
      },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
      crosshair: { mode: 1 },
    })
    const series = chart.addSeries(AreaSeries, {
      lineColor: asset.change >= 0 ? "#0a0a0a" : "#e5484d",
      topColor: asset.change >= 0 ? "rgba(10, 10, 10, 0.12)" : "rgba(229, 72, 77, 0.14)",
      bottomColor: "rgba(255, 255, 255, 0)",
      lineWidth: 2,
    })
    series.setData(generateChartData(asset, range))
    chart.timeScale().fitContent()

    const days = range === "1D" ? 1 : range === "1W" ? 7 : range === "1M" ? 30 : 365
    const controller = new AbortController()
    if (asset.chartSource?.type === "coingecko") {
      fetch(
        `https://api.coingecko.com/api/v3/coins/${asset.chartSource.id}/market_chart?vs_currency=usd&days=${days}`,
        { signal: controller.signal },
      )
        .then((response) => {
          if (!response.ok) throw new Error("Chart API unavailable")
          return response.json() as Promise<{ prices?: Array<[number, number]> }>
        })
        .then((data) => {
          const prices = data.prices ?? []
          if (prices.length < 2) return
          series.setData(
            prices.map(([time, value]) => ({
              time: new Date(time).toISOString().slice(0, 10),
              value: Number(value.toFixed(asset.price < 2 ? 4 : 2)),
            })),
          )
          chart.timeScale().fitContent()
          liveRef.current?.(true)
        })
        .catch(() => {
          series.setData(generateChartData(asset, range))
          liveRef.current?.(false)
        })
    } else {
      liveRef.current?.(false)
    }

    return () => {
      controller.abort()
      chart.remove()
    }
  }, [asset, range])

  return <div className="real-chart" ref={ref} />
}

export function AssetDetailPage() { // reserved for beta catalog launch
  const params = useParams()
  const asset = getAsset(params.category, params.symbol)
  const [swapAsset, setSwapAsset] = useState<Asset | null>(null)
  const [range, setRange] = useState("1M")
  const [chartLive, setChartLive] = useState(false)

  if (!asset) return <Navigate to="/app/stocks" replace />

  return (
    <PageFrame>
      <main className="workspace">
        <Link to={`/app/${asset.category}`} className="back-link">
          <ArrowLeft size={15} /> Back to {categoryCopy[asset.category].title}
        </Link>

        <section className="detail-hero trade-header">
          <div className="detail-title">
            <img src={asset.logoUrl} alt={`${asset.name} logo`} />
            <div>
              <span className="eyebrow">Market</span>
              <h1>{asset.symbol}</h1>
              <p>{asset.name}</p>
            </div>
          </div>
          <div className="detail-price-stack">
            <strong>{asset.apy ? `${asset.apy}% APY` : `$${fmt(asset.price, asset.price < 2 ? 3 : 2)}`}</strong>
            <ChangeLabel value={asset.change} />
          </div>
          <Button onClick={() => setSwapAsset(asset)}>
            Trade {asset.symbol} <ArrowRight size={15} />
          </Button>
        </section>

        <section className="market-layout">
          <div className="detail-panel chart-panel">
            <div className="chart-toolbar">
              <div>
                <h2>{asset.symbol} chart</h2>
                <p>{chartLive ? "Live CoinGecko data" : "Indicative market chart — synthetic data"} · TradingView lightweight chart</p>
              </div>
              <div className="range-tabs">
                {["1D", "1W", "1M", "1Y"].map((item) => (
                  <button
                    key={item}
                    className={range === item ? "active" : ""}
                    onClick={() => setRange(item)}
                    type="button"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <RealAssetChart asset={asset} range={range} onLive={setChartLive} />
          </div>

          <aside className="detail-panel quote-panel">
            <h2>Trade quote</h2>
            <div className="quote-row">
              <span>Indicative price</span>
              <strong>{asset.apy ? `${asset.apy}% APY` : `$${fmt(asset.price, asset.price < 2 ? 3 : 2)}`}</strong>
            </div>
            <div className="quote-row">
              <span>24h</span>
              <strong>
                <ChangeLabel value={asset.change} />
              </strong>
            </div>
            <Button onClick={() => setSwapAsset(asset)} className="quote-trade">
              Trade
            </Button>
            <h2>Route comparison</h2>
            <ProviderRows asset={asset} />
          </aside>
        </section>

        <section className="detail-grid market-stats-grid">
          <div className="detail-panel">
            <h2>Market stats</h2>
            <div className="stat-pair">
              <span>Volume</span>
              <strong>{asset.volume ?? asset.tvl ?? "$840K"}</strong>
            </div>
            <div className="stat-pair">
              <span>Category</span>
              <strong>{categoryCopy[asset.category].title}</strong>
            </div>
          </div>
          <div className="detail-panel">
            <h2>Notes</h2>
            <p>{asset.backing ?? asset.description}</p>
            <div className="note-grid">
              <span>
                <ShieldCheck size={15} /> {asset.kyc ? "KYC required to mint" : "No KYC for secondary trading"}
              </span>
              <span>
                <Wallet size={15} /> Wallet-native settlement
              </span>
              <span>
                <LockKeyhole size={15} /> Non-custodial routing
              </span>
            </div>
          </div>
        </section>

        <SwapDrawer asset={swapAsset} onClose={() => setSwapAsset(null)} />
      </main>
    </PageFrame>
  )
}

function ProviderRows({ asset }: { asset: Asset }) {
  return (
    <div className="provider-list">
      {dexProviders.map((dex, index) => (
        <div key={dex.id} className={index === 0 ? "selected" : ""}>
          <span className="provider-name">
            <img src={dex.logoUrl} alt="" />
            {dex.name}
          </span>
          <strong>${fmt(asset.price * (1 + index * 0.0012), asset.price < 2 ? 3 : 2)}</strong>
          <em>{index === 0 ? "Best" : `+${fmt(index * 0.12)}%`}</em>
        </div>
      ))}
    </div>
  )
}

function SwapDrawer({ asset, onClose }: { asset: Asset | null; onClose: () => void }) {
  const [payAmount, setPayAmount] = useState("500")
  const [provider, setProvider] = useState("Raydium")
  const [state, setState] = useState<"idle" | "signing" | "done">("idle")
  const receiveAmount = asset ? Number(payAmount || 0) / asset.price : 0

  function handleSwap() {
    setState("signing")
    window.setTimeout(() => {
      setState("done")
      window.setTimeout(() => setState("idle"), 1800)
    }, 900)
  }

  return (
    <AnimatePresence>
      {asset ? (
        <motion.aside
          className="swap-drawer"
          initial={{ opacity: 0, x: 72 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 72 }}
          transition={{ type: "spring", stiffness: 340, damping: 32 }}
        >
            <button className="drawer-close" onClick={onClose} type="button" aria-label="Close swap panel">
              <X size={16} />
            </button>
            <div className="swap-asset">
              <img src={asset.logoUrl} alt="" />
              <div>
                <strong>{asset.symbol}</strong>
                <span>{asset.name}</span>
              </div>
            </div>
            <div className="swap-price">
              <strong>{asset.apy ? `${asset.apy}% APY` : `$${fmt(asset.price, asset.price < 2 ? 3 : 2)}`}</strong>
              <ChangeLabel value={asset.change} />
            </div>

            <label className="swap-box">
              <span>You pay</span>
              <div>
                <input value={payAmount} onChange={(event) => setPayAmount(event.target.value)} type="number" />
                <em className="token-pill"><img src={USDC_LOGO_URL} alt="" /> USDC</em>
              </div>
            </label>

            <ArrowDown className="swap-arrow" size={17} />

            <div className="swap-box">
              <span>You receive</span>
              <div>
                <strong>{fmt(receiveAmount, asset.price < 2 ? 2 : 4)}</strong>
                <em>{asset.providers?.[0]?.symbol ?? asset.symbol}</em>
              </div>
            </div>

            {asset.providers?.length ? (
              <div className="token-provider-list">
                <span>Asset providers</span>
                {asset.providers.map((provider, index) => (
                  <button key={provider.symbol} type="button" className={index === 0 ? "active" : ""}>
                    <img src={provider.logoUrl} alt="" />
                    <strong>{provider.symbol}</strong>
                    <small>{provider.name}</small>
                  </button>
                ))}
              </div>
            ) : null}

            <ProviderRows asset={asset} />
            <div className="provider-picks">
              {["Raydium", "Orca", "Meteora"].map((name) => (
                <button
                  key={name}
                  className={provider === name ? "active" : ""}
                  onClick={() => setProvider(name)}
                  type="button"
                >
                  {name}
                </button>
              ))}
            </div>

            <Button className="swap-submit" onClick={handleSwap} disabled={state === "signing"}>
              {state === "idle" ? `Buy ${asset.symbol}` : state === "signing" ? "Signing..." : "Done"}
            </Button>
            <p className="fee-note">0.15% fee · {provider} route · wallet-ready execution</p>
        </motion.aside>
      ) : null}
    </AnimatePresence>
  )
}

type MultiSwapAsset = {
  symbol: string
  name: string
  category: string
  price: number
  logoUrl: string
}

const multiSwapAssets: MultiSwapAsset[] = [
  { symbol: "AAPLx", name: "Apple", category: "Stocks", price: 214.38, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/f/fa/Apple_logo_black.svg" },
  { symbol: "NVDAx", name: "Nvidia", category: "Stocks", price: 131.72, logoUrl: "https://upload.wikimedia.org/wikipedia/sco/2/21/Nvidia_logo.svg" },
  { symbol: "TSLAx", name: "Tesla", category: "Stocks", price: 248.15, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/b/bb/Tesla_T_symbol.svg" },
  { symbol: "MSFTx", name: "Microsoft", category: "Stocks", price: 459.2, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/4/44/Microsoft_logo.svg" },
  { symbol: "METAx", name: "Meta", category: "Stocks", price: 612.44, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Meta-Logo.png" },
  { symbol: "SPYx", name: "S&P 500 ETF", category: "Stocks", price: 585.4, logoUrl: "https://upload.wikimedia.org/wikipedia/commons/0/07/SPDR_logo.svg" },
  { symbol: "PAXG", name: "Pax Gold", category: "Metals", price: 3284.5, logoUrl: "https://assets.coingecko.com/coins/images/9519/large/paxgold.png" },
  { symbol: "XAUm", name: "Matrixdock Gold", category: "Metals", price: 3281.2, logoUrl: "https://assets.coingecko.com/coins/images/35318/large/matrixdock.png" },
  { symbol: "XAUT", name: "Tether Gold", category: "Metals", price: 3279.8, logoUrl: "https://assets.coingecko.com/coins/images/10481/large/Tether_Gold.png" },
  { symbol: "syrupUSDC", name: "Maple USDC Yield", category: "Yield", price: 1.035, logoUrl: SYRUP_USDC_LOGO_URL },
  { symbol: "USDY", name: "Ondo USDY", category: "Yield", price: 1.074, logoUrl: "https://static1.tokenterminal.com//ondo/products/usdy/logo.png" },
  { symbol: "NYC-PERP", name: "NYC Real Estate", category: "Real estate", price: 1.023, logoUrl: "https://cdn-icons-png.flaticon.com/512/1787/1787109.png" },
  { symbol: "LA-PERP", name: "LA Real Estate", category: "Real estate", price: 0.992, logoUrl: "https://cdn-icons-png.flaticon.com/512/619/619153.png" },
  { symbol: "bIB01", name: "Backed Treasury Bond", category: "Bonds", price: 112.44, logoUrl: "https://assets.coingecko.com/coins/images/31880/large/backed.png" },
]

function AssetDropdown({
  label,
  selected,
  options,
  onSelect,
}: {
  label: string
  selected: MultiSwapAsset
  options: MultiSwapAsset[]
  onSelect: (asset: MultiSwapAsset) => void
}) {
  const [open, setOpen] = useState(false)

  return (
    <div className="ms-selector">
      <span>{label}</span>
      <button className="ms-select-trigger" onClick={() => setOpen((value) => !value)} type="button">
        <img src={selected.logoUrl} alt="" />
        <strong>{selected.symbol}</strong>
        <em>{selected.category}</em>
        <ChevronRight size={14} />
      </button>
      {open ? (
        <div className="ms-select-menu">
          {options.map((asset) => (
            <button
              key={asset.symbol}
              onClick={() => {
                onSelect(asset)
                setOpen(false)
              }}
              type="button"
            >
              <img src={asset.logoUrl} alt="" />
              <strong>{asset.symbol}</strong>
              <span>{asset.name}</span>
              <em>{asset.category}</em>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function MultiSwapPage() { // reserved for beta catalog launch
  const [fromAsset, setFromAsset] = useState(multiSwapAssets[0])
  const [toAsset, setToAsset] = useState(multiSwapAssets[6])
  const [amount, setAmount] = useState("10")
  const [swapState, setSwapState] = useState<"idle" | "signing" | "done">("idle")
  const [routeIndex, setRouteIndex] = useState(0)

  const toOptions = multiSwapAssets.filter((asset) => asset.symbol !== fromAsset.symbol)
  const estimate = ((Number(amount || 0) * fromAsset.price) / toAsset.price) * 0.9985
  const routeText = `Routed via Jupiter · ${fromAsset.symbol} → USDC → ${toAsset.symbol} internally · Best price across Raydium and Orca`
  const routes = [
    { name: "Raydium + Orca", logos: [dexProviders[0].logoUrl, dexProviders[1].logoUrl], price: estimate, diff: "Best" },
    { name: "Orca + Meteora", logos: [dexProviders[1].logoUrl, dexProviders[2].logoUrl], price: estimate * 0.9988, diff: "-0.12%" },
    { name: "Raydium direct", logos: [dexProviders[0].logoUrl], price: estimate * 0.9975, diff: "-0.25%" },
  ]

  function flipAssets() {
    setFromAsset(toAsset)
    setToAsset(fromAsset)
  }

  function handleSwap() {
    setSwapState("signing")
    window.setTimeout(() => {
      setSwapState("done")
      window.setTimeout(() => setSwapState("idle"), 1700)
    }, 950)
  }

  return (
    <PageFrame>
      <main className="multiswap-page">
        <section className="multiswap-left">
          <div>
            <div className="ms-label">MULTISWAP · ONLY ON KOVE</div>
            <h1>Swap any real-world asset for any other. Instantly.</h1>
            <p>
              For the first time ever — rotate from Apple stock into gold, move Miami real estate
              into Treasury bonds, or swap Nvidia into yield. No USDC round-trip. No multiple
              transactions. One swap, one fee, under a second.
            </p>
          </div>

          <div className="swap-examples">
            {[
              [multiSwapAssets[0], multiSwapAssets[6], "Rotate equity into gold"],
              [multiSwapAssets[11], multiSwapAssets[9], "Exit real estate into yield"],
              [multiSwapAssets[6], multiSwapAssets[1], "Move gold into tech"],
            ].map(([from, to, label]) => (
              <div className="swap-example-card" key={`${(from as MultiSwapAsset).symbol}-${(to as MultiSwapAsset).symbol}`}>
                <div>
                  <img src={(from as MultiSwapAsset).logoUrl} alt="" />
                  <strong>{(from as MultiSwapAsset).symbol}</strong>
                  <span>→</span>
                  <img src={(to as MultiSwapAsset).logoUrl} alt="" />
                  <strong>{(to as MultiSwapAsset).symbol}</strong>
                </div>
                <p>{label as string}</p>
              </div>
            ))}
          </div>

          <div className="ms-footnote">Powered by Jupiter routing · 0.15% fee · ~0.4s settlement</div>
        </section>

        <section className="multiswap-right">
          <div className="multiswap-terminal">
            <div className="ms-heading">
              <h2>MultiSwap</h2>
              <p>Swap any RWA for any other RWA directly</p>
            </div>

            <div className="ms-token-box">
              <AssetDropdown
                label="From"
                selected={fromAsset}
                options={multiSwapAssets}
                onSelect={(asset) => {
                  setFromAsset(asset)
                  if (asset.symbol === toAsset.symbol) setToAsset(toOptions[0] ?? multiSwapAssets[1])
                }}
              />
              <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" />
            </div>

            <button className="ms-direction" onClick={flipAssets} type="button" aria-label="Swap direction">
              ⇅
            </button>

            <div className="ms-token-box">
              <AssetDropdown label="To" selected={toAsset} options={toOptions} onSelect={setToAsset} />
              <div className="ms-estimate">
                {fmt(estimate, estimate < 1 ? 5 : 4)} {toAsset.symbol}
              </div>
            </div>

            <div className="ms-route-info">{routeText}</div>

            <div className="ms-provider-list">
              {routes.map((route, index) => (
                <button
                  key={route.name}
                  className={index === routeIndex ? "active" : ""}
                  onClick={() => setRouteIndex(index)}
                  type="button"
                  aria-pressed={index === routeIndex}
                >
                  <span />
                  <div className="ms-route-logos">
                    {route.logos.map((logo) => (
                      <img key={logo} src={logo} alt="" />
                    ))}
                  </div>
                  <strong>{route.name}</strong>
                  <em>{fmt(route.price, route.price < 1 ? 5 : 4)} {toAsset.symbol}</em>
                  <small>{route.diff}</small>
                </button>
              ))}
            </div>

            <Button className="ms-buy" onClick={handleSwap} disabled={swapState === "signing"}>
              {swapState === "idle"
                ? `Swap ${fromAsset.symbol} → ${toAsset.symbol}`
                : swapState === "signing"
                  ? "Signing..."
                  : "Done"}
            </Button>
            <div className="ms-bottom-note">0.15% fee · non-custodial · Jupiter routing</div>
          </div>
        </section>
      </main>
    </PageFrame>
  )
}

export function PortfolioPage() { // reserved for beta catalog launch
  const connected = false // wallet connect arrives with the beta launch
  const totalValue = holdings.reduce((sum, holding) => sum + holding.qty * holding.currentPrice, 0)
  const totalCost = holdings.reduce((sum, holding) => sum + holding.qty * holding.avgCost, 0)
  const pnl = totalValue - totalCost
  const categoriesInPortfolio = [...new Set(holdings.map((holding) => holding.category))]

  return (
    <PageFrame>
      <main className="workspace">
        <section className="page-heading">
          <div>
            <span className="eyebrow">
              <Wallet size={14} /> Portfolio
            </span>
            <h1>Portfolio</h1>
            <p>Preview holdings with wallet-aware access and allocation context.</p>
          </div>
          {!connected ? <em className="coming-soon">Wallet connect coming soon</em> : null}
        </section>

        {!connected ? (
          <div className="connect-empty">
            <Wallet size={26} />
            <h2>Connect to view your RWA desk</h2>
            <p>The holdings below are demo data; connecting unlocks the real wallet session state.</p>
          </div>
        ) : null}

        <section className="portfolio-summary">
          {[
            ["Total value", `$${fmt(totalValue)}`],
            ["Total return", `${pnl >= 0 ? "+" : "-"}$${fmt(Math.abs(pnl))}`],
            ["Return %", `${pnl >= 0 ? "+" : ""}${fmt((pnl / totalCost) * 100)}%`],
            ["Cash", "$2,480.00"],
          ].map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          ))}
        </section>

        <section className="portfolio-grid">
          <div className="detail-panel price-panel">
            <h2>Equity curve</h2>
            <Sparkline points={[42, 45, 44, 49, 52, 50, 56, 59, 62, 60, 66, 71, 76]} color="#0a0a0a" />
          </div>
          <div className="detail-panel">
            <h2>Allocation</h2>
            <div className="allocation-bar">
              {categoriesInPortfolio.map((category, index) => {
                const categoryValue = holdings
                  .filter((holding) => holding.category === category)
                  .reduce((sum, holding) => sum + holding.qty * holding.currentPrice, 0)
                return (
                  <span
                    key={category}
                    style={{
                      width: `${(categoryValue / totalValue) * 100}%`,
                      background: ["#1a1917", "#5c5a54", "#8f8a7f", "#c8c6c0", "#e8e6e0"][index],
                    }}
                  />
                )
              })}
            </div>
            <div className="allocation-legend">
              {categoriesInPortfolio.map((category) => (
                <span key={category}>{category}</span>
              ))}
            </div>
          </div>
        </section>

        <section className="holding-grid">
          {holdings.map((holding) => {
            const value = holding.qty * holding.currentPrice
            const gain = value - holding.qty * holding.avgCost
            return (
              <div key={holding.symbol} className="holding-card">
                <img src={holding.logoUrl} alt="" />
                <div>
                  <strong>{holding.symbol}</strong>
                  <span>
                    {fmt(holding.qty, 3)} units · avg ${fmt(holding.avgCost)}
                  </span>
                </div>
                <div>
                  <strong>${fmt(value)}</strong>
                  <ChangeLabel value={(gain / (holding.qty * holding.avgCost)) * 100} />
                </div>
              </div>
            )
          })}
        </section>
      </main>
    </PageFrame>
  )
}

function ComingSoonPage({ title, blurb }: { title: string; blurb: string }) {
  return (
    <PageFrame>
      <main className="workspace">
        <section className="page-heading">
          <div>
            <span className="eyebrow">Kove</span>
            <h1>{title}</h1>
            <p>{blurb}</p>
          </div>
        </section>
        <section className="connect-empty">
          <span className="category-logo" aria-hidden="true">
            <img src={koveWordmark} alt="" />
          </span>
          <h2>Coming soon</h2>
          <p>This experience ships with the Kove beta launch. Join the waitlist to get early access.</p>
          <Link className="secondary-link" to="/#waitlist">
            Join the waitlist <ArrowRight size={15} />
          </Link>
        </section>
      </main>
    </PageFrame>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/app/:category"
          element={<ComingSoonPage title="Asset catalog" blurb="Browse every tokenized asset across stocks, metals, yield, real estate, and bonds." />}
        />
        <Route
          path="/assets/:category/:symbol"
          element={<ComingSoonPage title="Asset details" blurb="Deep-dive charts, route comparison, and trade quotes for every asset." />}
        />
        <Route path="/multiswap" element={<ComingSoonPage title="MultiSwap" blurb="Swap any real-world asset for any other — coming with the beta launch." />} />
        <Route path="/portfolio" element={<ComingSoonPage title="Portfolio" blurb="Your entire RWA desk in one view — coming with the beta launch." />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
