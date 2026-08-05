import { useEffect, useMemo, useState } from "react"
import {
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native"
import { getStockDetail } from "../api"
import { fixtureDetailFor } from "../fixtures"
import { colors, radius } from "../theme"
import type { ChartRange, Stock, StockDetailData } from "../types"
import { LineChart, StockMark, compactNumber, money } from "../components/ui"

const RANGES: ChartRange[] = ["1D", "1W", "1M", "1Y", "5Y"]

function timeAgo(minutesAgo: number) {
  if (minutesAgo < 60) return `${minutesAgo}m ago`
  const hours = Math.round(minutesAgo / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.round(hours / 24)}d ago`
}

function DemoChip() {
  return (
    <View style={styles.demoChip}>
      <Text style={styles.demoChipText}>DEMO DATA</Text>
    </View>
  )
}

function SentimentMeter({ score, label, demo }: { score: number; label: string; demo?: boolean }) {
  const clamped = Math.max(1, Math.min(10, score))
  return (
    <View style={styles.sentimentCard}>
      <View style={styles.sentimentHeader}>
        <View style={styles.sectionTitleRow}>
          <Text style={styles.cardTitle}>Market sentiment</Text>
          {demo && <DemoChip />}
        </View>
        <Text style={[styles.sentimentLabel, { color: clamped >= 6 ? colors.green : clamped <= 4 ? colors.red : colors.text }]}>
          {label} · {clamped}/10
        </Text>
      </View>
      <View style={styles.meterTrack}>
        <View style={styles.meterBear} />
        <View style={styles.meterBull} />
        <View style={[styles.meterMarker, { left: `${(clamped / 10) * 100}%` }]} />
      </View>
      <View style={styles.meterScale}>
        <Text style={styles.meterScaleText}>Bearish 1</Text>
        <Text style={styles.meterScaleText}>Bullish 10</Text>
      </View>
    </View>
  )
}

function StatCell({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View style={styles.statCell}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, highlight && { color: colors.green }]} numberOfLines={1}>
        {value}
      </Text>
    </View>
  )
}

export function StockDetailScreen({
  stock,
  visible,
  onClose,
  onBuy,
}: {
  stock: Stock | null
  visible: boolean
  onClose: () => void
  onBuy: () => void
}) {
  const [detail, setDetail] = useState<StockDetailData | null>(null)
  const [range, setRange] = useState<ChartRange>("1D")
  const [calcAmount, setCalcAmount] = useState("1000")
  const [calcPeriod, setCalcPeriod] = useState<"1M" | "1Y">("1Y")

  useEffect(() => {
    if (visible && stock) {
      setDetail(null)
      getStockDetail(stock).then(setDetail).catch(() => setDetail(null))
      setRange("1D")
    }
  }, [visible, stock])

  const series = useMemo(() => {
    const live = detail?.history[range] ?? []
    if (live.length > 0) return live
    return stock ? (fixtureDetailFor(stock).history[range] ?? []) : []
  }, [detail, range, stock])

  const calcHistory = useMemo(() => {
    const live = detail?.history[calcPeriod] ?? []
    if (live.length > 1) return live
    return stock ? (fixtureDetailFor(stock).history[calcPeriod] ?? []) : []
  }, [detail, calcPeriod, stock])
  const positive = useMemo(() => {
    if (series.length < 2) return (stock?.change24h ?? 0) >= 0
    const last = series[series.length - 1]!
    const first = series[0]!
    return last >= first
  }, [series, stock])

  const calcResult = useMemo(() => {
    if (!detail || !Number.isFinite(Number(calcAmount)) || Number(calcAmount) < 0) return null
    if (calcHistory.length < 2) return null
    const last = calcHistory[calcHistory.length - 1]!
    const first = calcHistory[0]!
    const growth = last / first - 1
    return { invested: Number(calcAmount), value: Number(calcAmount) * (1 + growth), growth }
  }, [detail, calcAmount, calcHistory])

  if (!stock) return null

  const financials = detail?.financials
  const stats = financials
    ? [
        { label: "Market cap", value: `$${compactNumber(financials.marketCapUsd)}` },
        { label: "FDV", value: financials.fdvUsd ? `$${compactNumber(financials.fdvUsd)}` : "—" },
        { label: "24h volume", value: `$${compactNumber(financials.volume24hUsd)}` },
        { label: "Liquidity", value: financials.liquidityUsd ? `$${compactNumber(financials.liquidityUsd)}` : "—" },
        { label: "Holders", value: financials.holders ? compactNumber(financials.holders) : "—" },
        { label: "24h change", value: financials.change24hPct != null ? `${financials.change24hPct >= 0 ? "+" : ""}${financials.change24hPct.toFixed(2)}%` : "—" },
      ]
    : []

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.page}>
        <View style={styles.header}>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.headerButton, pressed && { opacity: 0.6 }]}>
            <Text style={styles.headerButtonText}>‹</Text>
          </Pressable>
          <Text style={styles.headerTitle}>{stock.ticker}</Text>
          <View style={styles.headerButton} />
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.identity}>
            <StockMark stock={stock} size={54} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{stock.name}</Text>
              <Text style={styles.sub}>{stock.ticker} · Tokenized stock exposure</Text>
            </View>
          </View>

          <Text style={styles.price}>{money(stock.price)}</Text>
          <Text style={[styles.change, { color: stock.change24h >= 0 ? colors.green : colors.red }]}>
            {stock.change24h >= 0 ? "+" : ""}
            {stock.change24h.toFixed(2)}% today
          </Text>

          <View style={styles.chartCard}>
            <LineChart points={series} positive={positive} />
            <View style={styles.rangeRow}>
              {RANGES.map((item) => (
                <Pressable
                  key={item}
                  onPress={() => setRange(item)}
                  style={({ pressed }) => [styles.rangeChip, item === range && styles.rangeChipActive, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: item === range }}
                  accessibilityLabel={`${item} chart range`}
                  hitSlop={8}
                >
                  <Text style={[styles.rangeText, item === range && styles.rangeTextActive]}>{item}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          {detail && (
            <>
              {detail.sentiment.label !== "—" && (
                <SentimentMeter score={detail.sentiment.score} label={detail.sentiment.label} demo={detail.source === "fixture"} />
              )}

              {stats.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.sectionTitleRow}>
                    <Text style={styles.cardTitle}>Financials</Text>
                    {detail.source === "fixture" && <DemoChip />}
                  </View>
                  <View style={styles.statsGrid}>
                    {stats.map((stat) => (
                      <StatCell key={stat.label} label={stat.label} value={stat.value} highlight={stat.label === "Market cap"} />
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.section}>
                <Text style={styles.cardTitle}>Returns calculator</Text>
                <View style={styles.calcCard}>
                  <TextInput
                    value={calcAmount}
                    onChangeText={setCalcAmount}
                    keyboardType="decimal-pad"
                    style={styles.calcInput}
                    selectTextOnFocus
                    placeholder="1000"
                    placeholderTextColor={colors.muted}
                  />
                  <View style={styles.calcPeriodRow}>
                    {(["1M", "1Y"] as const).map((period) => (
                      <Pressable
                        key={period}
                        onPress={() => setCalcPeriod(period)}
                        style={({ pressed }) => [styles.periodChip, period === calcPeriod && styles.periodChipActive, pressed && { opacity: 0.7 }]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: period === calcPeriod }}
                        hitSlop={8}
                      >
                        <Text style={[styles.periodText, period === calcPeriod && styles.periodTextActive]}>{period}</Text>
                      </Pressable>
                    ))}
                  </View>
                  {calcResult && (
                    <View style={styles.calcResult}>
                      <Text style={styles.calcLabel}>
                        {money(calcResult.invested)} invested {calcPeriod === "1M" ? "1 month" : "1 year"} ago would be worth
                      </Text>
                      <Text style={[styles.calcValue, { color: calcResult.growth >= 0 ? colors.green : colors.red }]}>
                        {money(calcResult.value)}
                      </Text>
                      <Text style={styles.calcMeta}>
                        {calcResult.growth >= 0 ? "+" : ""}
                        {(calcResult.growth * 100).toFixed(1)}% ({detail?.source === "live" ? "live history" : "fixture history"})
                      </Text>
                    </View>
                  )}
                </View>
              </View>

              {detail.news.length > 0 && (
                <View style={styles.section}>
                  <View style={styles.sectionTitleRow}>
                    <Text style={styles.cardTitle}>News</Text>
                    {detail.source === "fixture" && <DemoChip />}
                  </View>
                  {detail.news.map((item) => (
                    <View key={item.id} style={styles.newsRow}>
                      <View style={styles.newsDot} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.newsTitle}>{item.title}</Text>
                        <Text style={styles.newsMeta}>
                          {item.source} · {timeAgo(item.minutesAgo)}
                        </Text>
                      </View>
                    </View>
                  ))}
                  {detail.source === "fixture" && (
                    <Text style={styles.demoFootnote}>Financials, news, and sentiment are illustrative demo data until live market data is wired.</Text>
                  )}
                </View>
              )}
            </>
          )}

          <View style={styles.buyArea}>
            <Pressable onPress={onBuy} style={({ pressed }) => [styles.buyButton, pressed && { opacity: 0.85 }]}>
              <Text style={styles.buyButtonText}>Buy {stock.ticker}</Text>
            </Pressable>
            <Text style={styles.disclosure}>Tokenized stock exposure, not the underlying registered shares.</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 10 },
  headerButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  headerButtonText: { color: colors.text, fontSize: 22, lineHeight: 24, marginTop: -2 },
  headerTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  content: { paddingHorizontal: 16, paddingBottom: 40 },
  identity: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 },
  name: { color: colors.text, fontSize: 17, fontWeight: "700" },
  sub: { color: colors.muted, fontSize: 12, marginTop: 3 },
  price: { color: colors.text, fontSize: 32, fontWeight: "700", letterSpacing: -1, marginTop: 18 },
  change: { fontSize: 14, fontWeight: "700", marginTop: 4 },
  chartCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 18 },
  chartBars: { height: 140, flexDirection: "row", alignItems: "flex-end", gap: 2, paddingBottom: 4 },
  chartBar: { flex: 1, borderRadius: 2, opacity: 0.8 },
  rangeRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  rangeChip: { paddingHorizontal: 12, paddingVertical: 6, minHeight: 38, justifyContent: "center", borderRadius: radius, backgroundColor: colors.soft },
  rangeChipActive: { backgroundColor: colors.text },
  rangeText: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  rangeTextActive: { color: colors.white },
  sentimentCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 14 },
  sentimentHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  sentimentLabel: { fontSize: 12, fontWeight: "700" },
  meterTrack: { height: 8, borderRadius: 4, flexDirection: "row", overflow: "hidden" },
  meterBear: { flex: 1, backgroundColor: colors.red },
  meterBull: { flex: 1, backgroundColor: colors.green },
  meterMarker: { position: "absolute", top: -3, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.white, borderWidth: 2.5, borderColor: colors.text, marginLeft: -7 },
  meterScale: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  meterScaleText: { color: colors.muted, fontSize: 10 },
  section: { marginTop: 18 },
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  demoChip: { backgroundColor: colors.soft, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  demoChipText: { color: colors.muted, fontSize: 9, fontWeight: "700", letterSpacing: 0.6 },
  demoFootnote: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 10 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 10 },
  statCell: { width: "48%", backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 12 },
  statLabel: { color: colors.muted, fontSize: 11 },
  statValue: { color: colors.text, fontSize: 14, fontWeight: "700", marginTop: 4, fontVariant: ["tabular-nums"] },
  calcCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 10 },
  calcInput: { color: colors.text, fontSize: 24, fontWeight: "700", paddingVertical: 4 },
  calcPeriodRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  periodChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius, backgroundColor: colors.soft },
  periodChipActive: { backgroundColor: colors.green },
  periodText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  periodTextActive: { color: colors.white },
  calcResult: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  calcLabel: { color: colors.muted, fontSize: 12 },
  calcValue: { fontSize: 22, fontWeight: "700", marginTop: 4, fontVariant: ["tabular-nums"] },
  calcMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  newsRow: { flexDirection: "row", gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border, alignItems: "flex-start" },
  newsDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green, marginTop: 6 },
  newsTitle: { color: colors.text, fontSize: 13, lineHeight: 18 },
  newsMeta: { color: colors.muted, fontSize: 11, marginTop: 3 },
  buyArea: { marginTop: 26 },
  buyButton: { backgroundColor: colors.green, borderRadius: radius, height: 54, alignItems: "center", justifyContent: "center" },
  buyButtonText: { color: colors.white, fontSize: 16, fontWeight: "700" },
  disclosure: { color: colors.muted, fontSize: 10, textAlign: "center", marginTop: 10 },
})
