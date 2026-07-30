import type { CSSProperties, ReactNode } from "react"
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion"

import koveWordmark from "../assets/kove-wordmark.png"
import "./KoveInvestorDemo60.css"

const FPS = 30

const theme = {
  bg: "#fafaf8",
  surface: "#ffffff",
  surfaceSoft: "#f3f3ef",
  ink: "#1a1917",
  muted: "#5c5a54",
  faint: "#9a978e",
  border: "#eeeeee",
  borderStrong: "#d9d9d4",
  green: "#3b6d11",
  greenSoft: "#eaf3de",
  red: "#a32d2d",
  amber: "#c9a227",
  blue: "#2775ca",
}

const marks: Record<string, string> = {
  AAPLx: "video-assets/apple.svg",
  NVDAx: "video-assets/xstocks.jpg",
  PAXG: "video-assets/paxg.png",
  GOLD: "video-assets/paxg.png",
  ONDO: "video-assets/ondo.png",
  USDC: "video-assets/usdc.png",
  syrupUSDC: "video-assets/syrup.png",
  Raydium: "video-assets/raydium.jpg",
  Orca: "video-assets/orca.png",
  Meteora: "video-assets/meteora.jpeg",
  Estate: "video-assets/realestate.png",
}

const s = (seconds: number) => Math.round(seconds * FPS)

const clamp = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
}

const out = Easing.bezier(0.16, 1, 0.3, 1)
const sharp = Easing.bezier(0.76, 0, 0.24, 1)

function p(frame: number, start: number, end: number, easing = out) {
  return interpolate(frame, [start, end], [0, 1], {
    ...clamp,
    easing,
  })
}

function rev(frame: number, start: number, end: number) {
  return interpolate(frame, [start, end], [1, 0], clamp)
}

function enter(frame: number, delay = 0, distance = 26): CSSProperties {
  const progress = p(frame, delay - 18, delay + 18)
  return {
    opacity: progress,
    translate: `0 ${interpolate(progress, [0, 1], [distance, 0], clamp)}px`,
    scale: interpolate(progress, [0, 1], [0.985, 1], clamp),
  }
}

function sceneOpacity(frame: number, duration: number) {
  return rev(frame, duration - 12, duration)
}

function Wordmark({ width = 138, invert = false }: { width?: number; invert?: boolean }) {
  return (
    <Img
      src={koveWordmark}
      style={{
        width,
        height: "auto",
        filter: invert ? "invert(1)" : undefined,
      }}
    />
  )
}

function AssetLogo({ symbol, size = 48 }: { symbol: string; size?: number }) {
  const src = marks[symbol]
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(10, size * 0.26),
        border: `1px solid ${theme.border}`,
        background: theme.surface,
        display: "grid",
        placeItems: "center",
        overflow: "hidden",
        flex: `0 0 ${size}px`,
      }}
    >
      {src ? (
        <Img
          src={staticFile(src)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            padding: symbol === "AAPLx" ? size * 0.22 : symbol === "USDC" ? size * 0.08 : 0,
          }}
        />
      ) : (
        <span style={{ color: theme.ink, fontSize: size * 0.34, fontWeight: 800 }}>{symbol.slice(0, 2)}</span>
      )}
    </div>
  )
}

function AppBackground({ frame, dark = false }: { frame: number; dark?: boolean }) {
  const drift = frame * 0.32
  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        background: dark ? theme.ink : theme.bg,
        color: dark ? "#fff" : theme.ink,
        fontFamily: '"Geist Variable", Geist, Inter, system-ui, sans-serif',
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: -80,
          opacity: dark ? 0.08 : 0.65,
          backgroundImage:
            `linear-gradient(${dark ? "rgba(255,255,255,0.055)" : "rgba(26,25,23,0.045)"} 1px, transparent 1px),` +
            `linear-gradient(90deg, ${dark ? "rgba(255,255,255,0.055)" : "rgba(26,25,23,0.045)"} 1px, transparent 1px)`,
          backgroundSize: "72px 72px",
          translate: `${-(drift % 72)}px ${-((drift * 0.55) % 72)}px`,
          maskImage: "radial-gradient(circle at 50% 52%, black 0%, transparent 75%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 720,
          height: 720,
          borderRadius: "50%",
          right: -190,
          top: -250,
          background: dark ? "rgba(234,243,222,0.08)" : "rgba(234,243,222,0.86)",
          filter: "blur(8px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          width: 520,
          height: 520,
          borderRadius: "50%",
          left: -160,
          bottom: -220,
          background: dark ? "rgba(59,109,17,0.18)" : "rgba(255,255,255,0.72)",
          filter: "blur(16px)",
        }}
      />
    </AbsoluteFill>
  )
}

