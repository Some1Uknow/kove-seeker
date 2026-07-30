import "@fontsource-variable/geist/index.css"

import type { CSSProperties, ReactNode } from "react"
import { AbsoluteFill, Audio, Easing, Img, Sequence, interpolate, staticFile, useCurrentFrame } from "remotion"
import { AnimatedCounter, AnimatedText, StaggeredMotion, useViewportRect } from "remotion-bits"

import koveWordmark from "../assets/kove-wordmark.png"

const FPS = 30
const s = (seconds: number) => Math.round(seconds * FPS)

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
}

const ease = Easing.bezier(0.16, 1, 0.3, 1)
const snap = Easing.bezier(0.76, 0, 0.24, 1)

const colors = {
  bg: "#fafaf8",
  surface: "#ffffff",
  soft: "#f3f1eb",
  ink: "#1a1917",
  muted: "#5c5a54",
  faint: "#8a857a",
  border: "#dedbd2",
  borderSoft: "#eeeeee",
  green: "#3b6d11",
  greenSoft: "#eaf3de",
  red: "#a32d2d",
  gold: "#c9a227",
  blue: "#2775ca",
}

type LogoKey =
  | "apple"
  | "nvidia"
  | "paxg"
  | "usdc"
  | "xstocks"
  | "ondo"
  | "raydium"
  | "orca"
  | "meteora"
  | "syrup"
  | "realestate"
  | "bonds"

const logos: Record<LogoKey, string> = {
  apple: "video-assets/apple.svg",
  nvidia: "video-assets/nvidia.svg",
  paxg: "video-assets/paxg.png",
  usdc: "video-assets/usdc.png",
  xstocks: "video-assets/xstocks.jpg",
  ondo: "video-assets/ondo.png",
  raydium: "video-assets/raydium.jpg",
  orca: "video-assets/orca.png",
  meteora: "video-assets/meteora.jpeg",
  syrup: "video-assets/syrup.png",
  realestate: "video-assets/realestate.png",
  bonds: "video-assets/bonds.svg",
}

function at(frame: number, start: number, end: number, from = 0, to = 1, easing = ease) {
  return interpolate(frame, [start, end], [from, to], { ...clamp, easing })
}

function inOut(frame: number, duration: number, inFrames = 18, outFrames = 16) {
  return at(frame, 0, inFrames) * at(frame, duration - outFrames, duration, 1, 0, snap)
}

function rise(frame: number, delay = 0, y = 28): CSSProperties {
  const live = at(frame, delay, delay + 22)
  return {
    opacity: live,
    transform: `translate3d(0, ${interpolate(live, [0, 1], [y, 0], clamp)}px, 0) scale(${interpolate(live, [0, 1], [0.985, 1], clamp)})`,
  }
}

function Background({ frame }: { frame: number }) {
  const rect = useViewportRect()
  const drift = frame * 0.2
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background:
          `radial-gradient(circle at ${50 + Math.sin(frame / 120) * 4}% 35%, rgba(59,109,17,0.13), transparent ${rect.vmin * 4.3}px),` +
          "linear-gradient(135deg, #fbfbf9 0%, #f5f2ea 52%, #ebe5d8 100%)",
        color: colors.ink,
        fontFamily: '"Geist Variable", Geist, Inter, system-ui, sans-serif',
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: -120,
          opacity: 0.18,
          transform: `translate3d(${-(drift % 72)}px, ${-((drift * 0.55) % 72)}px, 0)`,
          backgroundImage:
            "linear-gradient(rgba(26,25,23,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(26,25,23,0.045) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
          maskImage: "radial-gradient(circle at 50% 50%, black 0%, transparent 72%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "radial-gradient(circle at 50% 52%, transparent 0%, rgba(26,25,23,0.05) 100%)",
        }}
      />
    </AbsoluteFill>
  )
}

