import type { CSSProperties, ReactNode } from "react"
import {
  AbsoluteFill,
  Img,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion"

import koveWordmark from "../assets/kove-wordmark.png"
import { assets, fmt } from "../data/assets"

const FPS = 30
const WIDTH = 1920
const HEIGHT = 1080
const BEAT = 15

const palette = {
  ink: "#050706",
  ink2: "#0b0f0c",
  card: "#111711",
  card2: "#171f17",
  line: "rgba(230,246,220,0.13)",
  lineStrong: "rgba(195,236,168,0.32)",
  text: "#f7fbf3",
  muted: "rgba(247,251,243,0.62)",
  dim: "rgba(247,251,243,0.38)",
  green: "#a6ff65",
  green2: "#63c934",
  greenDark: "#244415",
  amber: "#ffd36a",
  red: "#ff6f70",
  black: "#090a09",
}

const markImages: Record<string, string> = {
  AAPLx: "video-assets/apple.svg",
  USDC: "video-assets/usdc.png",
  PAXG: "video-assets/paxg.png",
  xStocks: "video-assets/xstocks.jpg",
  Ondo: "video-assets/ondo.png",
  Raydium: "video-assets/raydium.jpg",
  Orca: "video-assets/orca.png",
  Meteora: "video-assets/meteora.jpeg",
  syrupUSDC: "video-assets/syrup.png",
  "Real estate": "video-assets/realestate.png",
  Bonds: "video-assets/ondo.png",
}

const fallbackMarks: Record<string, { label: string; bg: string; fg?: string }> = {
  AAPLx: { label: "A", bg: "#ffffff", fg: "#111111" },
  USDC: { label: "$", bg: "#2775ca" },
  PAXG: { label: "G", bg: "#c9a227" },
  xStocks: { label: "x", bg: "#111111" },
  Raydium: { label: "R", bg: "#2b3f9f" },
  Orca: { label: "O", bg: "#4f8cff" },
  Meteora: { label: "M", bg: "#7a4bff" },
  syrupUSDC: { label: "Y", bg: "#7a4bff" },
}

const s = (seconds: number) => Math.round(seconds * FPS)

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
}

function clamped(frame: number, input: [number, number], output: [number, number]) {
  return interpolate(frame, input, output, clamp)
}

function ease(frame: number, start: number, end: number) {
  return clamped(frame, [start, end], [0, 1])
}

function fadeOut(frame: number, start: number, end: number) {
  return clamped(frame, [start, end], [1, 0])
}

function beatPulse(frame: number, strength = 1) {
  const local = frame % BEAT
  return interpolate(local, [0, 5, BEAT], [1, 1 + 0.025 * strength, 1], clamp)
}

function springValue(frame: number, delay = 0, durationInFrames = 24) {
  return spring({
    frame: frame - delay + 10,
    fps: FPS,
    durationInFrames,
    config: { damping: 190, stiffness: 190 },
  })
}

function revealStyle(frame: number, delay = 0, y = 28, scale = 0.98): CSSProperties {
  const p = springValue(frame, delay)
  return {
    opacity: p,
    transform: `translate3d(0, ${clamped(p, [0, 1], [y, 0])}px, 0) scale(${clamped(p, [0, 1], [scale, 1])})`,
  }
}

function exitOpacity(frame: number, duration: number) {
  return fadeOut(frame, duration - 12, duration)
}

function LogoMark({
  symbol,
  size = 40,
  glow = false,
}: {
  symbol: string
  size?: number
  glow?: boolean
}) {
  const image = markImages[symbol]
  const fallback = fallbackMarks[symbol] ?? {
    label: symbol.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "K",
    bg: "#202820",
    fg: palette.text,
  }

  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        display: "inline-grid",
        placeItems: "center",
        flex: `0 0 ${size}px`,
        overflow: "hidden",
        background: fallback.bg,
        color: fallback.fg ?? "#ffffff",
        fontSize: Math.max(10, size * 0.42),
        fontWeight: 800,
        boxShadow: glow ? `0 0 ${size * 0.8}px rgba(166,255,101,0.36)` : "none",
      }}
    >
      {image ? (
        <Img
          src={staticFile(image)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            padding: symbol === "AAPLx" ? size * 0.22 : 0,
            background: symbol === "AAPLx" ? "#ffffff" : undefined,
          }}
        />
      ) : (
        fallback.label
      )}
    </span>
  )
}

function Wordmark({ size = 170, opacity = 1 }: { size?: number; opacity?: number }) {
  return (
    <Img
      src={koveWordmark}
      style={{
        width: size,
        height: "auto",
        opacity,
        filter: "invert(1) brightness(1.16)",
      }}
    />
  )
}

function Scene({ children, frame, duration }: { children: ReactNode; frame: number; duration: number }) {
  return (
    <AbsoluteFill style={{ opacity: exitOpacity(frame, duration), overflow: "hidden" }}>
      {children}
    </AbsoluteFill>
  )
}