function TopChrome({ frame, dark = false, label }: { frame: number; dark?: boolean; label: string }) {
  return (
    <div
      style={{
        position: "absolute",
        top: 44,
        left: 70,
        right: 70,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        color: dark ? "rgba(255,255,255,0.62)" : theme.muted,
        fontSize: 17,
        fontWeight: 700,
        letterSpacing: 1.4,
        textTransform: "uppercase",
        ...enter(frame, 0, -14),
      }}
    >
      <Wordmark invert={dark} />
      <span>{label}</span>
    </div>
  )
}

function SceneFrame({
  children,
  frame,
  duration,
  dark = false,
  label = "Tokenized markets",
}: {
  children: ReactNode
  frame: number
  duration: number
  dark?: boolean
  label?: string
}) {
  return (
    <AbsoluteFill
      style={{
        opacity: sceneOpacity(frame, duration),
        overflow: "hidden",
        fontFamily: '"Geist Variable", Geist, Inter, system-ui, sans-serif',
      }}
    >
      <AppBackground frame={frame} dark={dark} />
      <TopChrome frame={frame} dark={dark} label={label} />
      {children}
    </AbsoluteFill>
  )
}

function TitleBlock({
  frame,
  title,
  kicker,
  x = 96,
  y = 196,
  width = 760,
  size = 104,
  dark = false,
}: {
  frame: number
  title: string
  kicker?: string
  x?: number
  y?: number
  width?: number
  size?: number
  dark?: boolean
}) {
  return (
    <div style={{ position: "absolute", left: x, top: y, width }}>
      {kicker ? (
        <div
          style={{
            ...enter(frame, 0, 18),
            marginBottom: 18,
            color: dark ? theme.greenSoft : theme.green,
            fontSize: 22,
            lineHeight: 1,
            fontWeight: 820,
            letterSpacing: 1.4,
            textTransform: "uppercase",
          }}
        >
          {kicker}
        </div>
      ) : null}
      <div
        style={{
          ...enter(frame, 3, 34),
          color: dark ? "#ffffff" : theme.ink,
          fontSize: size,
          lineHeight: 0.93,
          fontWeight: 860,
          letterSpacing: -1.8,
        }}
      >
        {title}
      </div>
    </div>
  )
}

function MetricTape({ frame, dark = false }: { frame: number; dark?: boolean }) {
  const items = ["AAPLx", "PAXG", "ONDO", "USDC", "syrupUSDC", "Estate", "NVDAx", "GOLD"]
  const offset = -((frame * 3.2) % 460)
  return (
    <div
      style={{
        position: "absolute",
        left: -40,
        right: -40,
        bottom: 62,
        height: 76,
        display: "flex",
        gap: 12,
        alignItems: "center",
        translate: `${offset}px 0`,
        opacity: 0.92,
      }}
    >
      {[...items, ...items, ...items].map((symbol, index) => (
        <div
          key={`${symbol}-${index}`}
          style={{
            height: 56,
            minWidth: 170,
            padding: "8px 14px",
            borderRadius: 999,
            border: `1px solid ${dark ? "rgba(255,255,255,0.12)" : theme.border}`,
            background: dark ? "rgba(255,255,255,0.06)" : "rgba(255,255,255,0.82)",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <AssetLogo symbol={symbol} size={34} />
          <span style={{ color: dark ? "#fff" : theme.ink, fontSize: 18, fontWeight: 780 }}>{symbol}</span>
        </div>
      ))}
    </div>
  )
}

function MarketCard({
  frame,
  symbol,
  name,
  value,
  delay,
  x,
  y,
  rotate = 0,
}: {
  frame: number
  symbol: string
  name: string
  value: string
  delay: number
  x: number
  y: number
  rotate?: number
}) {
  const pulse = interpolate((frame + delay * 3) % 54, [0, 14, 54], [1, 1.015, 1], clamp)
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 310,
        padding: 18,
        borderRadius: 8,
        background: "rgba(255,255,255,0.9)",
        border: `1px solid ${theme.border}`,
        boxShadow: "0 24px 70px rgba(26,25,23,0.08)",
        rotate: `${rotate}deg`,
        scale: pulse,
        ...enter(frame, delay, 46),
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 13 }}>
        <AssetLogo symbol={symbol} size={52} />
        <div>
          <strong style={{ display: "block", color: theme.ink, fontSize: 25, lineHeight: 1 }}>{symbol}</strong>
          <span style={{ color: theme.muted, fontSize: 13, fontWeight: 650 }}>{name}</span>
        </div>
      </div>
      <div style={{ marginTop: 18, display: "flex", justifyContent: "space-between", alignItems: "end" }}>
        <span style={{ color: theme.faint, fontSize: 12, fontWeight: 750, textTransform: "uppercase" }}>24/7 market</span>
        <strong style={{ color: theme.green, fontSize: 22 }}>{value}</strong>
      </div>
    </div>
  )
}