function TextOnlyScene({
  lines,
  eyebrow,
  duration,
  subline,
  showLogo = false,
  redAccent = false,
}: {
  lines: string[]
  eyebrow?: string
  duration: number
  subline?: string
  showLogo?: boolean
  redAccent?: boolean
}) {
  const frame = useCurrentFrame()
  const opacity = inOut(frame, duration, 18, 18)
  return (
    <AbsoluteFill style={{ opacity, overflow: "hidden", fontFamily: '"Geist Variable", Geist, Inter, system-ui, sans-serif' }}>
      <Background frame={frame} />
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: 1160,
          transform: "translate(-50%, -50%)",
          textAlign: "center",
        }}
      >
        {showLogo ? (
          <Img
            src={koveWordmark}
            style={{
              width: 182,
              height: "auto",
              marginBottom: 44,
              opacity: at(frame, 0, 18),
            }}
          />
        ) : null}
        {eyebrow ? (
          <div
            style={{
              marginBottom: 22,
              color: colors.green,
              fontSize: 25,
              fontWeight: 760,
              letterSpacing: 0.5,
            }}
          >
            <AnimatedText
              transition={{
                split: "word",
                splitStagger: 2,
                opacity: [0, 1],
                y: [18, 0],
                duration: 20,
                easing: "easeOutCubic",
              }}
            >
              {eyebrow}
            </AnimatedText>
          </div>
        ) : null}
        <div style={{ display: "grid", gap: 10 }}>
          {lines.map((line, index) => (
            <div
              key={line}
              style={{
                color: colors.ink,
                fontSize: lines.length > 1 ? 94 : 108,
                lineHeight: 0.96,
                fontWeight: 780,
                letterSpacing: 0,
              }}
            >
              <AnimatedText
                transition={{
                  split: "word",
                  splitStagger: 3,
                  opacity: [0, 1],
                  y: [34, 0],
                  blur: [8, 0],
                  delay: 5 + index * 12,
                  duration: 24,
                  easing: "easeOutCubic",
                }}
              >
                {line}
              </AnimatedText>
            </div>
          ))}
        </div>
        {redAccent ? (
          <div
            style={{
              width: 420,
              height: 6,
              margin: "34px auto 0",
              borderRadius: 999,
              background: colors.red,
              opacity: at(frame, 20, 32) * at(frame, duration - 22, duration - 12, 1, 0),
              transform: `scaleX(${interpolate(at(frame, 20, 42), [0, 1], [0.2, 1], clamp)})`,
            }}
          />
        ) : null}
        {subline ? (
          <div
            style={{
              marginTop: 32,
              color: colors.muted,
              fontSize: 34,
              lineHeight: 1.2,
              fontWeight: 560,
              letterSpacing: "-0.025em",
            }}
          >
            <AnimatedText
              transition={{
                split: "word",
                splitStagger: 2,
                opacity: [0, 1],
                y: [22, 0],
                delay: 30,
                duration: 22,
                easing: "easeOutCubic",
              }}
            >
              {subline}
            </AnimatedText>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  )
}

function ProductOnlyScene({ children, duration }: { children: ReactNode; duration: number }) {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill
      style={{
        opacity: inOut(frame, duration, 16, 14),
        overflow: "hidden",
        fontFamily: '"Geist Variable", Geist, Inter, system-ui, sans-serif',
      }}
    >
      <Background frame={frame} />
      {children}
    </AbsoluteFill>
  )
}

function BlankScene({ duration }: { duration: number }) {
  const frame = useCurrentFrame()
  return (
    <AbsoluteFill
      style={{
        opacity: inOut(frame, duration, 10, 10),
        overflow: "hidden",
        fontFamily: '"Geist Variable", Geist, Inter, system-ui, sans-serif',
      }}
    >
      <Background frame={frame} />
    </AbsoluteFill>
  )
}

function LogoAsset({ logo, size = 40, padded = false }: { logo: LogoKey; size?: number; padded?: boolean }) {
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(10, size * 0.24),
        background: colors.surface,
        border: `1px solid ${colors.borderSoft}`,
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        flex: `0 0 ${size}px`,
      }}
    >
      <Img
        src={staticFile(logos[logo])}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          padding: padded || logo === "apple" ? size * 0.18 : size * 0.04,
        }}
      />
    </span>
  )
}

function OutsideCaption({
  frame,
  children,
  x,
  y,
  width,
  delay,
  color = colors.green,
  fontSize = 44,
  align = "center",
}: {
  frame: number
  children: ReactNode
  x: number
  y: number
  width: number
  delay: number
  color?: string
  fontSize?: number
  align?: "left" | "center"
}) {
  const live = at(frame, delay, delay + 34)
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        color,
        fontSize,
        lineHeight: 1.05,
        fontWeight: 820,
        letterSpacing: 0,
        textAlign: align,
        opacity: live,
        transform: `translate3d(0, ${interpolate(live, [0, 1], [26, 0], clamp)}px, 0)`,
      }}
    >
      {children}
    </div>
  )
}

function PhoneShell({
  frame,
  children,
  x = 745,
  y = 95,
  scale = 1,
  delay = 0,
  activeTab = "Swap",
  entrance = "standard",
  transformOrigin = "center bottom",
}: {
  frame: number
  children: ReactNode
  x?: number
  y?: number
  scale?: number
  delay?: number
  activeTab?: "Home" | "Swap" | "Portfolio"
  entrance?: "cinematic" | "standard"
  transformOrigin?: string
}) {
  const live = at(frame, delay, delay + (entrance === "cinematic" ? 58 : 26))
  const startY = entrance === "cinematic" ? 620 : 86
  const startRotate = entrance === "cinematic" ? -4 : -1.5
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 430,
        height: 820,
        borderRadius: 52,
        padding: 10,
        border: `1px solid ${colors.ink}`,
        background: "linear-gradient(145deg, #2b2a28, #050505 44%, #30302d)",
        boxShadow: "0 34px 90px rgba(26,25,23,0.22), inset 0 0 0 1px rgba(255,255,255,0.12)",
        opacity: live,
        transform: `translate3d(0, ${interpolate(live, [0, 1], [startY, 0], clamp)}px, 0) rotate(${interpolate(live, [0, 1], [startRotate, 0], clamp)}deg) scale(${scale * interpolate(live, [0, 1], [0.965, 1], clamp)})`,
        transformOrigin,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 118,
          left: -4,
          width: 3,
          height: 72,
          borderRadius: 999,
          background: colors.ink,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 160,
          right: -4,
          width: 3,
          height: 98,
          borderRadius: 999,
          background: colors.ink,
        }}
      />
      <div
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          borderRadius: 42,
          background: "#ffffff",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "relative",
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "center",
            height: 38,
            padding: "9px 23px 0",
            color: colors.ink,
            fontSize: 11,
            fontWeight: 760,
          }}
        >
          <span>9:41</span>
          <span style={{ width: 86, height: 25, borderRadius: 999, background: "#0b0b0b" }} />
          <span style={{ justifySelf: "end" }}>5G</span>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "15px 20px 12px",
          }}
        >
          <Img src={koveWordmark} style={{ width: 100, height: "auto" }} />
          <div
            style={{
              display: "grid",
              placeItems: "center",
              width: 34,
              height: 34,
              border: `1px solid ${colors.borderSoft}`,
              borderRadius: 999,
              background: colors.surface,
              fontSize: 10,
              fontWeight: 800,
            }}
          >
            RS
          </div>
        </div>
        <div style={{ flex: 1, minHeight: 0, padding: "4px 16px 12px", overflow: "hidden" }}>{children}</div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 6,
            padding: "9px 16px 15px",
            borderTop: `1px solid ${colors.borderSoft}`,
            background: "#ffffff",
          }}
        >
          {(["Home", "Swap", "Portfolio"] as const).map((tab) => (
            <span
              key={tab}
              style={{
                display: "grid",
                height: 30,
                placeItems: "center",
                borderRadius: 999,
                background: tab === activeTab ? colors.ink : "transparent",
                color: tab === activeTab ? "#fff" : colors.muted,
                fontSize: 10,
                fontWeight: 740,
              }}
            >
              {tab}
            </span>
          ))}
        </div>
        <div style={{ width: 118, height: 4, margin: "0 auto 8px", borderRadius: 999, background: "rgba(26,25,23,0.25)" }} />
      </div>
    </div>
  )
}