function AmbientBackground({
  intensity = 1,
  scan = false,
}: {
  intensity?: number
  scan?: boolean
}) {
  const frame = useCurrentFrame()
  const drift = frame * 0.35
  const scanY = (frame * 18) % (HEIGHT + 240) - 120

  return (
    <AbsoluteFill
      style={{
        background:
          `radial-gradient(circle at ${50 + Math.sin(frame / 80) * 8}% ${36 + Math.cos(frame / 95) * 5}%, rgba(84,182,62,${0.22 * intensity}), transparent 31%),` +
          `radial-gradient(circle at ${78 + Math.cos(frame / 120) * 4}% ${70 + Math.sin(frame / 100) * 6}%, rgba(166,255,101,${0.12 * intensity}), transparent 25%),` +
          `linear-gradient(135deg, ${palette.ink} 0%, ${palette.ink2} 45%, #101610 100%)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: -80,
          opacity: 0.32,
          transform: `translate3d(${-drift % 64}px, ${-(drift * 0.45) % 64}px, 0)`,
          backgroundImage:
            "linear-gradient(rgba(246,255,239,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(246,255,239,0.035) 1px, transparent 1px)",
          backgroundSize: "64px 64px",
          maskImage: "radial-gradient(circle at 50% 50%, black 0%, transparent 72%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.055,
          backgroundImage:
            "radial-gradient(circle at 25% 30%, #fff 0 1px, transparent 1.4px), radial-gradient(circle at 70% 70%, #fff 0 1px, transparent 1.3px)",
          backgroundSize: "7px 7px, 11px 11px",
          mixBlendMode: "screen",
        }}
      />
      {scan ? (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: scanY,
            height: 180,
            background:
              "linear-gradient(180deg, transparent 0%, rgba(166,255,101,0.13) 44%, rgba(166,255,101,0.02) 56%, transparent 100%)",
            filter: "blur(4px)",
          }}
        />
      ) : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle at 50% 45%, transparent 0%, rgba(0,0,0,0.16) 58%, rgba(0,0,0,0.48) 100%)",
        }}
      />
    </AbsoluteFill>
  )
}

function TopBar({ frame }: { frame: number }) {
  return (
    <div
      style={{
        position: "absolute",
        top: 42,
        left: 60,
        right: 60,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        ...revealStyle(frame, 0, -12),
      }}
    >
      <Wordmark size={142} opacity={0.92} />
      <div
        style={{
          color: palette.dim,
          fontSize: 18,
          fontWeight: 650,
          letterSpacing: 1.4,
          textTransform: "uppercase",
        }}
      >
        RWA execution engine
      </div>
    </div>
  )
}

function KineticHeadline({
  frame,
  kicker,
  title,
  x = 92,
  y = 190,
  maxWidth = 720,
  size = 92,
}: {
  frame: number
  kicker?: string
  title: string
  x?: number
  y?: number
  maxWidth?: number
  size?: number
}) {
  return (
    <div style={{ position: "absolute", left: x, top: y, width: maxWidth }}>
      {kicker ? (
        <div
          style={{
            ...revealStyle(frame, 0, 18),
            color: palette.green,
            fontSize: 22,
            lineHeight: 1,
            fontWeight: 800,
            letterSpacing: 1.2,
            textTransform: "uppercase",
            marginBottom: 20,
          }}
        >
          {kicker}
        </div>
      ) : null}
      <div
        style={{
          ...revealStyle(frame, 0, 36),
          color: palette.text,
          fontSize: size,
          lineHeight: 0.92,
          letterSpacing: -1.2,
          fontWeight: 860,
          textShadow: "0 24px 90px rgba(0,0,0,0.42)",
        }}
      >
        {title}
      </div>
    </div>
  )
}

function PhoneFrame({
  frame,
  children,
  active = "Home",
  x = 1190,
  y = 120,
  scale = 1,
  rotate = -2,
}: {
  frame: number
  children: ReactNode
  active?: "Home" | "Swap" | "Portfolio"
  x?: number
  y?: number
  scale?: number
  rotate?: number
}) {
  const liveTilt = Math.sin(frame / 50) * 0.45
  const p = springValue(frame, -8, 32)

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 430,
        height: 850,
        borderRadius: 58,
        padding: 12,
        background: "linear-gradient(145deg, #353a35 0%, #090a09 46%, #323a31 100%)",
        boxShadow:
          "0 42px 120px rgba(0,0,0,0.58), 0 0 0 1px rgba(255,255,255,0.12), inset 0 0 0 1px rgba(255,255,255,0.12)",
        opacity: p,
        transform: `perspective(1200px) rotateY(${rotate + liveTilt}deg) rotateX(${1.8 - liveTilt * 0.25}deg) translate3d(0, ${clamped(p, [0, 1], [42, 0])}px, 0) scale(${scale})`,
        transformOrigin: "center",
      }}
    >
      <div
        style={{
          position: "relative",
          height: "100%",
          borderRadius: 46,
          overflow: "hidden",
          background: "#f7f8f3",
          color: "#151613",
        }}
      >
        <div
          style={{
            height: 36,
            padding: "0 25px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "#111411",
            color: "#ffffff",
            fontSize: 13,
            fontWeight: 800,
          }}
        >
          <span>9:41</span>
          <span
            style={{
              position: "absolute",
              top: 11,
              left: "50%",
              width: 84,
              height: 22,
              marginLeft: -42,
              borderRadius: 999,
              background: "#000",
            }}
          />
          <span>5G</span>
        </div>
        <div
          style={{
            height: 68,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 25px",
            background: "#111411",
            color: "#ffffff",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <Wordmark size={98} />
          <div
            style={{
              width: 37,
              height: 37,
              borderRadius: "50%",
              display: "grid",
              placeItems: "center",
              background: "rgba(255,255,255,0.12)",
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            RS
          </div>
        </div>
        <div style={{ height: 665, padding: "22px 22px 0" }}>{children}</div>
        <div
          style={{
            position: "absolute",
            left: 18,
            right: 18,
            bottom: 16,
            height: 56,
            borderRadius: 26,
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            alignItems: "center",
            background: "rgba(255,255,255,0.92)",
            border: "1px solid rgba(0,0,0,0.08)",
            boxShadow: "0 16px 40px rgba(0,0,0,0.08)",
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          {(["Home", "Swap", "Portfolio"] as const).map((item) => (
            <span key={item} style={{ textAlign: "center", color: active === item ? "#101410" : "rgba(16,20,16,0.46)" }}>
              {item}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function AssetRow({
  frame,
  symbol,
  name,
  price,
  change,
  selected = false,
  delay = 0,
}: {
  frame: number
  symbol: string
  name: string
  price: string
  change: number
  selected?: boolean
  delay?: number
}) {
  return (
    <div
      style={{
        ...revealStyle(frame, delay, 14),
        minHeight: 72,
        borderRadius: 22,
        padding: "13px 15px",
        marginBottom: 10,
        display: "grid",
        gridTemplateColumns: "44px 1fr auto",
        alignItems: "center",
        gap: 12,
        background: selected ? "#101410" : "#ffffff",
        color: selected ? "#ffffff" : "#151613",
        boxShadow: selected ? "0 18px 36px rgba(0,0,0,0.18)" : "0 1px 0 rgba(0,0,0,0.04)",
        border: selected ? "1px solid rgba(166,255,101,0.42)" : "1px solid rgba(0,0,0,0.06)",
      }}
    >
      <LogoMark symbol={symbol} size={44} glow={selected} />
      <div>
        <strong style={{ display: "block", fontSize: 18, lineHeight: 1 }}>{symbol}</strong>
        <span style={{ color: selected ? "rgba(255,255,255,0.58)" : "rgba(16,20,16,0.48)", fontSize: 12 }}>{name}</span>
      </div>
      <div style={{ textAlign: "right" }}>
        <strong style={{ display: "block", fontSize: 16 }}>{price}</strong>
        <span style={{ color: change >= 0 ? "#3b8a16" : "#a32d2d", fontSize: 12, fontWeight: 800 }}>
          {change >= 0 ? "+" : ""}
          {fmt(change, 1)}%
        </span>
      </div>
    </div>
  )
}

function BrowseScreen({ frame, selected = false }: { frame: number; selected?: boolean }) {
  return (
    <div>
      <div style={{ ...revealStyle(frame, 0, 14), marginBottom: 16 }}>
        <div style={{ color: "rgba(16,20,16,0.48)", fontSize: 13, fontWeight: 760, marginBottom: 7 }}>Markets</div>
        <div style={{ fontSize: 30, lineHeight: 1.02, fontWeight: 860 }}>Trade any RWA</div>
      </div>
      <div
        style={{
          ...revealStyle(frame, 1, 12),
          height: 43,
          borderRadius: 18,
          background: "#ffffff",
          border: "1px solid rgba(0,0,0,0.07)",
          display: "flex",
          alignItems: "center",
          padding: "0 14px",
          gap: 9,
          color: "rgba(16,20,16,0.48)",
          fontSize: 13,
          fontWeight: 720,
          marginBottom: 14,
        }}
      >
        <span style={{ fontSize: 15 }}>⌕</span>
        Search stocks, gold, yield
      </div>
      <div style={{ display: "flex", gap: 7, marginBottom: 14, ...revealStyle(frame, 2, 10) }}>
        {["All", "Stocks", "Metals", "Yield"].map((item, index) => (
          <span
            key={item}
            style={{
              padding: "8px 11px",
              borderRadius: 999,
              background: index === 0 ? "#101410" : "#ffffff",
              color: index === 0 ? "#ffffff" : "rgba(16,20,16,0.56)",
              border: "1px solid rgba(0,0,0,0.07)",
              fontSize: 11,
              fontWeight: 820,
            }}
          >
            {item}
          </span>
        ))}
      </div>
      <AssetRow frame={frame} symbol="AAPLx" name="Apple xStock" price="$214.38" change={1.24} selected={selected} delay={2} />
      <AssetRow frame={frame} symbol="NVDAx" name="Nvidia" price="$131.72" change={3.41} delay={5} />
      <AssetRow frame={frame} symbol="PAXG" name="Pax Gold" price="$3,284.50" change={0.82} delay={8} />
      <AssetRow frame={frame} symbol="syrupUSDC" name="USDC Yield" price="8.4% APY" change={0.08} delay={11} />
    </div>
  )
}

function SwapScreen({
  frame,
  routeStage = 0,
  done = false,
}: {
  frame: number
  routeStage?: 0 | 1 | 2 | 3
  done?: boolean
}) {
  const routeGlow = routeStage > 0 ? 0.24 + Math.sin(frame / 6) * 0.08 : 0

  return (
    <div>
      <div style={{ ...revealStyle(frame, 0, 12), display: "flex", alignItems: "center", gap: 10, marginBottom: 17 }}>
        <LogoMark symbol="AAPLx" size={42} />
        <div>
          <div style={{ color: "rgba(16,20,16,0.48)", fontSize: 12, fontWeight: 800 }}>Swap quote</div>
          <div style={{ fontSize: 27, fontWeight: 860, lineHeight: 1 }}>Buy AAPLx</div>
        </div>
      </div>
      <AmountCard label="You pay" amount="500.00" sub="USDC balance 2,840.42" symbol="USDC" frame={frame} delay={1} />
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          background: "#111411",
          color: "#ffffff",
          margin: "-5px auto",
          position: "relative",
          zIndex: 2,
          boxShadow: routeStage > 0 ? "0 0 32px rgba(166,255,101,0.28)" : "none",
        }}
      >
        ↓
      </div>
      <AmountCard label="You receive" amount="2.3321" sub="Apple xStock via Backed" symbol="AAPLx" frame={frame} delay={3} />
      <div
        style={{
          ...revealStyle(frame, 5, 12),
          marginTop: 14,
          borderRadius: 22,
          padding: 14,
          background: routeStage > 0 ? `rgba(166,255,101,${0.12 + routeGlow})` : "#ffffff",
          border: routeStage > 0 ? "1px solid rgba(67,126,38,0.42)" : "1px solid rgba(0,0,0,0.07)",
        }}
      >
        <RouteDecisionRow frame={frame} stage={routeStage} symbol="xStocks" name="xStocks" value="$214.38" label="Best issuer" active={routeStage >= 1} />
        <RouteDecisionRow frame={frame} stage={routeStage} symbol="Raydium" name="Raydium" value="0.15%" label="Best DEX" active={routeStage >= 2} />
      </div>
      <button
        type="button"
        style={{
          ...revealStyle(frame, 10, 12),
          width: "100%",
          height: 58,
          marginTop: 14,
          border: 0,
          borderRadius: 22,
          background: done ? "#a6ff65" : "#111411",
          color: done ? "#111411" : "#ffffff",
          fontSize: 16,
          fontWeight: 900,
          boxShadow: done ? "0 18px 46px rgba(92,201,52,0.28)" : "none",
        }}
      >
        {done ? "Swap complete" : "Swap now"}
      </button>
    </div>
  )
}

function AmountCard({
  frame,
  delay,
  label,
  amount,
  sub,
  symbol,
}: {
  frame: number
  delay: number
  label: string
  amount: string
  sub: string
  symbol: string
}) {
  return (
    <div
      style={{
        ...revealStyle(frame, delay, 12),
        minHeight: 112,
        borderRadius: 24,
        padding: 17,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        background: "#ffffff",
        border: "1px solid rgba(0,0,0,0.07)",
        boxShadow: "0 14px 34px rgba(0,0,0,0.05)",
      }}
    >
      <div>
        <span style={{ color: "rgba(16,20,16,0.48)", fontSize: 12, fontWeight: 760 }}>{label}</span>
        <strong style={{ display: "block", fontSize: 31, lineHeight: 1, marginTop: 7 }}>{amount}</strong>
        <small style={{ color: "rgba(16,20,16,0.48)", fontSize: 12, fontWeight: 680 }}>{sub}</small>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 9, fontWeight: 860, fontSize: 17 }}>
        <LogoMark symbol={symbol} size={28} />
        {symbol}
      </div>
    </div>
  )
}

function RouteDecisionRow({
  frame,
  stage,
  symbol,
  name,
  value,
  label,
  active,
}: {
  frame: number
  stage: number
  symbol: string
  name: string
  value: string
  label: string
  active: boolean
}) {
  const lock = active ? beatPulse(frame, 1.25) : 1
  return (
    <div
      style={{
        height: 48,
        borderRadius: 16,
        padding: "0 11px",
        marginBottom: 8,
        display: "grid",
        gridTemplateColumns: "28px 1fr auto",
        alignItems: "center",
        gap: 10,
        background: active ? "#ffffff" : "rgba(255,255,255,0.58)",
        opacity: stage === 0 ? 0.58 : 1,
        transform: `scale(${lock})`,
      }}
    >
      <LogoMark symbol={symbol} size={28} glow={active} />
      <div>
        <strong style={{ display: "block", fontSize: 13, lineHeight: 1, color: "#151613" }}>{name}</strong>
        <span style={{ color: active ? "#3b6d11" : "rgba(16,20,16,0.42)", fontSize: 10, fontWeight: 850 }}>{label}</span>
      </div>
      <strong style={{ fontSize: 13, color: active ? "#151613" : "rgba(16,20,16,0.48)" }}>{value}</strong>
    </div>
  )
}

function PortfolioScreen({ frame }: { frame: number }) {
  const bar = ease(frame, 20, 52)

  return (
    <div>
      <div style={{ ...revealStyle(frame, 0, 12), marginBottom: 18 }}>
        <div style={{ color: "rgba(16,20,16,0.48)", fontSize: 13, fontWeight: 800 }}>Portfolio</div>
        <div style={{ fontSize: 42, fontWeight: 900, lineHeight: 1, marginTop: 4 }}>$25,312</div>
        <div style={{ color: "#3b8a16", fontSize: 14, fontWeight: 850, marginTop: 7 }}>+$2,604 · +11.4%</div>
      </div>
      <div
        style={{
          ...revealStyle(frame, 8, 12),
          height: 148,
          borderRadius: 26,
          padding: 17,
          background: "#101410",
          color: "#ffffff",
          marginBottom: 13,
          boxShadow: "0 22px 48px rgba(0,0,0,0.2)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 25 }}>
          <span style={{ color: "rgba(255,255,255,0.56)", fontSize: 12, fontWeight: 780 }}>New allocation</span>
          <span style={{ color: palette.green, fontSize: 12, fontWeight: 900 }}>PAXG added</span>
        </div>
        <div style={{ height: 25, borderRadius: 999, overflow: "hidden", display: "flex", background: "rgba(255,255,255,0.1)" }}>
          <span style={{ width: `${36 * bar}%`, background: "#ffffff" }} />
          <span style={{ width: `${28 * bar}%`, background: "#a6ff65" }} />
          <span style={{ width: `${22 * bar}%`, background: "#ffd36a" }} />
          <span style={{ width: `${14 * bar}%`, background: "#6c746a" }} />
        </div>
      </div>
      {[
        ["AAPLx", "36%", "Apple xStock"],
        ["PAXG", "28%", "Pax Gold"],
        ["syrupUSDC", "22%", "Yield"],
      ].map(([symbol, share, name], index) => (
        <div
          key={symbol}
          style={{
            ...revealStyle(frame, 18 + index * 5, 10),
            height: 62,
            borderRadius: 20,
            padding: "0 13px",
            marginBottom: 9,
            display: "grid",
            gridTemplateColumns: "38px 1fr auto",
            alignItems: "center",
            gap: 11,
            background: "#ffffff",
            border: "1px solid rgba(0,0,0,0.07)",
          }}
        >
          <LogoMark symbol={symbol} size={38} />
          <div>
            <strong style={{ display: "block", fontSize: 16 }}>{symbol}</strong>
            <span style={{ color: "rgba(16,20,16,0.48)", fontSize: 11, fontWeight: 720 }}>{name}</span>
          </div>
          <strong style={{ color: "#3b8a16", fontSize: 15 }}>{share}</strong>
        </div>
      ))}
    </div>
  )
}

function Cursor({ frame, path, visible = true }: { frame: number; path: Array<[number, number, number]>; visible?: boolean }) {
  let from = path[0]
  let to = path[path.length - 1]

  for (let index = 0; index < path.length - 1; index += 1) {
    if (frame >= path[index][2] && frame <= path[index + 1][2]) {
      from = path[index]
      to = path[index + 1]
      break
    }
  }

  const p = spring({
    frame: frame - from[2],
    fps: FPS,
    durationInFrames: Math.max(1, to[2] - from[2]),
    config: { damping: 22, stiffness: 125 },
  })
  const x = clamped(p, [0, 1], [from[0], to[0]])
  const y = clamped(p, [0, 1], [from[1], to[1]]) + Math.sin(p * Math.PI) * -18
  const opacity = visible ? ease(frame, 0, 8) * fadeOut(frame, path[path.length - 1][2] + 8, path[path.length - 1][2] + 18) : 0

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 24,
        height: 24,
        opacity,
        transform: "rotate(-18deg)",
        filter: "drop-shadow(0 8px 16px rgba(0,0,0,0.35))",
      }}
    >
      <svg width="30" height="30" viewBox="0 0 30 30">
        <path d="M4 3L24 16.5L15.5 18L11.5 26L4 3Z" fill="#f8fff2" stroke="#111411" strokeWidth="1.5" />
      </svg>
    </div>
  )
}

function ClickRing({ frame, x, y, at }: { frame: number; x: number; y: number; at: number }) {
  const p = ease(frame, at, at + 10)
  const opacity = fadeOut(frame, at + 2, at + 12)
  return (
    <div
      style={{
        position: "absolute",
        left: x - 21,
        top: y - 21,
        width: 42,
        height: 42,
        borderRadius: "50%",
        border: `3px solid ${palette.green}`,
        opacity,
        transform: `scale(${clamped(p, [0, 1], [0.45, 1.45])})`,
        boxShadow: "0 0 28px rgba(166,255,101,0.42)",
      }}
    />
  )
}

function ImpactLabel({
  frame,
  text,
  x,
  y,
  delay,
  tone = "green",
}: {
  frame: number
  text: string
  x: number
  y: number
  delay: number
  tone?: "green" | "white"
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        ...revealStyle(frame, delay, 18, 0.96),
        padding: "12px 16px",
        borderRadius: 999,
        background: tone === "green" ? "rgba(166,255,101,0.13)" : "rgba(255,255,255,0.08)",
        border: `1px solid ${tone === "green" ? "rgba(166,255,101,0.36)" : "rgba(255,255,255,0.16)"}`,
        color: tone === "green" ? palette.green : palette.text,
        fontSize: 22,
        fontWeight: 850,
        boxShadow: tone === "green" ? "0 0 50px rgba(166,255,101,0.12)" : "none",
      }}
    >
      {text}
    </div>
  )
}

function TickerStrip({ frame, y, reverse = false }: { frame: number; y: number; reverse?: boolean }) {
  const x = (frame * (reverse ? 2.2 : -2.2)) % 640
  const tape = [...assets.slice(0, 8), ...assets.slice(0, 8), ...assets.slice(0, 8)]

  return (
    <div
      style={{
        position: "absolute",
        left: -380,
        top: y,
        display: "flex",
        gap: 12,
        opacity: 0.86,
        transform: `translateX(${x}px)`,
      }}
    >
      {tape.map((asset, index) => (
        <div
          key={`${asset.symbol}-${index}`}
          style={{
            height: 54,
            minWidth: 170,
            padding: "0 15px",
            borderRadius: 999,
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: "rgba(255,255,255,0.07)",
            border: "1px solid rgba(255,255,255,0.1)",
            color: palette.text,
            backdropFilter: "blur(16px)",
          }}
        >
          <LogoMark symbol={asset.symbol} size={28} />
          <strong style={{ fontSize: 16 }}>{asset.symbol}</strong>
          <span style={{ color: asset.change >= 0 ? palette.green : palette.red, fontSize: 14, fontWeight: 850 }}>
            {asset.change >= 0 ? "+" : ""}
            {fmt(asset.change, 1)}%
          </span>
        </div>
      ))}
    </div>
  )
}

function IntroScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()
  const flash = ease(frame, 0, 9) * fadeOut(frame, 22, 34)
  const headlineScale = beatPulse(frame, 0.8)

  return (
    <Scene frame={frame} duration={duration}>
      <AmbientBackground intensity={1.05} scan />
      <TopBar frame={frame} />
      <TickerStrip frame={frame} y={866} />
      <TickerStrip frame={frame + 110} y={934} reverse />
      <KineticHeadline frame={frame} kicker="Kove" title="Best RWA price." x={88} y={258} size={118} maxWidth={730} />
      <div
        style={{
          position: "absolute",
          left: 93,
          top: 520,
          ...revealStyle(frame, 22, 28),
          color: palette.muted,
          fontSize: 30,
          fontWeight: 720,
        }}
      >
        Issuer scan. DEX lock. One trade.
      </div>
      <div style={{ transform: `scale(${headlineScale})` }}>
        <PhoneFrame frame={frame - 18} active="Home" x={1194} y={120} scale={1.02} rotate={-4}>
          <BrowseScreen frame={frame - 20} />
        </PhoneFrame>
      </div>
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: flash,
          background: "radial-gradient(circle at 65% 44%, rgba(166,255,101,0.26), transparent 35%)",
        }}
      />
    </Scene>
  )
}

function BrowseJourneyScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()
  const zoom = clamped(frame, [0, duration], [1.02, 1.12])

  return (
    <Scene frame={frame} duration={duration}>
      <AmbientBackground intensity={0.95} />
      <TopBar frame={frame} />
      <KineticHeadline frame={frame} kicker="Select" title="Apple exposure. On Solana." x={88} y={180} size={86} maxWidth={720} />
      <PhoneFrame frame={frame} active="Home" x={1070} y={102} scale={zoom} rotate={-7}>
        <BrowseScreen frame={frame} selected={frame > 95} />
      </PhoneFrame>
      <Cursor frame={frame} path={[[1418, 352, 26], [1365, 505, 76], [1365, 505, 104]]} />
      <ClickRing frame={frame} x={1365} y={505} at={98} />
      <ImpactLabel frame={frame} text="AAPLx selected" x={110} y={614} delay={94} />
    </Scene>
  )
}

function IssuerScanScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()
  const scan = ease(frame, 60, 160)
  const lock = frame > 172

  return (
    <Scene frame={frame} duration={duration}>
      <AmbientBackground intensity={1.1} scan />
      <KineticHeadline frame={frame} kicker="Issuer scan" title="Find the token first." x={84} y={120} size={82} maxWidth={650} />
      <PhoneFrame frame={frame} active="Swap" x={1080} y={100} scale={1.06} rotate={-5}>
        <SwapScreen frame={frame} routeStage={lock ? 1 : 0} />
      </PhoneFrame>
      <RouteArena frame={frame} scan={scan} mode="issuer" />
      <ImpactLabel frame={frame} text="xStocks locks at $214.38" x={110} y={842} delay={166} />
      <ClickRing frame={frame} x={1422} y={716} at={188} />
    </Scene>
  )
}

function DexLockScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()
  const scan = ease(frame, 38, 132)
  const lock = frame > 136

  return (
    <Scene frame={frame} duration={duration}>
      <AmbientBackground intensity={1.18} scan />
      <KineticHeadline frame={frame} kicker="DEX lock" title="Then execute through the best pool." x={82} y={122} size={78} maxWidth={760} />
      <PhoneFrame frame={frame} active="Swap" x={1095} y={105} scale={1.06} rotate={-3}>
        <SwapScreen frame={frame} routeStage={lock ? 2 : 1} />
      </PhoneFrame>
      <RouteArena frame={frame} scan={scan} mode="dex" />
      <ImpactLabel frame={frame} text="$0.14 saved" x={112} y={830} delay={132} />
      <ImpactLabel frame={frame} text="Raydium route" x={342} y={830} delay={140} tone="white" />
    </Scene>
  )
}

function RouteArena({
  frame,
  scan,
  mode,
}: {
  frame: number
  scan: number
  mode: "issuer" | "dex"
}) {
  const issuerRows = [
    ["xStocks", "Backed token", "$214.38", true],
    ["Ondo", "Issuer quote", "$214.52", false],
  ] as const
  const dexRows = [
    ["Raydium", "Best execution", "$214.38", true],
    ["Orca", "+0.06%", "$214.51", false],
    ["Meteora", "+0.12%", "$214.64", false],
  ] as const
  const rows = mode === "issuer" ? issuerRows : dexRows

  return (
    <div
      style={{
        position: "absolute",
        left: 90,
        top: 392,
        width: 780,
        height: 360,
        borderRadius: 36,
        padding: 24,
        background: "rgba(255,255,255,0.055)",
        border: "1px solid rgba(255,255,255,0.11)",
        boxShadow: "0 36px 120px rgba(0,0,0,0.25)",
        backdropFilter: "blur(22px)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: clamped(scan, [0, 1], [-120, 780]),
          width: 140,
          background: "linear-gradient(90deg, transparent, rgba(166,255,101,0.22), transparent)",
          filter: "blur(3px)",
        }}
      />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 18,
          position: "relative",
        }}
      >
        <strong style={{ color: palette.text, fontSize: 26 }}>{mode === "issuer" ? "Issuer quotes" : "DEX routes"}</strong>
        <span style={{ color: palette.green, fontSize: 16, fontWeight: 900 }}>live scan</span>
      </div>
      {rows.map(([symbol, meta, value, selected], index) => (
        <div
          key={symbol}
          style={{
            ...revealStyle(frame, 4 + index * 5, 18),
            position: "relative",
            height: 78,
            borderRadius: 22,
            padding: "0 18px",
            marginBottom: 12,
            display: "grid",
            gridTemplateColumns: "46px 1fr auto",
            alignItems: "center",
            gap: 14,
            background: selected && scan > 0.8 ? "rgba(166,255,101,0.16)" : "rgba(255,255,255,0.07)",
            border: selected && scan > 0.8 ? "1px solid rgba(166,255,101,0.48)" : "1px solid rgba(255,255,255,0.1)",
            transform: selected && scan > 0.8 ? `scale(${beatPulse(frame, 1.4)})` : undefined,
          }}
        >
          <LogoMark symbol={symbol} size={46} glow={selected && scan > 0.8} />
          <div>
            <strong style={{ display: "block", color: palette.text, fontSize: 22, lineHeight: 1 }}>{symbol}</strong>
            <span style={{ color: selected ? palette.green : palette.muted, fontSize: 14, fontWeight: 760 }}>{meta}</span>
          </div>
          <strong style={{ color: selected ? palette.green : palette.text, fontSize: 25 }}>{value}</strong>
        </div>
      ))}
    </div>
  )
}

function CrossAssetScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()
  const progress = ease(frame, 36, 168)

  return (
    <Scene frame={frame} duration={duration}>
      <AmbientBackground intensity={1.08} scan />
      <KineticHeadline frame={frame} kicker="Rotate" title="AAPLx to gold. One motion." x={84} y={150} size={82} maxWidth={690} />
      <PhoneFrame frame={frame} active="Swap" x={1120} y={102} scale={1.06} rotate={-5}>
        <CrossAssetPhone frame={frame} done={frame > 220} />
      </PhoneFrame>
      <RouteTrail frame={frame} progress={progress} />
      <ImpactLabel frame={frame} text="USDC stays invisible" x={110} y={842} delay={152} />
    </Scene>
  )
}

function CrossAssetPhone({ frame, done }: { frame: number; done: boolean }) {
  return (
    <div>
      <div style={{ ...revealStyle(frame, 0, 12), marginBottom: 18 }}>
        <div style={{ color: "rgba(16,20,16,0.48)", fontSize: 13, fontWeight: 800 }}>MultiSwap</div>
        <div style={{ fontSize: 29, fontWeight: 900, lineHeight: 1.02 }}>Direct RWA route</div>
      </div>
      <AmountCard frame={frame} delay={4} label="From" amount="3.00" sub="$643.14 available" symbol="AAPLx" />
      <div
        style={{
          width: 38,
          height: 38,
          margin: "-5px auto",
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          background: "#111411",
          color: "#ffffff",
          position: "relative",
          zIndex: 2,
        }}
      >
        ↓
      </div>
      <AmountCard frame={frame} delay={8} label="To" amount="0.1954" sub="Pax Gold" symbol="PAXG" />
      <div
        style={{
          ...revealStyle(frame, 22, 12),
          marginTop: 13,
          height: 48,
          borderRadius: 18,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 9,
          background: "#eaf7de",
          color: "#3b6d11",
          fontSize: 12,
          fontWeight: 900,
        }}
      >
        <LogoMark symbol="xStocks" size={24} />
        xStocks
        <span>→</span>
        <LogoMark symbol="Raydium" size={24} />
        Raydium
        <span>→</span>
        <LogoMark symbol="PAXG" size={24} />
        PAXG
      </div>
      <button
        type="button"
        style={{
          ...revealStyle(frame, 34, 12),
          width: "100%",
          height: 58,
          marginTop: 13,
          border: 0,
          borderRadius: 22,
          background: done ? "#a6ff65" : "#111411",
          color: done ? "#111411" : "#ffffff",
          fontSize: 15,
          fontWeight: 900,
        }}
      >
        {done ? "Settled" : "Swap AAPLx → PAXG"}
      </button>
    </div>
  )
}

function RouteTrail({ frame, progress }: { frame: number; progress: number }) {
  const nodes = [
    ["AAPLx", "Equity", 0],
    ["USDC", "Internal", 1],
    ["PAXG", "Gold", 2],
  ] as const

  return (
    <div style={{ position: "absolute", left: 118, top: 465, width: 820, height: 230 }}>
      <div
        style={{
          position: "absolute",
          left: 106,
          right: 106,
          top: 74,
          height: 4,
          borderRadius: 999,
          background: "rgba(255,255,255,0.12)",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${progress * 100}%`,
            borderRadius: 999,
            background: `linear-gradient(90deg, ${palette.green}, ${palette.amber})`,
            boxShadow: "0 0 42px rgba(166,255,101,0.32)",
          }}
        />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        {nodes.map(([symbol, label, index]) => {
          const active = progress > index * 0.36
          return (
            <div
              key={symbol}
              style={{
              ...revealStyle(frame, 6 + index * 7, 18),
                width: 180,
                height: 178,
                borderRadius: 32,
                display: "grid",
                placeItems: "center",
                background: active ? "rgba(166,255,101,0.13)" : "rgba(255,255,255,0.06)",
                border: active ? "1px solid rgba(166,255,101,0.42)" : "1px solid rgba(255,255,255,0.11)",
                boxShadow: active ? "0 0 80px rgba(166,255,101,0.1)" : "none",
              }}
            >
              <div style={{ textAlign: "center" }}>
                <LogoMark symbol={symbol} size={66} glow={active} />
                <strong style={{ display: "block", marginTop: 16, color: palette.text, fontSize: 24 }}>{symbol}</strong>
                <span style={{ display: "block", color: active ? palette.green : palette.muted, fontSize: 14, fontWeight: 800 }}>{label}</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PortfolioScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()

  return (
    <Scene frame={frame} duration={duration}>
      <AmbientBackground intensity={0.94} />
      <KineticHeadline frame={frame} kicker="Confirm" title="Portfolio updates in real time." x={88} y={170} size={82} maxWidth={780} />
      <PhoneFrame frame={frame} active="Portfolio" x={1128} y={106} scale={1.05} rotate={-4}>
        <PortfolioScreen frame={frame} />
      </PhoneFrame>
      <div style={{ position: "absolute", left: 96, top: 560, display: "flex", gap: 16 }}>
        {[
          ["Total value", "$25,312"],
          ["Return", "+11.4%"],
          ["New asset", "PAXG"],
        ].map(([label, value], index) => (
          <div
            key={label}
            style={{
              ...revealStyle(frame, 8 + index * 5, 18),
              width: 212,
              height: 128,
              borderRadius: 28,
              padding: 20,
              background: "rgba(255,255,255,0.07)",
              border: "1px solid rgba(255,255,255,0.11)",
            }}
          >
            <span style={{ color: palette.muted, fontSize: 16, fontWeight: 760 }}>{label}</span>
            <strong style={{ display: "block", color: value.startsWith("+") ? palette.green : palette.text, fontSize: 34, marginTop: 12 }}>
              {value}
            </strong>
          </div>
        ))}
      </div>
    </Scene>
  )
}

function CloseScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()
  const burst = ease(frame, 0, 18) * fadeOut(frame, 78, duration)

  return (
    <Scene frame={frame} duration={duration}>
      <AmbientBackground intensity={1.15} scan />
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
          textAlign: "center",
        }}
      >
        <div style={{ ...revealStyle(frame, 4, 20), transform: `${revealStyle(frame, 4, 20).transform} scale(${beatPulse(frame, 0.55)})` }}>
          <Wordmark size={252} />
          <div style={{ color: palette.text, fontSize: 72, fontWeight: 900, letterSpacing: -0.4, marginTop: 38 }}>Trade any RWA.</div>
          <div style={{ color: palette.green, fontSize: 38, fontWeight: 850, marginTop: 18 }}>kove.finance</div>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 740,
          height: 740,
          marginLeft: -370,
          marginTop: -370,
          borderRadius: "50%",
          opacity: burst,
          background: "radial-gradient(circle, rgba(166,255,101,0.18), transparent 62%)",
          transform: `scale(${clamped(ease(frame, 0, 38), [0, 1], [0.62, 1.22])})`,
        }}
      />
    </Scene>
  )
}