function IntroScene() {
  const frame = useCurrentFrame()
  const duration = s(4)
  return (
    <SceneFrame frame={frame} duration={duration} label="Investor demo">
      <TitleBlock frame={frame} kicker="RWA markets" title="TOKENIZED ASSETS ARE HERE" width={920} size={112} />
      <MarketCard frame={frame} symbol="AAPLx" name="Apple xStock" value="+1.24%" delay={6} x={1040} y={194} rotate={-3} />
      <MarketCard frame={frame} symbol="PAXG" name="Tokenized gold" value="$3,284" delay={10} x={1270} y={382} rotate={3} />
      <MarketCard frame={frame} symbol="ONDO" name="Tokenized yield" value="$0.81" delay={14} x={1000} y={600} rotate={2} />
      <MarketCard frame={frame} symbol="USDC" name="Stable settlement" value="$1.00" delay={18} x={1340} y={690} rotate={-4} />
      <MetricTape frame={frame} />
    </SceneFrame>
  )
}

function FragmentCard({
  frame,
  title,
  rows,
  delay,
  x,
  y,
  width = 360,
  active = false,
}: {
  frame: number
  title: string
  rows: string[]
  delay: number
  x: number
  y: number
  width?: number
  active?: boolean
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        padding: 18,
        borderRadius: 8,
        background: active ? theme.ink : theme.surface,
        color: active ? "#fff" : theme.ink,
        border: active ? `1px solid rgba(255,255,255,0.16)` : `1px solid ${theme.border}`,
        boxShadow: "0 22px 70px rgba(26,25,23,0.08)",
        ...enter(frame, delay, 36),
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 15 }}>
        <strong style={{ fontSize: 18 }}>{title}</strong>
        <span style={{ color: active ? theme.greenSoft : theme.red, fontSize: 12, fontWeight: 850 }}>FRAGMENTED</span>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        {rows.map((row) => (
          <div
            key={row}
            style={{
              height: 40,
              borderRadius: 8,
              background: active ? "rgba(255,255,255,0.08)" : theme.surfaceSoft,
              display: "flex",
              alignItems: "center",
              padding: "0 12px",
              color: active ? "rgba(255,255,255,0.68)" : theme.muted,
              fontSize: 14,
              fontWeight: 700,
            }}
          >
            {row}
          </div>
        ))}
      </div>
    </div>
  )
}

function ProblemScene() {
  const frame = useCurrentFrame()
  const duration = s(5)
  return (
    <SceneFrame frame={frame} duration={duration} label="Current market">
      <TitleBlock frame={frame} title="THE MARKET IS NOT READY" width={820} size={118} />
      <FragmentCard frame={frame} title="Issuer pages" rows={["Backed", "xStocks", "PAXG", "Ondo"]} delay={4} x={930} y={170} />
      <FragmentCard frame={frame} title="DEX quotes" rows={["Raydium 0.15%", "Orca 0.29%", "Meteora 0.18%"]} delay={8} x={1270} y={292} />
      <FragmentCard frame={frame} title="Portfolio" rows={["Stocks", "Gold", "Yield", "Stable assets"]} delay={12} x={990} y={568} active />
      <div
        style={{
          position: "absolute",
          left: 96,
          bottom: 130,
          width: 640,
          color: theme.muted,
          fontSize: 34,
          lineHeight: 1.22,
          fontWeight: 650,
          ...enter(frame, 16, 24),
        }}
      >
        Exposure is global. Execution still feels scattered.
      </div>
    </SceneFrame>
  )
}