function MiniSwapScreen() {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <TokenCard frame={100} delay={0} label="From" amount={3} token="AAPLx" logo="apple" detail="$643.14 available" />
      <div
        style={{
          display: "inline-flex",
          width: "fit-content",
          padding: "5px 8px",
          borderRadius: 8,
          background: colors.greenSoft,
          color: colors.green,
          fontSize: 10,
          fontWeight: 760,
        }}
      >
        Best issuer: xStocks
      </div>
      <TokenCard frame={100} delay={0} label="To" amount={0.1954} token="PAXG" logo="paxg" detail="Best DEX: Raydium" selected />
      <div
        style={{
          display: "grid",
          height: 42,
          placeItems: "center",
          borderRadius: 12,
          background: colors.ink,
          color: "#fff",
          fontSize: 12,
          fontWeight: 800,
        }}
      >
        Swap AAPLx to PAXG
      </div>
    </div>
  )
}

function MiniPortfolioScreen() {
  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <strong style={{ display: "block", fontSize: 34, lineHeight: 1, fontWeight: 780 }}>$24,812</strong>
        <span style={{ color: colors.green, fontSize: 12, fontWeight: 720 }}>+$2,104 · +9.3% all time</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "42% 34% 24%", height: 16, gap: 4, marginBottom: 18 }}>
        <span style={{ borderRadius: 999, background: colors.green }} />
        <span style={{ borderRadius: 999, background: colors.gold }} />
        <span style={{ borderRadius: 999, background: colors.blue }} />
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {[
          { logo: "apple" as const, symbol: "AAPLx", label: "42%" },
          { logo: "paxg" as const, symbol: "PAXG", label: "34%" },
          { logo: "syrup" as const, symbol: "syrupUSDC", label: "24%" },
        ].map((holding) => (
          <div
            key={holding.symbol}
            style={{
              display: "grid",
              gridTemplateColumns: "34px 1fr auto",
              alignItems: "center",
              gap: 10,
              minHeight: 56,
              padding: "9px 10px",
              border: `1px solid ${colors.borderSoft}`,
              borderRadius: 12,
              background: colors.surface,
            }}
          >
            <LogoAsset logo={holding.logo} size={32} />
            <strong style={{ fontSize: 13, fontWeight: 760 }}>{holding.symbol}</strong>
            <span style={{ color: colors.muted, fontSize: 12, fontWeight: 720 }}>{holding.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TokenCard({
  label,
  amount,
  token,
  logo,
  detail,
  selected = false,
  delay = 0,
  countDelay,
  dimUntil,
  frame,
}: {
  label: string
  amount: number
  token: string
  logo: LogoKey
  detail: string
  selected?: boolean
  delay?: number
  countDelay?: number
  dimUntil?: number
  frame: number
}) {
  const live = at(frame, delay, delay + 24)
  const dim = dimUntil ? at(frame, dimUntil, dimUntil + 14, 0.42, 1) : 1
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        minHeight: 118,
        padding: 16,
        borderRadius: 18,
        border: `1px solid ${selected ? "rgba(59,109,17,0.24)" : colors.borderSoft}`,
        background: selected ? colors.greenSoft : colors.surface,
        opacity: live * dim,
        transform: `translateY(${interpolate(live, [0, 1], [24, 0], clamp)}px)`,
      }}
    >
      <div>
        <span style={{ display: "block", color: colors.muted, fontSize: 11, fontWeight: 740, letterSpacing: 0.7, textTransform: "uppercase" }}>{label}</span>
        <strong style={{ display: "block", margin: "10px 0 6px", fontSize: 34, lineHeight: 1, fontWeight: 760, letterSpacing: "-0.06em" }}>
          <AnimatedCounter transition={{ values: [0, amount], delay: countDelay ?? delay, duration: 32, easing: "easeOutCubic" }} toFixed={token === "USDC" ? 2 : 4} />
        </strong>
        <small style={{ display: "block", color: colors.muted, fontSize: 11, fontWeight: 600 }}>{detail}</small>
      </div>
      <em
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 7,
          padding: "8px 10px",
          borderRadius: 999,
          background: colors.ink,
          color: "#fff",
          fontSize: 12,
          fontStyle: "normal",
          fontWeight: 760,
        }}
      >
        <LogoAsset logo={logo} size={20} />
        {token}
      </em>
    </div>
  )
}

