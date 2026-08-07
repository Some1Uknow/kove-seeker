import { memo, useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from "react-native"
import { colors, radius, radiusSmall } from "../theme"
import type { SortOption, Stock } from "../types"
import { AppText, Sparkline, StockMark, money } from "../components/ui"
import { changeTone, compareChange24h, formatChange24h } from "../market-change"

const Text = AppText
const PAGE_SIZE = 20
const SORT_LABELS: Record<SortOption, string> = { alphabetical: "Alphabetical", price: "Price", gainer: "Top gainer", loser: "Top loser" }

function compareStocks(option: SortOption, a: Stock, b: Stock) {
  if (option === "price") return b.price - a.price
  if (option === "gainer") return compareChange24h("desc", a.change24h, b.change24h)
  if (option === "loser") return compareChange24h("asc", a.change24h, b.change24h)
  return a.name.localeCompare(b.name)
}

const MoverTile = memo(function MoverTile({ stock, width, onSelect }: { stock: Stock; width: number; onSelect: (stock: Stock) => void }) {
  const tone = changeTone(stock.change24h)
  const positive = tone === "up"
  return (
    <Pressable
      onPress={() => onSelect(stock)}
      style={({ pressed }) => [styles.moverTile, { width, height: width }, pressed && styles.tilePressed]}
      accessibilityRole="button"
      accessibilityLabel={`Open ${stock.name}, ${stock.ticker}, ${tone === "up" ? "up" : "down"} ${Math.abs(stock.change24h ?? 0).toFixed(2)} percent`}
    >
      <View style={styles.tileTop}>
        <StockMark stock={stock} size={42} />
        <View style={[styles.changeBadge, positive ? styles.gainBadge : styles.lossBadge]}>
          <Text style={[styles.changeBadgeText, { color: positive ? colors.greenDeep : colors.red }]}>{formatChange24h(stock.change24h)}</Text>
        </View>
      </View>
      <View style={styles.tileBottom}>
        <Text style={styles.tileTicker}>{stock.ticker}</Text>
        <Text style={styles.tileName} numberOfLines={1}>{stock.name}</Text>
        <Text style={styles.tilePrice}>{money(stock.price)}</Text>
      </View>
    </Pressable>
  )
})

const StockRow = memo(function StockRow({ stock, compact, onSelect }: { stock: Stock; compact: boolean; onSelect: (stock: Stock) => void }) {
  const tone = changeTone(stock.change24h)
  const positive = tone === "up"
  return (
    <Pressable
      onPress={() => onSelect(stock)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={`Open ${stock.name}, ${stock.ticker}`}
    >
      <StockMark stock={stock} size={40} />
      <View style={styles.identity}>
        <Text style={styles.ticker}>{stock.ticker}</Text>
        <Text style={styles.name} numberOfLines={1}>{stock.name}</Text>
      </View>
      {!compact && (stock.sparkline.length > 1 ? <Sparkline points={stock.sparkline} positive={positive} /> : <View style={styles.noChart}><Text style={styles.noChartText}>—</Text></View>)}
      <View style={styles.rowPrice}>
        <Text style={styles.price}>{money(stock.price)}</Text>
        <Text style={[styles.change, { color: tone === "up" ? colors.greenDeep : tone === "down" ? colors.red : colors.muted }]}>{formatChange24h(stock.change24h)}</Text>
      </View>
    </Pressable>
  )
})

export function ExploreScreen({ stocks, loading, refreshing, error, onRefresh, onSelect }: { stocks: Stock[]; loading: boolean; refreshing: boolean; error?: string | null; onRefresh: () => void; onSelect: (stock: Stock) => void }) {
  const { width: viewportWidth } = useWindowDimensions()
  const [sort, setSort] = useState<SortOption>("alphabetical")
  const [sortOpen, setSortOpen] = useState(false)
  const [visible, setVisible] = useState(PAGE_SIZE)
  const tileWidth = Math.floor((viewportWidth - 32 - 10) / 2)
  const compactRows = viewportWidth < 370
  const gainers = useMemo(() => stocks.filter((stock) => changeTone(stock.change24h) === "up").sort((a, b) => compareChange24h("desc", a.change24h, b.change24h)).slice(0, 4), [stocks])
  const losers = useMemo(() => stocks.filter((stock) => changeTone(stock.change24h) === "down").sort((a, b) => compareChange24h("asc", a.change24h, b.change24h)).slice(0, 4), [stocks])
  const sorted = useMemo(() => [...stocks].sort((a, b) => compareStocks(sort, a, b)), [sort, stocks])
  const page = useMemo(() => sorted.slice(0, visible), [sorted, visible])
  const hasMore = page.length < sorted.length

  useEffect(() => setVisible(PAGE_SIZE), [sort, stocks])

  const renderStock = useCallback(({ item }: { item: Stock }) => <StockRow stock={item} compact={compactRows} onSelect={onSelect} />, [compactRows, onSelect])
  const loadMore = useCallback(() => {
    if (hasMore) setVisible((count) => Math.min(count + PAGE_SIZE, sorted.length))
  }, [hasMore, sorted.length])
  const moverGrid = useCallback((items: Stock[]) => <View style={styles.moverGrid}>{items.map((stock) => <MoverTile key={stock.assetId} stock={stock} width={tileWidth} onSelect={onSelect} />)}</View>, [onSelect, tileWidth])

  const header = (
    <View>
      {gainers.length > 0 && <View style={styles.marketSection}><Text style={styles.sectionTitle}>Top gainers</Text>{moverGrid(gainers)}</View>}
      {losers.length > 0 && <View style={styles.marketSection}><Text style={styles.sectionTitle}>Top losers</Text>{moverGrid(losers)}</View>}
      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>All stocks</Text>
        <View>
          <Pressable onPress={() => setSortOpen((open) => !open)} style={({ pressed }) => [styles.sortButton, pressed && styles.tilePressed]} accessibilityRole="button" accessibilityState={{ expanded: sortOpen }} accessibilityLabel={`Sort stocks by ${SORT_LABELS[sort]}`}>
            <Text style={styles.sortText}>{SORT_LABELS[sort]}</Text><Text style={styles.sortChevron}>{sortOpen ? "▲" : "▼"}</Text>
          </Pressable>
          {sortOpen && <View style={styles.dropdown}>{(Object.keys(SORT_LABELS) as SortOption[]).map((option) => <Pressable key={option} onPress={() => { setSort(option); setSortOpen(false) }} style={styles.dropdownItem} accessibilityRole="menuitem"><Text style={[styles.dropdownText, option === sort && styles.dropdownTextActive]}>{SORT_LABELS[option]}</Text>{option === sort && <Text style={styles.check}>✓</Text>}</Pressable>)}</View>}
        </View>
      </View>
    </View>
  )

  return (
    <FlatList
      data={page}
      keyExtractor={(item) => item.assetId}
      renderItem={renderStock}
      initialNumToRender={12}
      maxToRenderPerBatch={10}
      updateCellsBatchingPeriod={40}
      windowSize={7}
      removeClippedSubviews
      ListHeaderComponent={header}
      ListFooterComponent={hasMore ? <View style={styles.loadingMore}><ActivityIndicator size="small" color={colors.greenDeep} /></View> : null}
      ListEmptyComponent={<View style={styles.empty}>{loading ? <><ActivityIndicator color={colors.greenDeep} /><Text style={styles.emptyTitle}>Loading live stocks…</Text></> : <><Text style={styles.emptyTitle}>{error ? "Live stocks unavailable" : "No stocks available"}</Text><Text style={styles.emptyText}>{error ?? "Pull to refresh when the market catalog is available."}</Text><Pressable style={[styles.retryButton, refreshing && styles.retryButtonDisabled]} disabled={refreshing} onPress={onRefresh} accessibilityRole="button"><Text style={styles.retryText}>{refreshing ? "Retrying…" : "Retry"}</Text></Pressable></>}</View>}
      onEndReached={loadMore}
      onEndReachedThreshold={0.55}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.greenDeep} colors={[colors.greenDeep]} />}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    />
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 36 },
  marketSection: { marginBottom: 26 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: "700", letterSpacing: -0.35, marginBottom: 11 },
  moverGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  moverTile: { justifyContent: "space-between", backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 13 },
  tilePressed: { opacity: 0.72, transform: [{ scale: 0.985 }] },
  tileTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 6 },
  tileBottom: { minWidth: 0 },
  tileTicker: { color: colors.text, fontSize: 17, fontWeight: "700", letterSpacing: -0.25 },
  tileName: { color: colors.muted, fontSize: 11, marginTop: 2 },
  tilePrice: { color: colors.text, fontSize: 15, fontWeight: "600", marginTop: 9, fontVariant: ["tabular-nums"] },
  changeBadge: { paddingHorizontal: 7, paddingVertical: 5, borderRadius: radiusSmall },
  gainBadge: { backgroundColor: colors.greenSoft },
  lossBadge: { backgroundColor: "#FCEAEC" },
  changeBadgeText: { fontSize: 10, fontWeight: "700", fontVariant: ["tabular-nums"] },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2, marginBottom: 3, zIndex: 20 },
  sortButton: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: radiusSmall, paddingHorizontal: 11, backgroundColor: colors.soft },
  sortText: { color: colors.text, fontSize: 11, fontWeight: "600" },
  sortChevron: { color: colors.muted, fontSize: 7 },
  dropdown: { position: "absolute", top: 48, right: 0, zIndex: 30, minWidth: 176, backgroundColor: colors.surface, borderRadius: radius, paddingVertical: 5, elevation: 8, shadowColor: colors.black, shadowOpacity: 0.12, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  dropdownItem: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 13 },
  dropdownText: { color: colors.text, fontSize: 12 },
  dropdownTextActive: { color: colors.greenDeep, fontWeight: "700" },
  check: { color: colors.greenDeep, fontSize: 14, fontWeight: "700" },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowPressed: { backgroundColor: colors.soft },
  identity: { flex: 1, minWidth: 0 },
  ticker: { color: colors.text, fontSize: 13, fontWeight: "700" },
  name: { color: colors.muted, fontSize: 10.5, marginTop: 2 },
  noChart: { width: 36, alignItems: "center" },
  noChartText: { color: colors.muted, fontSize: 16 },
  rowPrice: { alignItems: "flex-end", minWidth: 74 },
  price: { color: colors.text, fontSize: 12.5, fontWeight: "600", fontVariant: ["tabular-nums"] },
  change: { fontSize: 10.5, marginTop: 3, fontWeight: "700", fontVariant: ["tabular-nums"] },
  loadingMore: { height: 52, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", paddingVertical: 72, paddingHorizontal: 32, gap: 10 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "700", textAlign: "center" },
  emptyText: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center" },
  retryButton: { minHeight: 48, paddingHorizontal: 20, borderRadius: radius, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", marginTop: 4 },
  retryButtonDisabled: { opacity: 0.55 },
  retryText: { color: colors.white, fontSize: 13, fontWeight: "700" },
})
