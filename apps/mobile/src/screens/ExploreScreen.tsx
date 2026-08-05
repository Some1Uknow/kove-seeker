import { useMemo, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native"
import { colors, radius } from "../theme"
import type { SortOption, Stock } from "../types"
import { StockMark, Sparkline, money } from "../components/ui"

const PAGE_SIZE = 20

const SORT_LABELS: Record<SortOption, string> = {
  alphabetical: "Alphabetical",
  price: "Price",
  gainer: "Top gainer",
  loser: "Top loser",
}

function compareStocks(option: SortOption, a: Stock, b: Stock): number {
  switch (option) {
    case "price":
      return b.price - a.price
    case "gainer":
      return b.change24h - a.change24h
    case "loser":
      return a.change24h - b.change24h
    default:
      return a.name.localeCompare(b.name)
  }
}

function TrendingTile({ stock, hero, onPress }: { stock: Stock; hero?: boolean; onPress: () => void }) {
  const positive = stock.change24h >= 0
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.tile, hero && styles.heroTile, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.tileTop}>
        <StockMark stock={stock} size={hero ? 46 : 34} />
        {hero && <Text style={styles.tileHeroChip}>TOP MOVER</Text>}
      </View>
      <View>
        <Text style={styles.tileTicker} numberOfLines={1}>
          {stock.ticker}
        </Text>
        {hero && (
          <Text style={styles.tileName} numberOfLines={1}>
            {stock.name}
          </Text>
        )}
      </View>
      <Text style={[styles.tilePrice, hero && styles.heroPrice]} numberOfLines={1}>
        {money(stock.price)}
      </Text>
      <Text style={[styles.tileChange, { color: positive ? colors.green : colors.red }]}>
        {positive ? "+" : ""}
        {stock.change24h.toFixed(2)}%
      </Text>
    </Pressable>
  )
}

function StockRow({ stock, onPress }: { stock: Stock; onPress: () => void }) {
  const positive = stock.change24h >= 0
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.soft }]}
    >
      <StockMark stock={stock} size={40} />
      <View style={styles.rowIdentity}>
        <Text style={styles.rowTicker}>{stock.ticker}</Text>
        <Text style={styles.rowName} numberOfLines={1}>
          {stock.name}
        </Text>
      </View>
      <Sparkline points={stock.sparkline} positive={positive} />
      <View style={styles.rowPriceBlock}>
        <Text style={styles.rowPrice}>{money(stock.price)}</Text>
        <Text style={[styles.rowChange, { color: positive ? colors.green : colors.red }]}>
          {positive ? "+" : ""}
          {stock.change24h.toFixed(2)}%
        </Text>
      </View>
    </Pressable>
  )
}