function AppSwapScreen({ frame, mode }: { frame: number; mode: "buy" | "sell" | "cross" }) {
  const isBuy = mode === "buy"
  const isSell = mode === "sell"
  const isCross = mode === "cross"
  const buttonDelay = isCross ? 138 : 110
  const buttonDone = at(frame, buttonDelay, buttonDelay + 16)
  const statusDone = at(frame, 120, 134)
  return (
    <div style={{ display: "flex", height: "100%", flexDirection: "column" }}>
      <div style={{ margin: "4px 0 15px", ...rise(frame, 0, 12) }}>
        <span style={{ display: "block", color: colors.muted, fontSize: 11, fontWeight: 740, letterSpacing: 0.8, textTransform: "uppercase" }}>Kove Price</span>
        <strong style={{ display: "block", marginTop: 5, fontSize: isCross ? 28 : 30, lineHeight: 1.04, fontWeight: 760, letterSpacing: "-0.055em" }}>
          {isBuy ? "Buy AAPLx" : isSell ? "Sell AAPLx" : "AAPLx to PAXG"}
        </strong>
      </div>
      <div style={{ display: "grid", gap: 8, position: "relative" }}>
        {isBuy ? (
          <>
            <TokenCard frame={frame} delay={18} label="You pay" amount={500} token="USDC" logo="usdc" detail="Balance 2,840.42 USDC" />
            <SwapDirection />
            <TokenCard frame={frame} delay={42} countDelay={50} label="You receive" amount={2.3321} token="AAPLx" logo="apple" detail="Cheapest price found" selected />
          </>
        ) : isSell ? (
          <>
            <TokenCard frame={frame} delay={18} label="You sell" amount={2.3321} token="AAPLx" logo="apple" detail="Apple exposure" />
            <SwapDirection />
            <TokenCard frame={frame} delay={42} countDelay={50} label="You receive" amount={501.42} token="USDC" logo="usdc" detail="Best price found" selected />
          </>
        ) : (
          <>
            <TokenCard frame={frame} delay={18} label="From" amount={3} token="AAPLx" logo="apple" detail="$643.14 available" />
            <SwapDirection />
            <TokenCard frame={frame} delay={42} countDelay={104} dimUntil={104} label="To" amount={0.1954} token="PAXG" logo="paxg" detail="One swap" selected />
          </>
        )}
      </div>
      {isCross ? (
        <div
          style={{
            ...rise(frame, 66, 12),
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            height: 42,
            marginTop: 14,
            border: `1px solid ${statusDone > 0.5 ? "rgba(59,109,17,0.24)" : "rgba(26,25,23,0.12)"}`,
            borderRadius: 999,
            background: statusDone > 0.5 ? "rgba(59,109,17,0.08)" : colors.soft,
            color: statusDone > 0.5 ? colors.green : colors.muted,
            fontSize: 12,
            fontWeight: 760,
          }}
        >
          {statusDone > 0.5 ? "Best price found" : "Checking prices"}
        </div>
      ) : null}
      <div
        style={{
          display: "grid",
          width: "100%",
          height: 54,
          marginTop: "auto",
          placeItems: "center",
          borderRadius: 14,
          background: colors.ink,
          color: "#fff",
          fontSize: 15,
          fontWeight: 800,
          opacity: at(frame, 64, 84),
          transform: `translateY(${interpolate(at(frame, 64, 84), [0, 1], [18, 0], clamp)}px)`,
          boxShadow: `0 0 ${interpolate(buttonDone, [0, 1], [0, 34], clamp)}px rgba(59,109,17,0.32)`,
        }}
      >
        {buttonDone > 0.55
          ? isBuy
            ? "Buy AAPLx"
            : isSell
              ? "Sell AAPLx"
              : "Swap AAPLx to PAXG"
          : isCross
            ? "Check price"
            : "Review price"}
      </div>
    </div>
  )
}

function SwapDirection() {
  return (
    <div
      style={{
        display: "grid",
        width: 38,
        height: 38,
        margin: "-21px auto",
        placeItems: "center",
        border: `1px solid ${colors.borderSoft}`,
        borderRadius: 999,
        background: colors.surface,
        color: colors.ink,
        zIndex: 2,
        fontSize: 18,
        fontWeight: 800,
      }}
    >
      ↓
    </div>
  )
}

