import { memo, useEffect, useMemo, useState } from "react"
import { Image, StyleSheet, Text, View } from "react-native"
import { colors, radius } from "../theme"
import type { Stock } from "../types"

export function money(value: number | string, digits = 2) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return "—"
  return `$${numeric.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

export function compactNumber(value: number) {
  if (!Number.isFinite(value)) return "—"
  if (value >= 1_000_000_000_000) return `${(value / 1_000_000_000_000).toFixed(2)}T`
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`
  return String(Math.round(value))
}

export const StockMark = memo(function StockMark({ stock, size = 44 }: { stock: Stock; size?: number }) {
  const [logoFailed, setLogoFailed] = useState(false)
  useEffect(() => setLogoFailed(false), [stock.logoUrl])
  if (stock.logoUrl && /^https:\/\//.test(stock.logoUrl) && !logoFailed) return <Image source={{ uri: stock.logoUrl }} onError={() => setLogoFailed(true)} resizeMode="contain" fadeDuration={0} style={[styles.logoImage, { width: size, height: size, borderRadius: size / 3 }]} accessibilityLabel={`${stock.name} logo`} />
  return (
    <View style={[styles.mark, { width: size, height: size, borderRadius: size / 3 }]}>
      <Text style={[styles.markText, { fontSize: Math.max(11, size * 0.28) }]}>{stock.ticker.slice(0, 2)}</Text>
    </View>
  )
})

export const Sparkline = memo(function Sparkline({ points, positive }: { points: number[]; positive: boolean }) {
  const min = Math.min(...points)
  const range = Math.max(...points) - min || 1
  return (
    <View style={styles.sparkline}>
      {points.map((point, index) => (
        <View
          key={`${point}-${index}`}
          style={[styles.sparkBar, { height: 5 + ((point - min) / range) * 25, backgroundColor: positive ? colors.green : colors.red }]}
        />
      ))}
    </View>
  )
})

const MAX_CHART_POINTS = 64

function downsample(points: number[], limit = MAX_CHART_POINTS) {
  if (points.length <= limit) return points
  return Array.from({ length: limit }, (_, index) => points[Math.round(index * (points.length - 1) / (limit - 1))]!)
}

export function LineChart({ points, positive, height = 150 }: { points: number[]; positive: boolean; height?: number }) {
  const [width, setWidth] = useState(0)
  const sampledPoints = useMemo(() => downsample(points), [points])
  const color = positive ? colors.greenDeep : colors.red
  const pad = 6
  const min = Math.min(...sampledPoints)
  const max = Math.max(...sampledPoints)
  const span = max - min || 1
  const step = sampledPoints.length > 1 ? (width - pad * 2) / (sampledPoints.length - 1) : 0
  const coords = sampledPoints.map((point, index) => ({
    x: pad + index * step,
    y: height - pad - ((point - min) / span) * (height - pad * 2),
  }))

  return (
    <View style={{ height, width: "100%" }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 &&
        coords.slice(1).map((point, index) => {
          const prev = coords[index]!
          const dx = point.x - prev.x
          const dy = point.y - prev.y
          const length = Math.sqrt(dx * dx + dy * dy)
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI
          return (
            <View
              key={`seg-${index}`}
              style={{
                position: "absolute",
                left: prev.x + dx / 2 - length / 2,
                top: prev.y + dy / 2 - 1,
                width: length,
                height: 2,
                borderRadius: 1,
                backgroundColor: color,
                transform: [{ rotate: `${angle}deg` }],
              }}
            />
          )
        })}
      {width > 0 &&
        coords.map((point, index) => {
          const last = index === coords.length - 1
          return (
            <View
              key={`dot-${index}`}
              style={{
                position: "absolute",
                left: point.x - (last ? 3 : 2),
                top: point.y - (last ? 3 : 2),
                width: last ? 6 : 4,
                height: last ? 6 : 4,
                borderRadius: last ? 3 : 2,
                backgroundColor: color,
              }}
            />
          )
        })}
    </View>
  )
}

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <View style={[styles.logoMark, { width: size, height: size, borderRadius: radius }]}>
      <Text style={[styles.logoMarkText, { fontSize: size * 0.52 }]}>k</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  mark: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  logoImage: { backgroundColor: colors.surface },
  markText: { color: colors.text, fontWeight: "700" },
  sparkline: { width: 43, height: 30, flexDirection: "row", alignItems: "flex-end", gap: 1 },
  sparkBar: { width: 2, borderRadius: 2, opacity: 0.72 },
  logoMark: { backgroundColor: colors.green, alignItems: "center", justifyContent: "center" },
  logoMarkText: { color: colors.white, fontWeight: "700" },
})