export function KoveDemo60() {
  const frame = useCurrentFrame()
  const { durationInFrames } = useVideoConfig()
  const masterOpacity = ease(frame, 0, 10) * fadeOut(frame, durationInFrames - 12, durationInFrames)

  return (
    <AbsoluteFill
      style={{
        width: WIDTH,
        height: HEIGHT,
        background: palette.ink,
        fontFamily: "'Geist Variable', Geist, Inter, sans-serif",
        opacity: masterOpacity,
        overflow: "hidden",
      }}
    >
      <Sequence from={0} durationInFrames={s(5)} premountFor={s(1)}>
        <IntroScene duration={s(5)} />
      </Sequence>
      <Sequence from={s(5)} durationInFrames={s(9)} premountFor={s(1)}>
        <BrowseJourneyScene duration={s(9)} />
      </Sequence>
      <Sequence from={s(14)} durationInFrames={s(13)} premountFor={s(1)}>
        <IssuerScanScene duration={s(13)} />
      </Sequence>
      <Sequence from={s(27)} durationInFrames={s(11)} premountFor={s(1)}>
        <DexLockScene duration={s(11)} />
      </Sequence>
      <Sequence from={s(38)} durationInFrames={s(11)} premountFor={s(1)}>
        <CrossAssetScene duration={s(11)} />
      </Sequence>
      <Sequence from={s(49)} durationInFrames={s(7)} premountFor={s(1)}>
        <PortfolioScene duration={s(7)} />
      </Sequence>
      <Sequence from={s(56)} durationInFrames={s(4)} premountFor={s(1)}>
        <CloseScene duration={s(4)} />
      </Sequence>
    </AbsoluteFill>
  )
}
