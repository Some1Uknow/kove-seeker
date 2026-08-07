import { memo, useCallback, useMemo, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native"
import { colors, radius } from "../theme"
import type { SortOption, Stock } from "../types"
import { Sparkline, StockMark, money } from "../components/ui"

const PAGE_SIZE = 20
const SORT_LABELS: Record<SortOption, string> = { alphabetical: "Alphabetical", price: "Price", gainer: "Top gainer", loser: "Top loser" }

function compareStocks(option: SortOption, a: Stock, b: Stock) {
  if (option === "price") return b.price - a.price
  if (option === "gainer") return b.change24h - a.change24h
  if (option === "loser") return a.change24h - b.change24h
  return a.name.localeCompare(b.name)
}

const Mover = memo(function Mover({ stock, onSelect }: { stock: Stock; onSelect: (stock: Stock) => void }) {
  const positive = stock.change24h >= 0
  return <Pressable onPress={() => onSelect(stock)} style={styles.mover} accessibilityRole="button" accessibilityLabel={`Open ${stock.name}, ${stock.ticker}`}><StockMark stock={stock} size={40} /><View style={styles.moverCopy}><Text style={styles.ticker}>{stock.ticker}</Text><Text style={styles.name} numberOfLines={1}>{stock.name}</Text></View><View style={styles.moverPrice}><Text style={styles.price}>{money(stock.price)}</Text><Text style={[styles.change, { color: positive ? colors.greenDeep : colors.red }]}>{positive ? "+" : ""}{stock.change24h.toFixed(2)}%</Text></View></Pressable>
})

const StockRow = memo(function StockRow({ stock, onSelect }: { stock: Stock; onSelect: (stock: Stock) => void }) {
  const positive = stock.change24h >= 0
  return <Pressable onPress={() => onSelect(stock)} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]} accessibilityRole="button" accessibilityLabel={`Open ${stock.name}, ${stock.ticker}`}><StockMark stock={stock} size={42} /><View style={styles.identity}><Text style={styles.ticker}>{stock.ticker}</Text><Text style={styles.name} numberOfLines={1}>{stock.name}</Text></View>{stock.sparkline.length > 1 ? <Sparkline points={stock.sparkline} positive={positive} /> : <View style={styles.noChart}><Text style={styles.noChartText}>—</Text></View>}<View style={styles.rowPrice}><Text style={styles.price}>{money(stock.price)}</Text><Text style={[styles.change, { color: positive ? colors.greenDeep : colors.red }]}>{positive ? "+" : ""}{stock.change24h.toFixed(2)}%</Text></View></Pressable>
})

