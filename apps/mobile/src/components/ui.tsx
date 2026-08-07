import { memo, useEffect, useMemo, useRef, useState } from "react"
import { Image, StyleSheet, Text as NativeText, View } from "react-native"
import type { TextProps } from "react-native"
import Svg, { Line, Path } from "react-native-svg"
import { createFrameCoalescer } from "../frame-coalescer"
import type { FrameCoalescer } from "../frame-coalescer"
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

type ChartCoord = { x: number; y: number }

const ChartSeries = memo(function ChartSeries({ coords, color, plotHeight, width }: { coords: ChartCoord[]; color: string; plotHeight: number; width: number }) {
  const path = coords.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ")
  return (
    <Svg width={width} height={plotHeight} style={styles.chartVector}>
      {[0.25, 0.5, 0.75].map((ratio) => (
        <Line key={ratio} x1={0} y1={plotHeight * ratio} x2={width} y2={plotHeight * ratio} stroke={colors.border} strokeWidth={1} />
      ))}
      {path && <Path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
    </Svg>
  )
})

export function LineChart({ points, positive, height = 186 }: { points: ChartPoint[]; positive: boolean; height?: number }) {
  const [width, setWidth] = useState(0)
  const sampledPoints = useMemo(() => downsample(points.filter((point) => Number.isFinite(point.close) && Number.isFinite(point.timestamp))), [points])
  const [selectedIndex, setSelectedIndex] = useState(Math.max(0, sampledPoints.length - 1))
  const selectedIndexRef = useRef(Math.max(0, sampledPoints.length - 1))
  const coalescerRef = useRef<FrameCoalescer<number> | null>(null)
  const color = positive ? colors.greenDeep : colors.red
  const plotHeight = height - 38
  const pad = 8
  const { min, span } = useMemo(() => {
    const values = sampledPoints.map((point) => point.close)
    const minValue = values.length ? Math.min(...values) : 0
    const maxValue = values.length ? Math.max(...values) : 1
    return { min: minValue, span: maxValue - minValue || 1 }
  }, [sampledPoints])
  const coords = useMemo(() => {
    const step = sampledPoints.length > 1 ? (width - pad * 2) / (sampledPoints.length - 1) : 0
    return sampledPoints.map((point, index) => ({
      x: pad + index * step,
      y: plotHeight - pad - ((point.close - min) / span) * (plotHeight - pad * 2),
    }))
  }, [min, pad, plotHeight, sampledPoints, span, width])
  const activeIndex = Math.min(selectedIndex, Math.max(0, sampledPoints.length - 1))
  const selected = sampledPoints[activeIndex]
  const selectedCoord = coords[activeIndex]
  const timeFormatter = useMemo(() => new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), [])
  const selectedTime = selected ? timeFormatter.format(new Date(selected.timestamp)) : ""

  if (!coalescerRef.current) {
    coalescerRef.current = createFrameCoalescer<number>(requestAnimationFrame, cancelAnimationFrame, (nextIndex) => {
      if (nextIndex === selectedIndexRef.current) return
      selectedIndexRef.current = nextIndex
      setSelectedIndex(nextIndex)
    })
  }

  useEffect(() => {
    const lastIndex = Math.max(0, sampledPoints.length - 1)
    selectedIndexRef.current = lastIndex
    coalescerRef.current?.cancel()
    setSelectedIndex(lastIndex)
  }, [sampledPoints])

  useEffect(() => () => coalescerRef.current?.cancel(), [])

  function selectAt(locationX: number) {
    if (width <= pad * 2 || sampledPoints.length < 2) return
    const ratio = Math.max(0, Math.min(1, (locationX - pad) / (width - pad * 2)))
    coalescerRef.current?.enqueue(Math.round(ratio * (sampledPoints.length - 1)))
  }

  function adjustSelection(direction: -1 | 1) {
    const nextIndex = Math.max(0, Math.min(sampledPoints.length - 1, selectedIndexRef.current + direction))
    selectedIndexRef.current = nextIndex
    coalescerRef.current?.cancel()
    setSelectedIndex(nextIndex)
  }

  return (
    <View style={{ height, width: "100%" }}>
      <View style={styles.chartReadout}>
        <AppText style={[styles.chartValue, { color }]}>{selected ? money(selected.close) : "—"}</AppText>
        <AppText style={styles.chartTimestamp}>{selectedTime}</AppText>
      </View>
      <View
        style={{ height: plotHeight, width: "100%" }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onTouchStart={(event) => selectAt(event.nativeEvent.locationX)}
        onTouchMove={(event) => selectAt(event.nativeEvent.locationX)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Price chart"
        accessibilityValue={{ text: selected ? `${money(selected.close)}, ${selectedTime}` : "Unavailable" }}
        accessibilityActions={[{ name: "decrement", label: "Previous price point" }, { name: "increment", label: "Next price point" }]}
        onAccessibilityAction={(event) => adjustSelection(event.nativeEvent.actionName === "decrement" ? -1 : 1)}
      >
        {width > 0 && <ChartSeries coords={coords} color={color} plotHeight={plotHeight} width={width} />}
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
  chartVector: { position: "absolute", left: 0, top: 0 },
  chartCrosshair: { position: "absolute", top: 0, bottom: 0, width: StyleSheet.hairlineWidth, backgroundColor: colors.muted, opacity: 0.42 },
  chartPointHalo: { position: "absolute", width: 14, height: 14, borderRadius: 7, borderWidth: 2, backgroundColor: colors.surface, opacity: 0.9 },
  chartPoint: { position: "absolute", width: 7, height: 7, borderRadius: 3.5 },
})