function PriceRow({
  frame,
  logo,
  name,
  detail,
  value,
  badge,
  winner,
  delay = 0,
  counterFrom,
  winnerAt,
}: {
  frame: number
  logo: LogoKey
  name: string
  detail: string
  value: number
  badge: string
  winner?: boolean
  delay?: number
  counterFrom?: number
  winnerAt?: number
}) {
  const win = winner ? at(frame, winnerAt ?? delay, (winnerAt ?? delay) + 16) : 0
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "54px 1fr auto 84px",
        alignItems: "center",
        gap: 14,
        height: 82,
        padding: "0 16px",
        border: `1px solid ${win > 0.5 ? "rgba(59,109,17,0.26)" : colors.borderSoft}`,
        borderRadius: 14,
        background: win > 0.5 ? colors.greenSoft : colors.surface,
        boxShadow: win > 0.5 ? "0 18px 42px rgba(59,109,17,0.1)" : "none",
      }}
    >
      <LogoAsset logo={logo} size={46} />
      <div>
        <strong style={{ display: "block", fontSize: 20, lineHeight: 1, fontWeight: 780, letterSpacing: "-0.03em" }}>{name}</strong>
        <span style={{ display: "block", marginTop: 5, color: colors.muted, fontSize: 12, fontWeight: 640 }}>{detail}</span>
      </div>
      <strong style={{ color: win > 0.5 ? colors.green : colors.ink, fontSize: 25, fontWeight: 780, letterSpacing: "-0.03em" }}>
        $
        <AnimatedCounter transition={{ values: [counterFrom ?? value * 1.006, value], delay, duration: 30, easing: "easeOutCubic" }} toFixed={2} />
      </strong>
      <em
        style={{
          display: "grid",
          height: 32,
          placeItems: "center",
          borderRadius: 999,
          background: win > 0.5 ? colors.green : colors.soft,
          color: win > 0.5 ? "#fff" : colors.muted,
          fontSize: 12,
          fontStyle: "normal",
          fontWeight: 820,
        }}
      >
        {badge}
      </em>
    </div>
  )
}

function PricePanel({
  frame,
  title,
  mode,
  rows,
  footerLabel,
  entrance = "right",
  x = 1060,
  y = 190,
  delay = 0,
}: {
  frame: number
  title: string
  mode: "buy" | "sell" | "compare"
  rows: Array<Omit<Parameters<typeof PriceRow>[0], "delay" | "frame">>
  footerLabel?: string
  entrance?: "right" | "bottom"
  x?: number
  y?: number
  delay?: number
}) {
  const live = at(frame, delay, delay + 24)
  const winnerAt = delay + 64
  const glow = at(frame, winnerAt, winnerAt + 18)
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 700,
        padding: 26,
        border: `1px solid ${colors.border}`,
        borderRadius: 28,
        background: "rgba(255,255,255,0.94)",
        boxShadow: "0 34px 90px rgba(26,25,23,0.14)",
        opacity: live,
        transform: `translate3d(${interpolate(live, [0, 1], [entrance === "right" ? 58 : 0, 0], clamp)}px, ${interpolate(live, [0, 1], [entrance === "bottom" ? 96 : 26, 0], clamp)}px, 0)`,
      }}
    >
      <div style={{ display: "flex", alignItems: "end", justifyContent: "space-between", marginBottom: 22 }}>
        <div>
          <span style={{ display: "block", color: colors.green, fontSize: 13, fontWeight: 820, letterSpacing: 1, textTransform: "uppercase" }}>
            {mode === "sell" ? "Best sell" : mode === "compare" ? "DEX quotes" : "Cheapest buy"}
          </span>
          <strong style={{ display: "block", marginTop: 8, fontSize: 38, lineHeight: 1, fontWeight: 780, letterSpacing: "-0.055em" }}>{title}</strong>
        </div>
        <span style={{ color: colors.muted, fontSize: 14, fontWeight: 740 }}>Live prices</span>
      </div>
      <StaggeredMotion transition={{ opacity: [0, 1], y: [42, 0], delay: delay + 20, duration: 24, stagger: 7, easing: "easeOutCubic" }} style={{ display: "grid", gap: 12 }}>
        {rows.map((row, index) => (
          <PriceRow
            key={row.name}
            frame={frame}
            {...row}
            counterFrom={mode === "buy" ? row.value * 1.006 : row.value * 0.994}
            delay={delay + 22 + index * 8}
            winnerAt={winnerAt}
          />
        ))}
      </StaggeredMotion>
      {footerLabel ? (
        <div
          style={{
            ...rise(frame, winnerAt + 14, 12),
            marginTop: 18,
            color: mode === "compare" ? colors.red : colors.green,
            fontSize: 19,
            fontWeight: 760,
            letterSpacing: "-0.02em",
          }}
        >
          {footerLabel}
        </div>
      ) : null}
      <div
        style={{
          position: "absolute",
          left: 24,
          right: 24,
          top: 105,
          height: 82,
          border: `2px solid ${colors.green}`,
          borderRadius: 14,
          opacity: glow,
          boxShadow: "0 0 0 8px rgba(59,109,17,0.08)",
          pointerEvents: "none",
        }}
      />
    </div>
  )
}

