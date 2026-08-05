import { useEffect, useState } from "react"
import { MotionConfig, motion } from "framer-motion"
import { Link, Navigate, Route, Routes } from "react-router-dom"
import { BrowserRouter } from "react-router-dom"
import { ArrowDown, ArrowRight } from "lucide-react"

import { Marquee } from "@/components/ui/marquee"
import koveWordmark from "@/assets/kove-wordmark.png"
import {
  type AssetCategory,
  assets,
  categories,
  categoryCopy,
  dexProviders,
  fmt,
  APPLE_LOGO_URL,
  ONDO_LOGO_URL,
  PARCL_LOGO_URL,
  PAXG_LOGO_URL,
  SYRUP_USDC_LOGO_URL,
  USDC_LOGO_URL,
  XSTOCKS_LOGO_URL,
} from "@/data/assets"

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

function AppNav() {
  return (
    <header className="floating-nav">
      <Link to="/" className="brand" aria-label="kove home">
        <img src={koveWordmark} alt="kove" style={{ padding: "6px" }} />
      </Link>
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
      <label className="waitlist-honeypot" aria-hidden="true">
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
      <span className={status === "error" ? "waitlist-message error" : "waitlist-message"} aria-live="polite">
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

        <section className="market-tape" aria-hidden="true">
          <Marquee pauseOnHover repeat={3} className="[--duration:24s]">
            {assets.slice(0, 12).map((asset) => (
              <div key={asset.symbol} className="ticker-chip">
                <img src={asset.logoUrl} alt="" loading="lazy" decoding="async" />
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
                  <img src={categoryVisuals[category.id].logoUrl} alt={categoryVisuals[category.id].label} loading="lazy" decoding="async" />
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
  activeTab = null,
}: {
  children: React.ReactNode
  className?: string
  activeTab?: "explore" | "holdings" | null
}) {
  return (
    <div className={`phone-frame ${className}`} aria-hidden="true">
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
          <img className="phone-wordmark" src={koveWordmark} alt="" />
        </div>
        <div className="phone-app-body">{children}</div>
        <div className="phone-bottom-nav" aria-hidden="true">
          <span className={activeTab === "explore" ? "active" : ""}>Explore</span>
          <span className={activeTab === "holdings" ? "active" : ""}>Holdings</span>
        </div>
        <div className="phone-home-indicator" aria-hidden="true" />
      </div>
    </div>
  )
}

function HeroPhone() {
  return (
    <>
      <PhoneShell className="hero-phone" activeTab="explore">
      <div className="hero-app-heading">
        <span>2 issuers · 3 DEXs compared</span>
        <strong>Best price for AAPL</strong>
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
            <strong>1.6170</strong>
            <small>Apple xStocks</small>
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
          <strong>$309.26</strong>
        </div>
        <div className="phone-route-row">
          <span><img src={dexProviders[0].logoUrl} alt="" /> Raydium</span>
          <strong>0.15% fee</strong>
        </div>
      </div>

      <button type="button" className="phone-swap-button" disabled title="Preview — live trading opens with the beta launch">
        Buy AAPLx
      </button>
      </PhoneShell>
      <IllustrativeNote />
    </>
  )
}

function RoutingEngineSection() {
  const issuerRoutes = [
    { name: "xStocks AAPLx", logoUrl: XSTOCKS_LOGO_URL, price: "$309.26", detail: "Issuer token", selected: true },
    { name: "Ondo AAPL", logoUrl: ONDO_LOGO_URL, price: "$309.52", detail: "Issuer quote", selected: false },
  ]
  const dexRoutes = dexProviders.map((provider, index) => ({
    ...provider,
    price: ["$309.26", "$309.41", "$309.56"][index],
    detail: index === 0 ? "Best execution" : `+${fmt(index * 0.05)}%`,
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
          <img src={APPLE_LOGO_URL} alt="" loading="lazy" decoding="async" />
          <span>You want</span>
          <strong>Apple stock</strong>
          <small>AAPL exposure on Solana</small>
        </div>
        <div className="route-arrow" aria-hidden="true">→</div>
        <div className="issuer-stack">
          {issuerRoutes.map((route) => (
            <div className={route.selected ? "route-node winner branded-route" : "route-node branded-route"} key={route.name}>
              <img src={route.logoUrl} alt="" loading="lazy" decoding="async" />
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
              <img src={route.logoUrl} alt="" loading="lazy" decoding="async" />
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
      <p className="route-note">Kove picks xStocks, routes through Raydium. You save $0.26 on this trade.</p>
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
                <img src={example.fromLogo} alt="" loading="lazy" decoding="async" />
                <span>{example.from}</span>
                <em>→</em>
                <img src={example.toLogo} alt="" loading="lazy" decoding="async" />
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
            <em><img src={APPLE_LOGO_URL} alt="" loading="lazy" decoding="async" /> AAPLx</em>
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
            <em><img src={PAXG_LOGO_URL} alt="" loading="lazy" decoding="async" /> PAXG</em>
          </div>
          <small>Routed through USDC internally</small>
        </div>
        <div className="rwa-route-strip">
          <img src={XSTOCKS_LOGO_URL} alt="" loading="lazy" decoding="async" />
          <span>xStocks</span>
          <i />
          <img src={dexProviders[0].logoUrl} alt="" loading="lazy" decoding="async" />
          <span>Raydium</span>
          <i />
          <img src={PAXG_LOGO_URL} alt="" loading="lazy" decoding="async" />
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
  const activeTab = type === "browse" ? "explore" : null

  return (
    <div className="mini-phone-item">
      <PhoneShell className="mini-phone" activeTab={activeTab}>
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
          <img src={asset.logoUrl} alt="" loading="lazy" decoding="async" />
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
                    background: "var(--app-accent)",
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
          color: "var(--app-accent)",
          background: "var(--app-accent-soft)",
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
          color: "var(--app-accent)",
          background: "var(--app-accent-soft)",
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
        <span style={{ color: "var(--app-accent)", fontSize: 10 }}>+$2,104 · +9.3% all time</span>
      </div>
      <div className="mini-allocation"><span /><span /><span /></div>
      {[
        { symbol: "AAPLx", label: "42%", logoUrl: APPLE_LOGO_URL },
        { symbol: "PAXG", label: "34%", logoUrl: PAXG_LOGO_URL },
        { symbol: "syrupUSDC", label: "24%", logoUrl: SYRUP_USDC_LOGO_URL },
      ].map((holding) => (
        <div className="mini-holding" key={holding.symbol}>
          <img src={holding.logoUrl} alt="" loading="lazy" decoding="async" />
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
    <MotionConfig reducedMotion="user">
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
    </MotionConfig>
  )
}