export function ExploreScreen({ stocks, loading, refreshing, error, onRefresh, onSelect }: { stocks: Stock[]; loading: boolean; refreshing: boolean; error?: string | null; onRefresh: () => void; onSelect: (stock: Stock) => void }) {
  const [sort, setSort] = useState<SortOption>("alphabetical")
  const [sortOpen, setSortOpen] = useState(false)
  const [visible, setVisible] = useState(PAGE_SIZE)
  const trending = useMemo(() => [...stocks].sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, 4), [stocks])
  const sorted = useMemo(() => [...stocks].sort((a, b) => compareStocks(sort, a, b)), [sort, stocks])
  const page = useMemo(() => sorted.slice(0, visible), [sorted, visible])
  const renderStock = useCallback(({ item }: { item: Stock }) => <StockRow stock={item} onSelect={onSelect} />, [onSelect])
  const renderMover = useCallback(({ item }: { item: Stock }) => <Mover stock={item} onSelect={onSelect} />, [onSelect])
  const header = <View>{trending.length > 0 && <View style={styles.moversSection}><Text style={styles.sectionTitle}>Top movers</Text><FlatList data={trending} horizontal showsHorizontalScrollIndicator={false} keyExtractor={(item) => `mover-${item.assetId}`} renderItem={renderMover} contentContainerStyle={styles.moverList} /></View>}<View style={styles.listHeader}><Text style={styles.sectionTitle}>All stocks</Text><View><Pressable onPress={() => setSortOpen((open) => !open)} style={styles.sortButton} accessibilityRole="button" accessibilityLabel={`Sort stocks by ${SORT_LABELS[sort]}`} hitSlop={6}><Text style={styles.sortText}>{SORT_LABELS[sort]}</Text><Text style={styles.sortChevron}>{sortOpen ? "▲" : "▼"}</Text></Pressable>{sortOpen && <View style={styles.dropdown}>{(Object.keys(SORT_LABELS) as SortOption[]).map((option) => <Pressable key={option} onPress={() => { setSort(option); setVisible(PAGE_SIZE); setSortOpen(false) }} style={styles.dropdownItem} accessibilityRole="menuitem"><Text style={[styles.dropdownText, option === sort && styles.dropdownTextActive]}>{SORT_LABELS[option]}</Text>{option === sort && <Text style={styles.check}>✓</Text>}</Pressable>)}</View>}</View></View></View>
  return <FlatList data={page} keyExtractor={(item) => item.assetId} renderItem={renderStock} initialNumToRender={12} maxToRenderPerBatch={10} updateCellsBatchingPeriod={40} windowSize={7} removeClippedSubviews ListHeaderComponent={header} ListEmptyComponent={<View style={styles.empty}>{loading ? <><ActivityIndicator color={colors.greenDeep} /><Text style={styles.emptyTitle}>Loading live stocks…</Text></> : <><Text style={styles.emptyTitle}>{error ? "Live stocks unavailable" : "No stocks available"}</Text><Text style={styles.emptyText}>{error ?? "Pull to refresh when the market catalog is available."}</Text><Pressable style={[styles.retryButton, refreshing && styles.retryButtonDisabled]} disabled={refreshing} onPress={onRefresh} accessibilityRole="button"><Text style={styles.retryText}>{refreshing ? "Retrying…" : "Retry"}</Text></Pressable></>}</View>} onEndReached={() => visible < sorted.length && setVisible((count) => Math.min(count + PAGE_SIZE, sorted.length))} onEndReachedThreshold={0.4} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.greenDeep} />} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" />
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 48 },
  moversSection: { marginBottom: 24 },
  sectionTitle: { color: colors.text, fontSize: 19, fontWeight: "700", letterSpacing: -0.3, marginBottom: 12 },
  moverList: { gap: 10 },
  mover: { width: 232, minHeight: 72, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 12 },
  moverCopy: { flex: 1, minWidth: 0 },
  moverPrice: { alignItems: "flex-end" },
  ticker: { color: colors.text, fontSize: 14, fontWeight: "700" },
  name: { color: colors.muted, fontSize: 11, marginTop: 3 },
  price: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  change: { fontSize: 11, marginTop: 4, fontWeight: "700", fontVariant: ["tabular-nums"] },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  sortButton: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: radius, paddingHorizontal: 11, backgroundColor: colors.surface },
  sortText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  sortChevron: { color: colors.muted, fontSize: 8 },
  dropdown: { position: "absolute", top: 46, right: 0, zIndex: 10, minWidth: 172, backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, paddingVertical: 4, elevation: 5 },
  dropdownItem: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12 },
  dropdownText: { color: colors.text, fontSize: 13 },
  dropdownTextActive: { color: colors.greenDeep, fontWeight: "700" },
  check: { color: colors.greenDeep, fontSize: 15, fontWeight: "700" },
  row: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowPressed: { backgroundColor: colors.soft },
  identity: { flex: 1, minWidth: 0 },
  noChart: { width: 36, alignItems: "center" },
  noChartText: { color: colors.muted, fontSize: 18 },
  rowPrice: { alignItems: "flex-end", minWidth: 74 },
  empty: { alignItems: "center", paddingVertical: 72, paddingHorizontal: 32, gap: 10 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "700", textAlign: "center" },
  emptyText: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center" },
  retryButton: { minHeight: 48, paddingHorizontal: 20, borderRadius: radius, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", marginTop: 4 },
  retryButtonDisabled: { opacity: 0.55 },
  retryText: { color: colors.white, fontSize: 13, fontWeight: "700" },
})