function Cursor({ frame, path, visibleFrom = 0 }: { frame: number; path: Array<{ x: number; y: number; f: number }>; visibleFrom?: number }) {
  const last = path[path.length - 1]
  let x = path[0]?.x ?? 0
  let y = path[0]?.y ?? 0
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i]
    const b = path[i + 1]
    const p = at(frame, a.f, b.f, 0, 1)
    if (frame >= a.f) {
      x = interpolate(p, [0, 1], [a.x, b.x], clamp)
      y = interpolate(p, [0, 1], [a.y, b.y], clamp) + Math.sin(p * Math.PI) * -16
    }
  }
  const opacity = at(frame, visibleFrom, visibleFrom + 8) * at(frame, last.f + 14, last.f + 24, 1, 0)
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 30,
        height: 30,
        opacity,
        filter: "drop-shadow(0 8px 14px rgba(0,0,0,0.22))",
        zIndex: 80,
      }}
    >
      <svg viewBox="0 0 32 32" width="30" height="30">
        <path d="M5 3 27 17 17 20 12 29z" fill="#151515" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      </svg>
    </div>
  )
}

function ClickRing({ frame, x, y, atFrame }: { frame: number; x: number; y: number; atFrame: number }) {
  const p = at(frame, atFrame, atFrame + 9)
  return (
    <div
      style={{
        position: "absolute",
        left: x - 22,
        top: y - 22,
        width: 44,
        height: 44,
        border: `3px solid ${colors.green}`,
        borderRadius: "50%",
        opacity: at(frame, atFrame, atFrame + 10, 0.7, 0),
        transform: `scale(${interpolate(p, [0, 1], [0.4, 1.45], clamp)})`,
        zIndex: 79,
      }}
    />
  )
}

function InterfacePreview({
  frame,
  type,
  label,
  column,
  delay,
  fromX,
}: {
  frame: number
  type: "hero" | "swap" | "portfolio"
  label: string
  column: 0 | 1 | 2
  delay: number
  fromX: number
}) {
  const live = at(frame, delay, delay + 36)
  const activeTab = type === "portfolio" ? "Portfolio" : "Swap"
  const phoneScale = 1.04
  const columnWidth = 640
  const x = column * columnWidth + (columnWidth - 430 * phoneScale) / 2
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: 36,
        width: 430 * phoneScale,
        height: 1010,
        opacity: live,
        transform: `translate3d(${interpolate(live, [0, 1], [fromX, 0], clamp)}px, ${interpolate(live, [0, 1], [type === "swap" ? 48 : 0, 0], clamp)}px, 0)`,
      }}
    >
      <PhoneShell frame={frame} x={0} y={0} scale={phoneScale} delay={delay} activeTab={activeTab} transformOrigin="center top">
        {type === "hero" ? <HeroPhoneScreen /> : null}
        {type === "swap" ? <MiniSwapScreen /> : null}
        {type === "portfolio" ? <MiniPortfolioScreen /> : null}
      </PhoneShell>
      <strong
        style={{
          position: "absolute",
          top: 875,
          left: (430 * phoneScale - 600) / 2,
          width: 600,
          color: colors.ink,
          fontSize: 36,
          lineHeight: 1.05,
          fontWeight: 820,
          letterSpacing: 0,
          textAlign: "center",
        }}
      >
        {label}
      </strong>
    </div>
  )
}

function InterfaceShowcaseScene() {
  const frame = useCurrentFrame()
  const duration = s(5.2)
  return (
    <ProductOnlyScene duration={duration}>
      <InterfacePreview frame={frame} type="hero" label="Best price, guaranteed" column={0} delay={6} fromX={-260} />
      <InterfacePreview frame={frame} type="swap" label="Cheapest cross-asset swaps" column={1} delay={51} fromX={0} />
      <InterfacePreview frame={frame} type="portfolio" label="Manage Portfolio across all assets and DEXs" column={2} delay={96} fromX={260} />
    </ProductOnlyScene>
  )
}

function CompareProductScene() {
  const frame = useCurrentFrame()
  const duration = s(5.5)
  return (
    <ProductOnlyScene duration={duration}>
      <PricePanel
        frame={frame}
        x={610}
        y={150}
        title="AAPLx prices"
        mode="compare"
        delay={10}
        entrance="bottom"
        rows={[
          { logo: "raydium", name: "Raydium", detail: "Lowest quote", value: 214.38, badge: "Best", winner: true },
          { logo: "orca", name: "Orca", detail: "+$0.14", value: 214.52, badge: "High" },
          { logo: "meteora", name: "Meteora", detail: "+$0.26", value: 214.64, badge: "High" },
        ]}
      />
      <OutsideCaption frame={frame} x={480} y={740} width={960} delay={108} color={colors.red} fontSize={58}>
        Same asset. Different prices.
      </OutsideCaption>
    </ProductOnlyScene>
  )
}

function BuyProductScene() {
  const frame = useCurrentFrame()
  const duration = s(5.7)
  const path = [
    { x: 1560, y: 720, f: 96 },
    { x: 1542, y: 358, f: 122 },
    { x: 1542, y: 358, f: 138 },
  ]
  return (
    <ProductOnlyScene duration={duration}>
      <PhoneShell frame={frame} x={420} y={95} delay={2}>
        <AppSwapScreen frame={frame} mode="buy" />
      </PhoneShell>
      <PricePanel
        frame={frame}
        x={1030}
        y={265}
        title="Buy price"
        mode="buy"
        delay={60}
        rows={[
          { logo: "raydium", name: "Raydium", detail: "Lowest quote", value: 214.38, badge: "Best", winner: true },
          { logo: "orca", name: "Orca", detail: "+$0.11", value: 214.49, badge: "High" },
          { logo: "meteora", name: "Meteora", detail: "+$0.18", value: 214.56, badge: "High" },
        ]}
      />
      <OutsideCaption frame={frame} x={1000} y={742} width={760} delay={128} fontSize={40}>
        Kove picks the lowest final price.
      </OutsideCaption>
      <Cursor frame={frame} path={path} visibleFrom={96} />
      <ClickRing frame={frame} x={1542} y={358} atFrame={138} />
    </ProductOnlyScene>
  )
}