function FractureScene() {
  const frame = useCurrentFrame()
  const duration = s(6)
  const beats = [
    { text: "ISSUERS ARE FRAGMENTED", y: 238, delay: 0 },
    { text: "LIQUIDITY IS FRAGMENTED", y: 432, delay: 40 },
    { text: "ROUTES ARE FRAGMENTED", y: 626, delay: 80 },
  ]
  return (
    <SceneFrame frame={frame} duration={duration} dark label="The gap">
      {beats.map((beat, index) => {
        const live = p(frame, beat.delay, beat.delay + 10, sharp)
        return (
          <div
            key={beat.text}
            style={{
              position: "absolute",
              left: 96,
              right: 96,
              top: beat.y,
              height: 130,
              borderTop: "1px solid rgba(255,255,255,0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              opacity: live,
              translate: `${interpolate(live, [0, 1], [-48, 0], clamp)}px 0`,
            }}
          >
            <span style={{ color: "#fff", fontSize: 76, lineHeight: 1, fontWeight: 860, letterSpacing: -1.1 }}>{beat.text}</span>
            <span
              style={{
                color: index === 2 ? theme.greenSoft : "rgba(255,255,255,0.4)",
                fontSize: 26,
                fontWeight: 850,
                letterSpacing: 1.5,
              }}
            >
              0{index + 1}
            </span>
          </div>
        )
      })}
      <MetricTape frame={frame} dark />
    </SceneFrame>
  )
}

function ResetScene() {
  const frame = useCurrentFrame()
  const duration = s(4)
  return (
    <SceneFrame frame={frame} duration={duration} label="Kove">
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "grid",
          placeItems: "center",
        }}
      >
        <div style={{ textAlign: "center", ...enter(frame, 2, 34) }}>
          <Wordmark width={260} />
          <div
            style={{
              marginTop: 38,
              color: theme.ink,
              fontSize: 92,
              lineHeight: 0.98,
              fontWeight: 860,
              letterSpacing: -1.4,
            }}
          >
            FIXES THE
            <br />
            TRADING LAYER
          </div>
          <div style={{ marginTop: 28, color: theme.green, fontSize: 26, fontWeight: 780 }}>
            Best issuer. Best DEX. One interface.
          </div>
        </div>
      </div>
    </SceneFrame>
  )
}

