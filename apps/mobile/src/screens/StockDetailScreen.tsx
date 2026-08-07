import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { getFinancials, getNews, getStockDetail } from "../api"
import { colors, radius, radiusSmall } from "../theme"
import type { ChartPoint, ChartRange, CompanyFinancials, NewsItem, Stock, StockDetailData } from "../types"
import { AppText, LineChart, StockMark, compactNumber, money } from "../components/ui"
import { changeTone, formatChange24h } from "../market-change"

const RANGES: ChartRange[] = ["1D", "1W", "1M", "1Y", "5Y"]
const Text = AppText
type DetailTab = "overview" | "financials" | "news"

function formatPublished(value?: string | null) {
  if (!value) return "Publication time unavailable"
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return "Publication time unavailable"
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date)
}

function metric(value: number | null, kind: "money" | "percent" | "number" = "number") {
  if (value == null || !Number.isFinite(value)) return "—"
  if (kind === "money") return money(value, 0)
  if (kind === "percent") return `${(value * 100).toFixed(2)}%`
  return value.toLocaleString()
}

function Financials({ data, loading, error, onRetry }: { data: CompanyFinancials | null; loading: boolean; error: string | null; onRetry: () => void }) {
  if (loading) return <View style={styles.centerState}><ActivityIndicator color={colors.greenDeep} /><Text style={styles.stateText}>Loading company financials…</Text></View>
  if (error) return <View style={styles.inlineState}><Text style={styles.stateTitle}>Financials unavailable</Text><Text style={styles.stateText}>{error}</Text><Pressable style={styles.retryButton} onPress={onRetry} accessibilityRole="button"><Text style={styles.retryText}>Retry</Text></Pressable></View>
  if (!data) return null
  const stats = [
    ["Market cap", metric(data.marketCapUsd, "money")],
    ["P/E ratio", metric(data.peRatio)],
    ["EPS", data.eps == null ? "—" : money(data.eps)],
    ["Dividend yield", metric(data.dividendYield, "percent")],
    ["Beta", metric(data.beta)],
    ["52W high", metric(data.fiftyTwoWeekHigh, "money")],
    ["52W low", metric(data.fiftyTwoWeekLow, "money")],
    ["Revenue TTM", metric(data.revenueTtmUsd, "money")],
    ["Profit margin", metric(data.profitMargin, "percent")],
    ["Sector", data.sector ?? "—"],
  ]
  return <View style={styles.statsGrid}>{stats.map(([label, value]) => <View key={label} style={styles.statCell}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue} numberOfLines={1}>{value}</Text></View>)}</View>
}

function News({ data, loading, error, onRetry }: { data: NewsItem[] | null; loading: boolean; error: string | null; onRetry: () => void }) {
  if (loading) return <View style={styles.centerState}><ActivityIndicator color={colors.greenDeep} /><Text style={styles.stateText}>Loading live news…</Text></View>
  if (error) return <View style={styles.inlineState}><Text style={styles.stateTitle}>News unavailable</Text><Text style={styles.stateText}>{error}</Text><Pressable style={styles.retryButton} onPress={onRetry} accessibilityRole="button"><Text style={styles.retryText}>Retry</Text></Pressable></View>
  if (!data?.length) return <View style={styles.inlineState}><Text style={styles.stateTitle}>No recent stories</Text><Text style={styles.stateText}>The live provider returned no headlines for this ticker.</Text></View>
  return <View>{data.map((item) => <Pressable key={item.id} style={styles.newsRow} disabled={!item.url} onPress={() => { if (item.url) void Linking.openURL(item.url).catch(() => {}) }} accessibilityRole="link" accessibilityLabel={`Open ${item.title}`}><View style={styles.newsBullet} /><View style={styles.newsBody}><Text style={styles.newsTitle}>{item.title}</Text><Text style={styles.newsMeta}>{item.source} · {formatPublished(item.publishedAt)}</Text></View><Text style={styles.newsArrow}>↗</Text></Pressable>)}</View>
}