export function ExploreScreen({
  stocks,
  loading,
  refreshing,
  onRefresh,
  onSelect,
}: {
  stocks: Stock[]
  loading: boolean
  refreshing: boolean
  onRefresh: () => void
  onSelect: (stock: Stock) => void
}) {
  const [sort, setSort] = useState<SortOption>("alphabetical")
  const [sortOpen, setSortOpen] = useState(false)
  const [visible, setVisible] = useState(PAGE_SIZE)

  const trending = useMemo(
    () => [...stocks].sort((a, b) => Math.abs(b.change24h) - Math.abs(a.change24h)).slice(0, 5),
    [stocks],
  )
  const sorted = useMemo(() => [...stocks].sort((a, b) => compareStocks(sort, a, b)), [stocks, sort])
  const page = useMemo(() => sorted.slice(0, visible), [sorted, visible])

  const header = (
    <View>
      {trending.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Trending</Text>
          <View style={styles.trendingGrid}>
            <TrendingTile stock={trending[0]!} hero onPress={() => onSelect(trending[0]!)} />
            <View style={styles.trendingColumn}>
              {trending.slice(1, 3).map((stock) => (
                <TrendingTile key={stock.assetId} stock={stock} onPress={() => onSelect(stock)} />
              ))}
            </View>
            <View style={styles.trendingColumn}>
              {trending.slice(3, 5).map((stock) => (
                <TrendingTile key={stock.assetId} stock={stock} onPress={() => onSelect(stock)} />
              ))}
            </View>
          </View>
        </>
      )}
      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>All stocks</Text>
        <View>
          <Pressable
            onPress={() => setSortOpen((open) => !open)}
            style={({ pressed }) => [styles.sortButton, pressed && { opacity: 0.7 }]}
            accessibilityRole="button"
            accessibilityLabel={`Sort by ${SORT_LABELS[sort]}`}
            hitSlop={6}
          >
            <Text style={styles.sortButtonText}>Sort: {SORT_LABELS[sort]}</Text>
            <Text style={styles.sortChevron}>{sortOpen ? "▲" : "▼"}</Text>
          </Pressable>
          {sortOpen && (
            <>
              <Pressable style={styles.dropdownBackdrop} onPress={() => setSortOpen(false)} />
              <View style={styles.dropdown}>
                {(Object.keys(SORT_LABELS) as SortOption[]).map((option) => (
                  <Pressable
                    key={option}
                    onPress={() => {
                      setSort(option)
                      setVisible(PAGE_SIZE)
                      setSortOpen(false)
                    }}
                    style={({ pressed }) => [styles.dropdownItem, pressed && { backgroundColor: colors.soft }]}
                  >
                    <Text style={[styles.dropdownLabel, option === sort && { color: colors.green, fontWeight: "700" }]}>
                      {SORT_LABELS[option]}
                    </Text>
                    {option === sort && <Text style={styles.dropdownCheck}>✓</Text>}
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      </View>
    </View>
  )

  return (
    <FlatList
      data={page}
      keyExtractor={(stock) => stock.assetId}
      renderItem={({ item }) => <StockRow stock={item} onPress={() => onSelect(item)} />}
      ListHeaderComponent={header}
      ListEmptyComponent={
        loading ? (
          <View style={styles.empty}>
            <ActivityIndicator color={colors.green} />
            <Text style={styles.emptyText}>Loading stocks…</Text>
          </View>
        ) : (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No stocks available</Text>
            <Text style={styles.emptyText}>Check your connection and try again.</Text>
            <Pressable style={styles.retryButton} onPress={onRefresh}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </Pressable>
          </View>
        )
      }
      onEndReached={() => {
        if (visible < sorted.length) setVisible((count) => Math.min(count + PAGE_SIZE, sorted.length))
      }}
      onEndReachedThreshold={0.4}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} />}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    />
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 40 },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: "700", letterSpacing: -0.4, marginBottom: 12 },
  trendingGrid: { flexDirection: "row", gap: 10, marginBottom: 24 },
  trendingColumn: { flex: 1, gap: 10 },
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 8,
    justifyContent: "space-between",
    minHeight: 132,
  },
  heroTile: { flex: 1.4, minHeight: 274, padding: 14 },
  tileTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  tileHeroChip: { color: colors.green, fontSize: 9, fontWeight: "700", letterSpacing: 0.6, backgroundColor: colors.greenSoft, paddingHorizontal: 6, paddingVertical: 3, borderRadius: 4, overflow: "hidden" },
  tileTicker: { color: colors.text, fontSize: 13, fontWeight: "700" },
  tileName: { color: colors.muted, fontSize: 11, marginTop: 2 },
  tilePrice: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  heroPrice: { fontSize: 17 },
  tileChange: { fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  sortButton: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 38, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius, paddingHorizontal: 10, paddingVertical: 7 },
  sortButtonText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  sortChevron: { color: colors.muted, fontSize: 8 },
  dropdownBackdrop: { position: "absolute", top: -160, left: -220, right: -40, bottom: -300 },
  dropdown: { position: "absolute", top: 38, right: 0, backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, minWidth: 168, paddingVertical: 4, elevation: 6, shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  dropdownItem: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 11 },
  dropdownLabel: { color: colors.text, fontSize: 13 },
  dropdownCheck: { color: colors.green, fontSize: 13, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowIdentity: { flex: 1, minWidth: 80 },
  rowTicker: { color: colors.text, fontSize: 14, fontWeight: "700" },
  rowName: { color: colors.muted, fontSize: 11, marginTop: 2 },
  rowPriceBlock: { alignItems: "flex-end" },
  rowPrice: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  rowChange: { fontSize: 10, marginTop: 4, fontWeight: "700", fontVariant: ["tabular-nums"] },
  empty: { alignItems: "center", paddingVertical: 60, gap: 10 },
  emptyText: { color: colors.muted, fontSize: 13 },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  retryButton: { marginTop: 6, backgroundColor: colors.green, borderRadius: radius, paddingHorizontal: 20, paddingVertical: 10 },
  retryButtonText: { color: colors.white, fontSize: 13, fontWeight: "700" },
})
