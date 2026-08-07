import { memo, useEffect, useMemo, useState } from "react"
import { Image, StyleSheet, Text as NativeText, View } from "react-native"
import type { TextProps } from "react-native"
import { colors } from "../theme"
import type { ChartPoint, Stock } from "../types"

const koveWordmark = require("../../../../src/assets/kove-wordmark.png")

export function AppText({ style, ...props }: TextProps) {
  const flattened = StyleSheet.flatten(style)
  const rawWeight = flattened?.fontWeight
  const weight = typeof rawWeight === "number" ? rawWeight : Number.parseInt(rawWeight ?? "400", 10)
  const fontFamily = weight >= 700 ? "Inter_700Bold" : weight >= 600 ? "Inter_600SemiBold" : weight >= 500 ? "Inter_500Medium" : "Inter_400Regular"
  return <NativeText {...props} style={[{ fontFamily }, style]} />
}

export function KoveBrand({ width = 112 }: { width?: number }) {
  return <Image source={koveWordmark} resizeMode="contain" style={{ width, height: width / 3.91 }} accessible accessibilityRole="image" accessibilityLabel="Kove" />
}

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
      <AppText style={[styles.markText, { fontSize: Math.max(11, size * 0.28) }]}>{stock.ticker.slice(0, 2)}</AppText>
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

function downsample<T>(points: T[], limit = MAX_CHART_POINTS) {
  if (points.length <= limit) return points
  return Array.from({ length: limit }, (_, index) => points[Math.round(index * (points.length - 1) / (limit - 1))]!)
}

function chartTime(timestamp: number) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(timestamp))
}

export function LineChart({ points, positive, height = 186 }: { points: ChartPoint[]; positive: boolean; height?: number }) {
  const [width, setWidth] = useState(0)
  const sampledPoints = useMemo(() => downsample(points.filter((point) => Number.isFinite(point.close) && Number.isFinite(point.timestamp))), [points])
  const [selectedIndex, setSelectedIndex] = useState(Math.max(0, sampledPoints.length - 1))
  const color = positive ? colors.greenDeep : colors.red
  const plotHeight = height - 38
  const pad = 8
  const min = Math.min(...sampledPoints.map((point) => point.close))
  const max = Math.max(...sampledPoints.map((point) => point.close))
  const span = max - min || 1
  const step = sampledPoints.length > 1 ? (width - pad * 2) / (sampledPoints.length - 1) : 0
  const coords = sampledPoints.map((point, index) => ({
    x: pad + index * step,
    y: plotHeight - pad - ((point.close - min) / span) * (plotHeight - pad * 2),
  }))
  const activeIndex = Math.min(selectedIndex, Math.max(0, sampledPoints.length - 1))
  const selected = sampledPoints[activeIndex]
  const selectedCoord = coords[activeIndex]

  useEffect(() => setSelectedIndex(Math.max(0, sampledPoints.length - 1)), [sampledPoints])

  function selectAt(locationX: number) {
    if (width <= pad * 2 || sampledPoints.length < 2) return
    const ratio = Math.max(0, Math.min(1, (locationX - pad) / (width - pad * 2)))
    setSelectedIndex(Math.round(ratio * (sampledPoints.length - 1)))
  }

  function adjustSelection(direction: -1 | 1) {
    setSelectedIndex((current) => Math.max(0, Math.min(sampledPoints.length - 1, current + direction)))
  }

  return (
    <View style={{ height, width: "100%" }}>
      <View style={styles.chartReadout}>
        <AppText style={[styles.chartValue, { color }]}>{selected ? money(selected.close) : "—"}</AppText>
        <AppText style={styles.chartTimestamp}>{selected ? chartTime(selected.timestamp) : ""}</AppText>
      </View>
      <View
        style={{ height: plotHeight, width: "100%" }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onTouchStart={(event) => selectAt(event.nativeEvent.locationX)}
        onTouchMove={(event) => selectAt(event.nativeEvent.locationX)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Price chart"
        accessibilityValue={{ text: selected ? `${money(selected.close)}, ${chartTime(selected.timestamp)}` : "Unavailable" }}
        accessibilityActions={[{ name: "decrement", label: "Previous price point" }, { name: "increment", label: "Next price point" }]}
        onAccessibilityAction={(event) => adjustSelection(event.nativeEvent.actionName === "decrement" ? -1 : 1)}
      >
        {[0.25, 0.5, 0.75].map((ratio) => <View key={ratio} style={[styles.chartGridLine, { top: plotHeight * ratio }]} />)}
        {width > 0 && coords.slice(1).map((point, index) => {
            const prev = coords[index]!
            const dx = point.x - prev.x
            const dy = point.y - prev.y
            const length = Math.sqrt(dx * dx + dy * dy)
            const angle = (Math.atan2(dy, dx) * 180) / Math.PI
            return <View key={`seg-${index}`} style={[styles.chartSegment, { left: prev.x + dx / 2 - length / 2, top: prev.y + dy / 2 - 1, width: length, backgroundColor: color, transform: [{ rotate: `${angle}deg` }] }]} />
          })}
        {width > 0 && selectedCoord && <>
          <View style={[styles.chartCrosshair, { left: selectedCoord.x }]} />
          <View style={[styles.chartPointHalo, { left: selectedCoord.x - 7, top: selectedCoord.y - 7, borderColor: color }]} />
          <View style={[styles.chartPoint, { left: selectedCoord.x - 3.5, top: selectedCoord.y - 3.5, backgroundColor: color }]} />
        </>}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  mark: { backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  logoImage: { backgroundColor: colors.surface },
  markText: { color: colors.text, fontWeight: "700" },
  sparkline: { width: 43, height: 30, flexDirection: "row", alignItems: "flex-end", gap: 1 },
  sparkBar: { width: 2, borderRadius: 2, opacity: 0.72 },
  chartReadout: { height: 32, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  chartValue: { fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  chartTimestamp: { color: colors.muted, fontSize: 10, fontWeight: "500" },
  chartGridLine: { position: "absolute", left: 0, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  chartSegment: { position: "absolute", height: 2, borderRadius: 1 },
  chartCrosshair: { position: "absolute", top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: colors.muted, opacity: 0.42 },
  chartPointHalo: { position: "absolute", width: 14, height: 14, borderRadius: 7, borderWidth: 2, backgroundColor: colors.surface, opacity: 0.9 },
  chartPoint: { position: "absolute", width: 7, height: 7, borderRadius: 3.5 },
})