export function StockDetailScreen({ stock, visible, onClose, onBuy }: { stock: Stock | null; visible: boolean; onClose: () => void; onBuy: () => void }) {
  const [detail, setDetail] = useState<StockDetailData | null>(null)
  const [range, setRange] = useState<ChartRange>("1D")
  const [tab, setTab] = useState<DetailTab>("overview")
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [financials, setFinancials] = useState<CompanyFinancials | null>(null)
  const [news, setNews] = useState<NewsItem[] | null>(null)
  const [sectionLoading, setSectionLoading] = useState(false)
  const [sectionError, setSectionError] = useState<string | null>(null)
  const [sectionAsOf, setSectionAsOf] = useState<string | null>(null)
  const sectionRequestRef = useRef(0)

  const loadSection = useCallback(async (section: Exclude<DetailTab, "overview">) => {
    if (!stock) return
    const requestId = ++sectionRequestRef.current
    setSectionError(null)
    setSectionLoading(true)
    try {
      if (section === "financials") {
        const result = await getFinancials(stock)
        if (requestId !== sectionRequestRef.current) return
        setFinancials(result.financials)
        setSectionAsOf(result.asOf)
      } else {
        const result = await getNews(stock)
        if (requestId !== sectionRequestRef.current) return
        setNews(result.news)
        setSectionAsOf(result.asOf)
      }
    } catch (error) {
      if (requestId !== sectionRequestRef.current) return
      setSectionError(error instanceof Error ? error.message : "Live data is unavailable")
    } finally {
      if (requestId === sectionRequestRef.current) setSectionLoading(false)
    }
  }, [stock])

  useEffect(() => {
    if (!visible || !stock) return
    setDetail(null)
    setDetailError(null)
    sectionRequestRef.current += 1
    setFinancials(null)
    setNews(null)
    setSectionAsOf(null)
    setSectionError(null)
    setDetailLoading(true)
    setRange("1D")
    setTab("overview")
    getStockDetail(stock).then(setDetail).catch((error) => setDetailError(error instanceof Error ? error.message : "Live market data is unavailable")).finally(() => setDetailLoading(false))
  }, [visible, stock])

  useEffect(() => {
    if (!visible || !stock || tab === "overview") return
    void loadSection(tab)
  }, [loadSection, stock, tab, visible])

  const series = useMemo(() => {
    const points = detail?.history[range] ?? []
    return points.filter((point): point is ChartPoint => typeof point === "object" && Number.isFinite(point.timestamp) && Number.isFinite(point.close))
  }, [detail, range])
  const historyInterval = detail?.historyIntervals?.[range]
  const positive = series.length > 1 ? series[series.length - 1]!.close >= series[0]!.close : changeTone(stock?.change24h) !== "down"
  const stockChangeTone = changeTone(stock?.change24h)

  if (!stock) return null
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen" statusBarTranslucent={false} navigationBarTranslucent={false} hardwareAccelerated>
    <SafeAreaView style={styles.page} edges={["top", "bottom"]}>
      <View style={styles.header}><Pressable style={({ pressed }) => [styles.headerButton, pressed && styles.headerButtonPressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Back"><Text style={styles.headerIcon}>‹</Text></Pressable><Text style={styles.headerTitle}>{stock.ticker}</Text><View style={styles.headerSpacer} /></View>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.identity}><StockMark stock={stock} size={50} /><View style={styles.identityCopy}><Text style={styles.name} numberOfLines={2}>{stock.name}</Text><Text style={styles.sub}>{stock.ticker} · Tokenized stock exposure</Text></View></View>
        <View style={styles.priceLine}><Text style={styles.price}>{money(stock.price)}</Text><View style={[styles.changePill, stockChangeTone === "up" ? styles.changePillPositive : stockChangeTone === "down" ? styles.changePillNegative : styles.changePillNeutral]}><Text style={[styles.change, { color: stockChangeTone === "up" ? colors.greenDeep : stockChangeTone === "down" ? colors.red : colors.muted }]}>{formatChange24h(stock.change24h)}</Text></View></View>
        <View style={styles.chartBlock}>
          {detailLoading ? <View style={styles.chartState}><ActivityIndicator color={colors.greenDeep} /><Text style={styles.stateText}>Loading live history…</Text></View> : detailError ? <View style={styles.chartState}><Text style={styles.stateTitle}>Chart unavailable</Text><Text style={styles.stateText}>{detailError}</Text></View> : series.length > 1 ? <LineChart points={series} positive={positive} /> : <View style={styles.chartState}><Text style={styles.stateTitle}>No history for this range</Text><Text style={styles.stateText}>The live market provider has not returned enough candles yet.</Text></View>}
          <View style={styles.rangeRow}>{RANGES.map((item) => <Pressable key={item} onPress={() => setRange(item)} style={({ pressed }) => [styles.rangeChip, item === range && styles.rangeChipActive, pressed && styles.headerButtonPressed]} accessibilityRole="tab" accessibilityState={{ selected: item === range }} accessibilityLabel={`${item} chart range`}><Text style={[styles.rangeText, item === range && styles.rangeTextActive]}>{item}</Text></Pressable>)}</View>
          {detail?.asOf && <Text style={styles.asOf}>Live token market{historyInterval ? ` · ${historyInterval} candles` : ""} · {formatPublished(detail.asOf)}</Text>}
        </View>
        <View style={styles.detailTabs}>{(["overview", "financials", "news"] as DetailTab[]).map((item) => <Pressable key={item} onPress={() => setTab(item)} style={styles.detailTab} accessibilityRole="tab" accessibilityState={{ selected: tab === item }}><Text style={[styles.detailTabText, tab === item && styles.detailTabTextActive]}>{item[0]!.toUpperCase() + item.slice(1)}</Text>{tab === item && <View style={styles.detailIndicator} />}</Pressable>)}</View>
        {tab === "overview" && <View style={styles.section}><Text style={styles.sectionTitle}>Token market</Text><View style={styles.statsGrid}>{[["Market cap", detail?.financials ? `$${compactNumber(detail.financials.marketCapUsd)}` : "—"], ["24h volume", detail?.financials ? `$${compactNumber(detail.financials.volume24hUsd)}` : "—"], ["Liquidity", detail?.financials?.liquidityUsd ? `$${compactNumber(detail.financials.liquidityUsd)}` : "—"], ["Holders", detail?.financials?.holders ? compactNumber(detail.financials.holders) : "—"]].map(([label, value]) => <View key={label} style={styles.statCell}><Text style={styles.statLabel}>{label}</Text><Text style={styles.statValue}>{value}</Text></View>)}</View><Text style={styles.disclosure}>Tokenized stock exposure is an issuer product, not the underlying registered share. Prices and metrics are market data for the token.</Text></View>}
        {tab === "financials" && <View style={styles.section}><Text style={styles.sectionTitle}>Company financials</Text>{sectionAsOf && <Text style={styles.sectionAsOf}>Alpha Vantage · {formatPublished(sectionAsOf)}</Text>}<Financials data={financials} loading={sectionLoading} error={sectionError} onRetry={() => void loadSection("financials")} /></View>}
        {tab === "news" && <View style={styles.section}><Text style={styles.sectionTitle}>Latest news</Text>{sectionAsOf && <Text style={styles.sectionAsOf}>Alpha Vantage · {formatPublished(sectionAsOf)}</Text>}<News data={news} loading={sectionLoading} error={sectionError} onRetry={() => void loadSection("news")} /></View>}
        <Pressable onPress={onBuy} style={({ pressed }) => [styles.buyButton, pressed && styles.buyButtonPressed]} accessibilityRole="button" accessibilityLabel={`Buy ${stock.ticker}`}><Text style={styles.buyButtonText}>Buy {stock.ticker}</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  </Modal>
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  header: { height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.background },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radiusSmall },
  headerButtonPressed: { opacity: 0.58 },
  headerIcon: { color: colors.text, fontSize: 29, lineHeight: 31, marginTop: -2 },
  headerTitle: { color: colors.text, fontSize: 14, fontWeight: "700", letterSpacing: 0.1 },
  headerSpacer: { width: 44 },
  content: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 20 },
  identity: { flexDirection: "row", alignItems: "center", gap: 11, marginTop: 18 },
  identityCopy: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: 17, lineHeight: 21, fontWeight: "700", letterSpacing: -0.25 },
  sub: { color: colors.muted, fontSize: 11, marginTop: 3 },
  priceLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 18 },
  price: { color: colors.text, fontSize: 32, lineHeight: 38, fontWeight: "700", letterSpacing: -0.9, fontVariant: ["tabular-nums"] },
  changePill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: radiusSmall },
  changePillPositive: { backgroundColor: colors.greenSoft },
  changePillNegative: { backgroundColor: "#FCEAEC" },
  changePillNeutral: { backgroundColor: colors.soft },
  change: { fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  chartBlock: { backgroundColor: colors.surface, borderRadius: radius, padding: 13, marginTop: 16 },
  chartState: { height: 186, alignItems: "center", justifyContent: "center", gap: 8 },
  stateTitle: { color: colors.text, fontSize: 14, fontWeight: "700", textAlign: "center" },
  stateText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center" },
  rangeRow: { flexDirection: "row", gap: 6, marginTop: 10 },
  rangeChip: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radiusSmall, backgroundColor: colors.soft },
  rangeChipActive: { backgroundColor: colors.text },
  rangeText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  rangeTextActive: { color: colors.white },
  asOf: { color: colors.muted, fontSize: 9.5, marginTop: 9 },
  detailTabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border, marginTop: 18 },
  detailTab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center" },
  detailTabText: { color: colors.muted, fontSize: 12, fontWeight: "600" },
  detailTabTextActive: { color: colors.text, fontWeight: "700" },
  detailIndicator: { position: "absolute", bottom: -1, left: 8, right: 8, height: 2, backgroundColor: colors.greenDeep },
  section: { marginTop: 18 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "700", letterSpacing: -0.25, marginBottom: 10 },
  sectionAsOf: { color: colors.muted, fontSize: 10, marginTop: -7, marginBottom: 10 },
  statsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  statCell: { flexBasis: "47%", flexGrow: 1, minHeight: 68, backgroundColor: colors.surface, borderRadius: radius, padding: 12, justifyContent: "center" },
  statLabel: { color: colors.muted, fontSize: 11 },
  statValue: { color: colors.text, fontSize: 14, fontWeight: "700", marginTop: 5, fontVariant: ["tabular-nums"] },
  disclosure: { color: colors.muted, fontSize: 11, lineHeight: 17, marginTop: 14 },
  centerState: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 44 },
  inlineState: { alignItems: "center", gap: 8, paddingVertical: 28 },
  retryButton: { minHeight: 48, paddingHorizontal: 18, justifyContent: "center", borderRadius: radius, backgroundColor: colors.text, marginTop: 4 },
  retryText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  newsRow: { flexDirection: "row", alignItems: "flex-start", gap: 10, minHeight: 72, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  newsBullet: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.greenDeep, marginTop: 7 },
  newsBody: { flex: 1, minWidth: 0 },
  newsTitle: { color: colors.text, fontSize: 13, lineHeight: 18 },
  newsMeta: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 4 },
  newsArrow: { color: colors.muted, fontSize: 16, marginTop: 2 },
  buyButton: { minHeight: 56, borderRadius: radius, backgroundColor: colors.greenDeep, alignItems: "center", justifyContent: "center", marginTop: 24, marginBottom: 4 },
  buyButtonPressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  buyButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
})