function SellProductScene() {
  const frame = useCurrentFrame()
  const duration = s(5.9)
  const path = [
    { x: 1560, y: 720, f: 94 },
    { x: 1542, y: 358, f: 120 },
    { x: 1542, y: 358, f: 136 },
  ]
  return (
    <ProductOnlyScene duration={duration}>
      <PhoneShell frame={frame} x={420} y={95} delay={2}>
        <AppSwapScreen frame={frame} mode="sell" />
      </PhoneShell>
      <PricePanel
        frame={frame}
        x={1030}
        y={265}
        title="Sell price"
        mode="sell"
        delay={58}
        rows={[
          { logo: "orca", name: "Orca", detail: "Highest payout", value: 501.42, badge: "Best", winner: true },
          { logo: "raydium", name: "Raydium", detail: "-$0.37", value: 501.05, badge: "Low" },
          { logo: "meteora", name: "Meteora", detail: "-$0.62", value: 500.8, badge: "Low" },
        ]}
      />
      <OutsideCaption frame={frame} x={1000} y={742} width={760} delay={126} fontSize={40}>
        Kove picks the highest payout.
      </OutsideCaption>
      <Cursor frame={frame} path={path} visibleFrom={94} />
      <ClickRing frame={frame} x={1542} y={358} atFrame={136} />
    </ProductOnlyScene>
  )
}

function PathPill({ logo, label, delay, frame }: { logo: LogoKey; label: string; delay: number; frame: number }) {
  return (
    <div
      style={{
        ...rise(frame, delay, 20),
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        height: 62,
        padding: "0 18px",
        border: `1px solid ${colors.borderSoft}`,
        borderRadius: 16,
        background: colors.surface,
        boxShadow: "0 18px 42px rgba(26,25,23,0.08)",
      }}
    >
      <LogoAsset logo={logo} size={34} />
      <strong style={{ fontSize: 17, fontWeight: 780 }}>{label}</strong>
    </div>
  )
}

function CrossProductScene() {
  const frame = useCurrentFrame()
  const duration = s(6.5)
  return (
    <ProductOnlyScene duration={duration}>
      <PhoneShell frame={frame} x={355} y={95} delay={0} entrance="cinematic">
        <AppSwapScreen frame={frame} mode="cross" />
      </PhoneShell>
      <div
        style={{
          position: "absolute",
          left: 920,
          top: 285,
          width: 760,
          padding: 26,
          border: `1px solid ${colors.border}`,
          borderRadius: 28,
          background: "rgba(255,255,255,0.94)",
          boxShadow: "0 34px 90px rgba(26,25,23,0.14)",
          ...rise(frame, 72, 30),
        }}
      >
        <span style={{ display: "block", color: colors.green, fontSize: 13, fontWeight: 820, letterSpacing: 1, textTransform: "uppercase" }}>Price check</span>
        <strong style={{ display: "block", marginTop: 8, fontSize: 38, lineHeight: 1, fontWeight: 780, letterSpacing: "-0.055em" }}>Cross asset price check</strong>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginTop: 26 }}>
          <PathPill frame={frame} delay={88} logo="apple" label="AAPLx" />
          <PathPill frame={frame} delay={96} logo="raydium" label="Raydium" />
          <PathPill frame={frame} delay={104} logo="usdc" label="USDC" />
          <PathPill frame={frame} delay={112} logo="orca" label="Orca" />
          <PathPill frame={frame} delay={120} logo="paxg" label="PAXG" />
        </div>
        <div
          style={{
            height: 0,
            overflow: "hidden",
          }}
        >
        </div>
      </div>
      <OutsideCaption frame={frame} x={900} y={742} width={820} delay={136} fontSize={44}>
        One swap. One final price.
      </OutsideCaption>
    </ProductOnlyScene>
  )
}

