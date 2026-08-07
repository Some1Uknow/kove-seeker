import { memo, useEffect, useMemo, useRef, useState } from "react"
import { Animated, Image, PanResponder, StyleSheet, Text as NativeText, View } from "react-native"
import type { TextProps } from "react-native"
import Svg, { Line, Path } from "react-native-svg"
import { chartSelectionFromLocalX, interpolateChartY } from "../chart-gesture"
import type { ChartSelection } from "../chart-gesture"
import { createChartScrubController } from "../frame-coalescer"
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
type ChartPointerUpdate = { selection: ChartSelection; y: number }

const ChartSeries = memo(function ChartSeries({ coords, color, plotHeight, width }: { coords: ChartCoord[]; color: string; plotHeight: number; width: number }) {
  const path = coords.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ")
  return (
    <Svg width={width} height={plotHeight} style={styles.chartVector} pointerEvents="none">
      {[0.25, 0.5, 0.75].map((ratio) => (
        <Line key={ratio} x1={0} y1={plotHeight * ratio} x2={width} y2={plotHeight * ratio} stroke={colors.border} strokeWidth={1} />
      ))}
      {path && <Path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
    </Svg>
  )
})

export function LineChart({ points, positive, height = 186 }: { points: ChartPoint[]; positive: boolean; height?: number }) {
  const [width, setWidth] = useState(0)
  const validPoints = useMemo(() => points.filter((point) => Number.isFinite(point.close) && Number.isFinite(point.timestamp)), [points])
  const seriesPoints = useMemo(() => downsample(validPoints), [validPoints])
  const lastPointIndex = Math.max(0, validPoints.length - 1)
  const [selection, setSelection] = useState<ChartSelection>({ index: lastPointIndex, position: lastPointIndex, x: 0 })
  const selectionRef = useRef<ChartSelection>({ index: lastPointIndex, position: lastPointIndex, x: 0 })
  const scrubberRef = useRef<FrameCoalescer<ChartPointerUpdate> | null>(null)
  const pointerPosition = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current
  const gestureStartXRef = useRef(0)
  const scrubLocalXRef = useRef<(localX: number) => void>(() => {})
  const color = positive ? colors.greenDeep : colors.red
  const plotHeight = height - 38
  const pad = 8
  const { min, span } = useMemo(() => {
    const values = validPoints.map((point) => point.close)
    const minValue = values.length ? Math.min(...values) : 0
    const maxValue = values.length ? Math.max(...values) : 1
    return { min: minValue, span: maxValue - minValue || 1 }
  }, [validPoints])
  const coords = useMemo(() => {
    const step = validPoints.length > 1 ? (width - pad * 2) / (validPoints.length - 1) : 0
    return validPoints.map((point, index) => ({
      x: pad + index * step,
      y: plotHeight - pad - ((point.close - min) / span) * (plotHeight - pad * 2),
    }))
  }, [min, pad, plotHeight, span, validPoints, width])
  const seriesCoords = useMemo(() => {
    const step = seriesPoints.length > 1 ? (width - pad * 2) / (seriesPoints.length - 1) : 0
    return seriesPoints.map((point, index) => ({
      x: pad + index * step,
      y: plotHeight - pad - ((point.close - min) / span) * (plotHeight - pad * 2),
    }))
  }, [min, pad, plotHeight, seriesPoints, span, width])
  const activeIndex = Math.min(selection.index, lastPointIndex)
  const selected = validPoints[activeIndex]
  const timeFormatter = useMemo(() => new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }), [])
  const selectedTime = selected ? timeFormatter.format(new Date(selected.timestamp)) : ""

  if (!scrubberRef.current) {
    scrubberRef.current = createChartScrubController<ChartPointerUpdate>(requestAnimationFrame, cancelAnimationFrame, (update) => {
      pointerPosition.setValue({ x: update.selection.x, y: update.y })
    }, (update) => {
      const nextSelection = update.selection
      const current = selectionRef.current
      if (nextSelection.index === current.index) return
      selectionRef.current = nextSelection
      setSelection(nextSelection)
    })
  }

  scrubLocalXRef.current = (localX) => {
    if (width <= pad * 2 || validPoints.length < 2) return
    const nextSelection = chartSelectionFromLocalX(localX, width, pad, validPoints.length)
    scrubberRef.current?.enqueue({ selection: nextSelection, y: interpolateChartY(coords, nextSelection.position) })
  }

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderGrant: (event) => {
      gestureStartXRef.current = event.nativeEvent.locationX
      scrubLocalXRef.current(gestureStartXRef.current)
    },
    onPanResponderMove: (_event, gestureState) => {
      scrubLocalXRef.current(gestureStartXRef.current + gestureState.dx)
    },
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
  }), [])

  useEffect(() => {
    const lastCoord = coords[lastPointIndex]
    const nextSelection = { index: lastPointIndex, position: lastPointIndex, x: lastCoord?.x ?? Math.max(pad, width - pad) }
    selectionRef.current = nextSelection
    scrubberRef.current?.cancel()
    pointerPosition.setValue({ x: nextSelection.x, y: lastCoord?.y ?? plotHeight / 2 })
    setSelection(nextSelection)
  }, [coords, lastPointIndex, pad, plotHeight, pointerPosition, width])

  useEffect(() => () => scrubberRef.current?.cancel(), [])

  function adjustSelection(direction: -1 | 1) {
    const nextIndex = Math.max(0, Math.min(validPoints.length - 1, selectionRef.current.index + direction))
    const nextSelection = { index: nextIndex, position: nextIndex, x: coords[nextIndex]?.x ?? selectionRef.current.x }
    selectionRef.current = nextSelection
    scrubberRef.current?.cancel()
    pointerPosition.setValue({ x: nextSelection.x, y: coords[nextIndex]?.y ?? plotHeight / 2 })
    setSelection(nextSelection)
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
        {...panResponder.panHandlers}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Price chart"
        accessibilityValue={{ text: selected ? `${money(selected.close)}, ${selectedTime}` : "Unavailable" }}
        accessibilityActions={[{ name: "decrement", label: "Previous price point" }, { name: "increment", label: "Next price point" }]}
        onAccessibilityAction={(event) => adjustSelection(event.nativeEvent.actionName === "decrement" ? -1 : 1)}
      >
        {width > 0 && <ChartSeries coords={seriesCoords} color={color} plotHeight={plotHeight} width={width} />}
        {width > 0 && coords.length > 0 && <>
          <Animated.View pointerEvents="none" style={[styles.chartCrosshair, { transform: [{ translateX: pointerPosition.x }] }]} />
          <Animated.View pointerEvents="none" style={[styles.chartPointHalo, { borderColor: color, transform: pointerPosition.getTranslateTransform() }]} />
          <Animated.View pointerEvents="none" style={[styles.chartPoint, { backgroundColor: color, transform: pointerPosition.getTranslateTransform() }]} />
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
  chartPointHalo: { position: "absolute", left: -7, top: -7, width: 14, height: 14, borderRadius: 7, borderWidth: 2, backgroundColor: colors.surface, opacity: 0.9 },
  chartPoint: { position: "absolute", left: -3.5, top: -3.5, width: 7, height: 7, borderRadius: 3.5 },
})