function PhoneShell({
  frame,
  children,
  x = 1160,
  y = 110,
  active = "Home",
}: {
  frame: number
  children: ReactNode
  x?: number
  y?: number
  active?: "Home" | "Swap" | "Portfolio"
}) {
  const float = Math.sin(frame / 42) * 6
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
        background: theme.ink,
        boxShadow: "0 44px 90px rgba(26,25,23,0.18), inset 0 0 0 1px rgba(255,255,255,0.08)",
        translate: `0 ${float}px`,
        ...enter(frame, 0, 44),
      }}
    >
      <div
        style={{
          height: "100%",
          borderRadius: 46,
          overflow: "hidden",
          background: theme.bg,
          color: theme.ink,
          position: "relative",
        }}
      >
        <div
          style={{
            height: 34,
            background: theme.ink,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 25px",
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          <span>9:41</span>
          <span
            style={{
              position: "absolute",
              left: "50%",
              top: 9,
              width: 86,
              height: 20,
              marginLeft: -43,
              borderRadius: 999,
              background: "#000",
            }}
          />
          <span>5G</span>
        </div>
        <div
          style={{
            height: 66,
            padding: "0 24px",
            background: theme.ink,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Wordmark width={96} invert />
          <div style={{ width: 34, height: 34, borderRadius: "50%", background: "rgba(255,255,255,0.12)" }} />
        </div>
        <div style={{ height: 668, padding: "22px 22px 0" }}>{children}</div>
        <div
          style={{
            position: "absolute",
            left: 18,
            right: 18,
            bottom: 16,
            height: 56,
            borderRadius: 26,
            background: "rgba(255,255,255,0.94)",
            border: `1px solid ${theme.border}`,
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            alignItems: "center",
            color: theme.faint,
            fontSize: 12,
            fontWeight: 820,
          }}
        >
          {(["Home", "Swap", "Portfolio"] as const).map((item) => (
            <span key={item} style={{ textAlign: "center", color: active === item ? theme.ink : theme.faint }}>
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
  value,
  delay,
  selected = false,
}: {
  frame: number
  symbol: string
  name: string
  value: string
  delay: number
  selected?: boolean
}) {
  return (
    <div
      style={{
        minHeight: 74,
        borderRadius: 8,
        padding: "12px 13px",
        display: "grid",
        gridTemplateColumns: "46px 1fr auto",
        gap: 12,
        alignItems: "center",
        background: selected ? theme.ink : theme.surface,
        color: selected ? "#fff" : theme.ink,
        border: selected ? `1px solid rgba(234,243,222,0.38)` : `1px solid ${theme.border}`,
        marginBottom: 10,
        ...enter(frame, delay, 18),
      }}
    >
      <AssetLogo symbol={symbol} size={46} />
      <div>
        <strong style={{ display: "block", fontSize: 18, lineHeight: 1 }}>{symbol}</strong>
        <span style={{ color: selected ? "rgba(255,255,255,0.58)" : theme.muted, fontSize: 12, fontWeight: 640 }}>{name}</span>
      </div>
      <strong style={{ color: selected ? theme.greenSoft : theme.green, fontSize: 15 }}>{value}</strong>
    </div>
  )
}

function DiscoverPhone({ frame }: { frame: number }) {
  return (
    <>
      <div style={{ ...enter(frame, 0, 18), marginBottom: 15 }}>
        <div style={{ color: theme.muted, fontSize: 13, fontWeight: 760, marginBottom: 6 }}>Markets</div>
        <div style={{ fontSize: 30, lineHeight: 1, fontWeight: 860 }}>Trade any RWA</div>
      </div>
      <div
        style={{
          ...enter(frame, 2, 14),
          height: 44,
          borderRadius: 8,
          border: `1px solid ${theme.border}`,
          background: theme.surface,
          display: "flex",
          alignItems: "center",
          padding: "0 14px",
          color: theme.muted,
          fontSize: 13,
          fontWeight: 720,
          marginBottom: 13,
        }}
      >
        Search stocks, gold, yield
      </div>
      <div style={{ display: "flex", gap: 7, marginBottom: 13, ...enter(frame, 4, 12) }}>
        {["All", "Stocks", "Gold", "Yield"].map((item, index) => (
          <span
            key={item}
            style={{
              padding: "8px 10px",
              borderRadius: 999,
              background: index === 0 ? theme.ink : theme.surface,
              color: index === 0 ? "#fff" : theme.muted,
              border: `1px solid ${index === 0 ? theme.ink : theme.border}`,
              fontSize: 11,
              fontWeight: 820,
            }}
          >
            {item}
          </span>
        ))}
      </div>
      <AssetRow frame={frame} symbol="AAPLx" name="Apple xStock" value="$214.38" delay={5} selected />
      <AssetRow frame={frame} symbol="PAXG" name="Pax Gold" value="$3,284" delay={8} />
      <AssetRow frame={frame} symbol="ONDO" name="Ondo Finance" value="$0.81" delay={11} />
      <AssetRow frame={frame} symbol="syrupUSDC" name="Yield USDC" value="8.4% APY" delay={14} />
    </>
  )
}

function VerifyPhone({ frame }: { frame: number }) {
  const score = Math.round(interpolate(frame, [12, 54], [0, 96], clamp))
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 13, marginBottom: 18, ...enter(frame, 0, 18) }}>
        <AssetLogo symbol="AAPLx" size={54} />
        <div>
          <div style={{ color: theme.muted, fontSize: 12, fontWeight: 780 }}>Selected asset</div>
          <strong style={{ fontSize: 31, lineHeight: 1 }}>AAPLx</strong>
        </div>
      </div>
      <div
        style={{
          ...enter(frame, 3, 16),
          borderRadius: 8,
          background: theme.surface,
          border: `1px solid ${theme.border}`,
          padding: 16,
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 14 }}>
          <span style={{ color: theme.muted, fontSize: 13, fontWeight: 760 }}>Issuer readiness</span>
          <strong style={{ color: theme.green, fontSize: 22 }}>{score}%</strong>
        </div>
        <div style={{ height: 8, borderRadius: 999, background: theme.surfaceSoft, overflow: "hidden" }}>
          <div style={{ width: `${score}%`, height: "100%", borderRadius: 999, background: theme.green }} />
        </div>
      </div>
      {[
        ["Issuer", "xStocks"],
        ["Backing", "Apple exposure"],
        ["Venue", "Solana DEX liquidity"],
        ["Risk", "Route ready"],
      ].map(([label, value], index) => (
        <div
          key={label}
          style={{
            ...enter(frame, 6 + index * 4, 14),
            height: 58,
            borderRadius: 8,
            padding: "0 14px",
            background: index === 3 ? theme.greenSoft : theme.surface,
            border: `1px solid ${index === 3 ? "rgba(59,109,17,0.24)" : theme.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 10,
          }}
        >
          <span style={{ color: theme.muted, fontSize: 13, fontWeight: 760 }}>{label}</span>
          <strong style={{ color: index === 3 ? theme.green : theme.ink, fontSize: 15 }}>{value}</strong>
        </div>
      ))}
    </>
  )
}

function RoutePhone({ frame }: { frame: number }) {
  const routeWidth = interpolate(frame, [20, 62], [10, 100], clamp)
  return (
    <>
      <div style={{ ...enter(frame, 0, 16), marginBottom: 16 }}>
        <div style={{ color: theme.muted, fontSize: 13, fontWeight: 760, marginBottom: 5 }}>Route engine</div>
        <div style={{ fontSize: 30, lineHeight: 1, fontWeight: 860 }}>Best execution</div>
      </div>
      <div
        style={{
          ...enter(frame, 3, 16),
          borderRadius: 8,
          background: theme.ink,
          color: "#fff",
          padding: 16,
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 13 }}>
          <span style={{ color: "rgba(255,255,255,0.62)", fontSize: 13, fontWeight: 760 }}>USDC to AAPLx</span>
          <span style={{ color: theme.greenSoft, fontSize: 13, fontWeight: 840 }}>LIVE</span>
        </div>
        <div style={{ height: 7, borderRadius: 999, background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
          <div style={{ width: `${routeWidth}%`, height: "100%", background: theme.greenSoft, borderRadius: 999 }} />
        </div>
      </div>
      {[
        ["xStocks", "Best issuer", "214.38"],
        ["Raydium", "Best DEX", "0.15% impact"],
        ["Orca", "Backup route", "0.29% impact"],
        ["Meteora", "Deep pool", "0.18% impact"],
      ].map(([symbol, label, value], index) => (
        <div
          key={symbol}
          style={{
            ...enter(frame, 7 + index * 5, 14),
            minHeight: 67,
            borderRadius: 8,
            border: `1px solid ${index === 1 ? "rgba(59,109,17,0.34)" : theme.border}`,
            background: index === 1 ? theme.greenSoft : theme.surface,
            padding: "10px 12px",
            display: "grid",
            gridTemplateColumns: "42px 1fr auto",
            alignItems: "center",
            gap: 11,
            marginBottom: 10,
          }}
        >
          <AssetLogo symbol={symbol} size={42} />
          <div>
            <strong style={{ display: "block", fontSize: 15 }}>{symbol}</strong>
            <span style={{ color: theme.muted, fontSize: 12, fontWeight: 700 }}>{label}</span>
          </div>
          <span style={{ color: index === 1 ? theme.green : theme.muted, fontSize: 12, fontWeight: 840 }}>{value}</span>
        </div>
      ))}
    </>
  )
}

function SwapPhone({ frame }: { frame: number }) {
  const done = frame > 128
  return (
    <>
      <div style={{ ...enter(frame, 0, 16), display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <AssetLogo symbol="AAPLx" size={50} />
        <div>
          <div style={{ color: theme.muted, fontSize: 13, fontWeight: 760 }}>Swap quote</div>
          <strong style={{ fontSize: 31, lineHeight: 1 }}>Buy AAPLx</strong>
        </div>
      </div>
      <SwapAmount frame={frame} delay={4} label="You pay" symbol="USDC" amount="500.00" sub="USDC balance 2,840.42" />
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          background: theme.ink,
          color: "#fff",
          margin: "-5px auto",
          position: "relative",
          zIndex: 2,
          ...enter(frame, 10, 12),
        }}
      >
        ↓
      </div>
      <SwapAmount frame={frame} delay={14} label="You receive" symbol="AAPLx" amount="2.3321" sub="via xStocks + Raydium" />
      <div
        style={{
          ...enter(frame, 24, 18),
          marginTop: 18,
          height: 58,
          borderRadius: 8,
          background: done ? theme.green : theme.ink,
          color: "#fff",
          display: "grid",
          placeItems: "center",
          fontSize: 17,
          fontWeight: 840,
        }}
      >
        {done ? "Swap confirmed" : "Preview swap"}
      </div>
    </>
  )
}

function SwapAmount({
  frame,
  delay,
  label,
  symbol,
  amount,
  sub,
}: {
  frame: number
  delay: number
  label: string
  symbol: string
  amount: string
  sub: string
}) {
  return (
    <div
      style={{
        ...enter(frame, delay, 16),
        borderRadius: 8,
        background: theme.surface,
        border: `1px solid ${theme.border}`,
        padding: 16,
        minHeight: 128,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", color: theme.muted, fontSize: 13, fontWeight: 760 }}>
        <span>{label}</span>
        <span>{symbol}</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 18 }}>
        <strong style={{ fontSize: 34, letterSpacing: -0.8 }}>{amount}</strong>
        <AssetLogo symbol={symbol} size={46} />
      </div>
      <div style={{ color: theme.muted, marginTop: 10, fontSize: 12, fontWeight: 670 }}>{sub}</div>
    </div>
  )
}

function PortfolioPhone({ frame }: { frame: number }) {
  const rows = [
    ["Stocks", "$12,840", 44],
    ["Gold", "$4,320", 18],
    ["Yield", "$6,180", 25],
    ["Stable", "$3,210", 13],
  ] as const
  return (
    <>
      <div style={{ ...enter(frame, 0, 16), marginBottom: 18 }}>
        <div style={{ color: theme.muted, fontSize: 13, fontWeight: 760 }}>Portfolio</div>
        <div style={{ fontSize: 34, lineHeight: 1, fontWeight: 860 }}>$26,550</div>
        <div style={{ color: theme.green, fontSize: 13, fontWeight: 800, marginTop: 7 }}>+2.41% today</div>
      </div>
      <div
        style={{
          ...enter(frame, 4, 16),
          height: 132,
          borderRadius: 8,
          background: theme.ink,
          marginBottom: 16,
          padding: 18,
          display: "flex",
          alignItems: "end",
          gap: 9,
        }}
      >
        {[34, 42, 39, 58, 64, 61, 75, 88, 84, 96, 91, 104].map((height, index) => (
          <div
            key={index}
            style={{
              width: 20,
              height: interpolate(frame, [8 + index * 2, 28 + index * 2], [4, height], clamp),
              borderRadius: 999,
              background: index > 6 ? theme.greenSoft : "rgba(255,255,255,0.22)",
            }}
          />
        ))}
      </div>
      {rows.map(([label, value, allocation], index) => (
        <div
          key={label}
          style={{
            ...enter(frame, 8 + index * 4, 14),
            height: 66,
            borderRadius: 8,
            background: theme.surface,
            border: `1px solid ${theme.border}`,
            padding: "0 14px",
            display: "grid",
            gridTemplateColumns: "1fr auto",
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <div>
            <strong style={{ display: "block", fontSize: 16 }}>{label}</strong>
            <div style={{ width: 170, height: 6, borderRadius: 999, background: theme.surfaceSoft, marginTop: 8 }}>
              <div style={{ width: `${allocation}%`, height: "100%", borderRadius: 999, background: theme.green }} />
            </div>
          </div>
          <strong style={{ color: theme.ink, fontSize: 17 }}>{value}</strong>
        </div>
      ))}
    </>
  )
}

function ProductScene({
  title,
  kicker,
  children,
  active,
  duration,
}: {
  title: string
  kicker: string
  children: (frame: number) => ReactNode
  active: "Home" | "Swap" | "Portfolio"
  duration: number
}) {
  const frame = useCurrentFrame()
  const proofCopy: Record<string, string> = {
    DISCOVER: "Browse every RWA category",
    VERIFY: "Issuer checks before the trade",
    ROUTE: "Best DEX route selected",
    SWAP: "Confirm in one flow",
    TRACK: "Portfolio stays unified",
  }
  return (
    <SceneFrame frame={frame} duration={duration} label="Product proof">
      <TitleBlock frame={frame} kicker={kicker} title={title} y={194} width={760} size={116} />
      <div
        style={{
          position: "absolute",
          left: 100,
          bottom: 150,
          width: 560,
          minHeight: 118,
          borderLeft: `6px solid ${theme.green}`,
          paddingLeft: 28,
          color: theme.ink,
          fontSize: 42,
          lineHeight: 1.05,
          fontWeight: 820,
          letterSpacing: -0.4,
          ...enter(frame, 12, 22),
        }}
      >
        {proofCopy[title]}
      </div>
      <PhoneShell frame={frame} active={active}>
        {children(frame)}
      </PhoneShell>
    </SceneFrame>
  )
}

function MontageScene() {
  const frame = useCurrentFrame()
  const duration = s(5)
  const words = ["DISCOVER", "VERIFY", "ROUTE", "SWAP", "TRACK"]
  return (
    <SceneFrame frame={frame} duration={duration} dark label="One workflow">
      <div
        style={{
          position: "absolute",
          left: 94,
          right: 94,
          top: 170,
          display: "grid",
          gap: 18,
        }}
      >
        {words.map((word, index) => (
          <div
            key={word}
            style={{
              height: 132,
              borderBottom: "1px solid rgba(255,255,255,0.13)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              opacity: p(frame, index * 16, index * 16 + 9, sharp),
              translate: `${interpolate(p(frame, index * 16, index * 16 + 9, sharp), [0, 1], [-36, 0], clamp)}px 0`,
            }}
          >
            <span style={{ color: "#fff", fontSize: 86, fontWeight: 860, letterSpacing: -1.2 }}>{word}</span>
            <span style={{ color: index === 4 ? theme.greenSoft : "rgba(255,255,255,0.34)", fontSize: 22, fontWeight: 840 }}>
              0{index + 1}
            </span>
          </div>
        ))}
      </div>
    </SceneFrame>
  )
}

function CloseScene() {
  const frame = useCurrentFrame()
  const duration = s(5)
  return (
    <SceneFrame frame={frame} duration={duration} label="Kove">
      <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", textAlign: "center" }}>
        <div style={{ ...enter(frame, 0, 28) }}>
          <div
            style={{
              color: theme.ink,
              fontSize: 88,
              lineHeight: 0.98,
              fontWeight: 860,
              letterSpacing: -1.2,
              marginBottom: 42,
            }}
          >
            THE ONCHAIN TRADING TERMINAL
            <br />
            FOR TOKENIZED MARKETS
          </div>
          <Wordmark width={270} />
          <div style={{ marginTop: 34, color: theme.green, fontSize: 33, fontWeight: 780 }}>kove.finance</div>
        </div>
      </div>
      <MetricTape frame={frame} />
    </SceneFrame>
  )
}

export function KoveInvestorDemo60() {
  return (
    <AbsoluteFill style={{ background: theme.bg }}>
      <Sequence from={s(0)} durationInFrames={s(4)}>
        <IntroScene />
      </Sequence>
      <Sequence from={s(4)} durationInFrames={s(5)}>
        <ProblemScene />
      </Sequence>
      <Sequence from={s(9)} durationInFrames={s(6)}>
        <FractureScene />
      </Sequence>
      <Sequence from={s(15)} durationInFrames={s(4)}>
        <ResetScene />
      </Sequence>
      <Sequence from={s(19)} durationInFrames={s(8)}>
        <ProductScene title="DISCOVER" kicker="Step 01" active="Home" duration={s(8)}>
          {(frame) => <DiscoverPhone frame={frame} />}
        </ProductScene>
      </Sequence>
      <Sequence from={s(27)} durationInFrames={s(8)}>
        <ProductScene title="VERIFY" kicker="Step 02" active="Home" duration={s(8)}>
          {(frame) => <VerifyPhone frame={frame} />}
        </ProductScene>
      </Sequence>
      <Sequence from={s(35)} durationInFrames={s(8)}>
        <ProductScene title="ROUTE" kicker="Step 03" active="Swap" duration={s(8)}>
          {(frame) => <RoutePhone frame={frame} />}
        </ProductScene>
      </Sequence>
      <Sequence from={s(43)} durationInFrames={s(7)}>
        <ProductScene title="SWAP" kicker="Step 04" active="Swap" duration={s(7)}>
          {(frame) => <SwapPhone frame={frame} />}
        </ProductScene>
      </Sequence>
      <Sequence from={s(50)} durationInFrames={s(5)}>
        <ProductScene title="TRACK" kicker="Step 05" active="Portfolio" duration={s(5)}>
          {(frame) => <PortfolioPhone frame={frame} />}
        </ProductScene>
      </Sequence>
      <Sequence from={s(55)} durationInFrames={s(2.5)}>
        <MontageScene />
      </Sequence>
      <Sequence from={s(57.5)} durationInFrames={s(2.5)}>
        <CloseScene />
      </Sequence>
    </AbsoluteFill>
  )
}