function HeroPhoneScreen() {
  return (
    <div style={{ display: "flex", height: "100%", flexDirection: "column" }}>
      <div style={{ margin: "4px 0 15px" }}>
        <span style={{ display: "block", color: colors.muted, fontSize: 11, fontWeight: 740, letterSpacing: 0.8, textTransform: "uppercase" }}>2 issuers · 3 DEXs compared</span>
        <strong style={{ display: "block", marginTop: 5, fontSize: 28, lineHeight: 1.04, fontWeight: 760, letterSpacing: 0 }}>Best price for AAPLx</strong>
      </div>
      <div style={{ display: "grid", gap: 8, position: "relative" }}>
        <TokenCard frame={100} delay={0} label="You pay" amount={500} token="USDC" logo="usdc" detail="Balance 2,840.42 USDC" />
        <SwapDirection />
        <TokenCard frame={100} delay={0} label="You receive" amount={2.3321} token="AAPLx" logo="apple" detail="Apple xStock via Backed" selected />
      </div>
      <div
        style={{
          marginTop: 16,
          padding: 14,
          border: `1px solid ${colors.borderSoft}`,
          borderRadius: 16,
          background: colors.surface,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
          <span style={{ color: colors.muted, fontSize: 11, fontWeight: 740, textTransform: "uppercase" }}>Best route</span>
          <strong style={{ color: colors.green, fontSize: 12, fontWeight: 820 }}>Optimized</strong>
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: colors.green, fontSize: 13, fontWeight: 780 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><LogoAsset logo="xstocks" size={24} /> xStocks</span>
            <strong>$214.38</strong>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: colors.ink, fontSize: 13, fontWeight: 760 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><LogoAsset logo="raydium" size={24} /> Raydium</span>
            <strong>0.15% fee</strong>
          </div>
        </div>
      </div>
      <div
        style={{
          display: "grid",
          width: "100%",
          height: 54,
          marginTop: "auto",
          placeItems: "center",
          borderRadius: 14,
          background: colors.ink,
          color: "#fff",
          fontSize: 15,
          fontWeight: 800,
        }}
      >
        Swap now
      </div>
    </div>
  )
}

function EndProductScene() {
  const frame = useCurrentFrame()
  const duration = s(5.7)
  const leftLive = at(frame, 8, 34)
  const phoneLive = at(frame, 20, 48)
  return (
    <ProductOnlyScene duration={duration}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 960,
          height: "100%",
          opacity: leftLive,
          transform: `translate3d(${interpolate(leftLive, [0, 1], [-42, 0], clamp)}px, 0, 0)`,
        }}
      >
        <div style={{ position: "absolute", left: 140, top: 245, width: 650 }}>
          <Img src={koveWordmark} style={{ width: 156, height: "auto", marginBottom: 44 }} />
          <strong style={{ display: "block", color: colors.ink, fontSize: 86, lineHeight: 0.96, fontWeight: 820, letterSpacing: 0 }}>
            Trade any RWA.
            <br />
            At Best Price.
          </strong>
          <p style={{ margin: "34px 0 0", color: colors.muted, fontSize: 30, lineHeight: 1.2, fontWeight: 560 }}>
            Kove finds the best issuer and the best DEX for every RWA trade.
          </p>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 960,
          top: 0,
          width: 960,
          height: "100%",
          opacity: phoneLive,
          transform: `translate3d(${interpolate(phoneLive, [0, 1], [42, 0], clamp)}px, 0, 0)`,
        }}
      >
        <PhoneShell frame={frame} x={265} y={125} scale={0.88} delay={20}>
          <HeroPhoneScreen />
        </PhoneShell>
      </div>
    </ProductOnlyScene>
  )
}

export function KoveProductDemo45() {
  return (
    <AbsoluteFill style={{ background: colors.bg }}>
      <Sequence from={s(0)} durationInFrames={s(2.7)}>
        <TextOnlyScene duration={s(2.7)} lines={["RWA market is broken"]} />
      </Sequence>
      <Sequence from={s(2.7)} durationInFrames={s(3)}>
        <TextOnlyScene duration={s(3)} lines={["Assets can have different values", "over DEXs"]} />
      </Sequence>
      <Sequence from={s(5.7)} durationInFrames={s(5.5)}>
        <CompareProductScene />
      </Sequence>
      <Sequence from={s(11.2)} durationInFrames={s(2.5)}>
        <TextOnlyScene duration={s(2.5)} lines={["Price gaps leak money"]} redAccent />
      </Sequence>
      <Sequence from={s(13.7)} durationInFrames={s(0.6)}>
        <BlankScene duration={s(0.6)} />
      </Sequence>
      <Sequence from={s(14.3)} durationInFrames={s(1.4)}>
        <TextOnlyScene duration={s(1.4)} lines={["Presenting"]} />
      </Sequence>
      <Sequence from={s(15.7)} durationInFrames={s(0.4)}>
        <BlankScene duration={s(0.4)} />
      </Sequence>
      <Sequence from={s(16.1)} durationInFrames={s(2.5)}>
        <TextOnlyScene duration={s(2.5)} lines={["Best issuer. Best DEX. One final price."]} showLogo />
      </Sequence>
      <Sequence from={s(18.6)} durationInFrames={s(2.4)}>
        <TextOnlyScene duration={s(2.4)} lines={["Buy at lowest prices"]} />
      </Sequence>
      <Sequence from={s(21)} durationInFrames={s(5.7)}>
        <BuyProductScene />
      </Sequence>
      <Sequence from={s(26.7)} durationInFrames={s(2.4)}>
        <TextOnlyScene duration={s(2.4)} lines={["Sell at highest prices"]} />
      </Sequence>
      <Sequence from={s(29.1)} durationInFrames={s(5.9)}>
        <SellProductScene />
      </Sequence>
      <Sequence from={s(35)} durationInFrames={s(2.6)}>
        <TextOnlyScene duration={s(2.6)} lines={["Cross asset swaps", "at best prices"]} />
      </Sequence>
      <Sequence from={s(37.6)} durationInFrames={s(6.5)}>
        <CrossProductScene />
      </Sequence>
      <Sequence from={s(44.1)} durationInFrames={s(5.2)}>
        <InterfaceShowcaseScene />
      </Sequence>
      <Sequence from={s(49.3)} durationInFrames={s(5.7)}>
        <EndProductScene />
      </Sequence>
      <Audio src={staticFile("kove-product-demo-music.mp3")} volume={0.18} />
    </AbsoluteFill>
  )
}
