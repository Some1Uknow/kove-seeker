import NetInfo from "@react-native-community/netinfo"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { StatusBar } from "expo-status-bar"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  AppState,
  Image,
  KeyboardAvoidingView,
  LayoutAnimation,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  UIManager,
  View,
} from "react-native"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"

if (Platform.OS === "android" && UIManager?.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true)
}

import { ApiUnconfiguredError, createOrder, getApiConfig, getHoldings, getOrders, getQuotes, getStocks, submitOrder } from "./src/api"
import { colors, radius } from "./src/theme"
import type { Holding, Order, QuoteCandidate, QuoteResponse, Stock, StocksTab } from "./src/types"
import { WalletProvider } from "./src/WalletContext"
import { useKoveWallet } from "./src/wallet"
import { ExploreScreen } from "./src/screens/ExploreScreen"
import { StockDetailScreen } from "./src/screens/StockDetailScreen"
import { LogoMark } from "./src/components/ui"

const koveWordmark = require("../../src/assets/kove-wordmark.png")

const SOL_USD = 73.97 // demo fallback rate — the live rate comes from the server per quote (quote.solUsd)

function money(value: number | string, digits = 2) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return "—"
  return `$${numeric.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

function shortAddress(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`
}

function userError(error: unknown) {
  const message = error instanceof Error ? error.message : "Something went wrong"
  if (/reject/i.test(message)) return "Transaction cancelled"
  if (/timeout/i.test(message)) return "Wallet did not respond. Please try again."
  if (/network|abort|fetch/i.test(message)) return "Network unavailable. Check your connection and retry."
  return message
}

function Splash() {
  return (
    <SafeAreaView style={styles.splash}>
      <LogoMark size={56} />
      <Text style={styles.splashCopy}>The best route to onchain stocks.</Text>
      <ActivityIndicator style={{ marginTop: 28 }} color={colors.green} />
    </SafeAreaView>
  )
}

function SegmentTabs({ active, onChange }: { active: StocksTab; onChange: (tab: StocksTab) => void }) {
  const labels: Record<StocksTab, string> = { explore: "Explore", holdings: "Holdings" }
  return (
    <View style={styles.segmentTabs}>
      {(["explore", "holdings"] as StocksTab[]).map((tab) => (
        <Pressable
          key={tab}
          style={({ pressed }) => [styles.segmentTab, pressed && styles.pressed]}
          onPress={() => onChange(tab)}
          accessibilityRole="tab"
          accessibilityState={{ selected: active === tab }}
          hitSlop={6}
        >
          <Text style={[styles.segmentTabText, active === tab && styles.segmentTabTextActive]}>{labels[tab]}</Text>
          {active === tab && <View style={styles.segmentIndicator} />}
        </Pressable>
      ))}
    </View>
  )
}

function EmptyState({ title, copy, action }: { title: string; copy: string; action?: React.ReactNode }) {
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyIcon}>
        <Text style={styles.emptyIconText}>k</Text>
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyCopy}>{copy}</Text>
      {action}
    </View>
  )
}

function HoldingsView({ holdings, connected, error, onRefresh, onConnect }: { holdings: Holding[]; connected: boolean; error: boolean; onRefresh: () => void; onConnect: () => void }) {
  const [expanded, setExpanded] = useState<string | null>(holdings[0]?.assetId ?? null)
  if (!connected) {
    return (
      <EmptyState
        title="See your holdings"
        copy="Connect a Solana wallet to group xStocks and Ondo positions by company."
        action={
          <Pressable style={styles.primarySmall} onPress={onConnect}>
            <Text style={styles.primarySmallText}>Connect wallet</Text>
          </Pressable>
        }
      />
    )
  }
  if (error) {
    return (
      <EmptyState
        title="Couldn't load your holdings"
        copy="The Solana RPC or API didn't respond. Pull to refresh and try again."
        action={
          <Pressable style={styles.primarySmall} onPress={onRefresh}>
            <Text style={styles.primarySmallText}>Retry</Text>
          </Pressable>
        }
      />
    )
  }
  const total = holdings.reduce((sum, holding) => sum + holding.valueUsd, 0)
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      refreshControl={<RefreshControl refreshing={false} onRefresh={onRefresh} tintColor={colors.green} />}
    >
      <View style={styles.portfolioCard}>
        <Text style={styles.mutedLabelLight}>Current value</Text>
        <Text style={styles.portfolioValue}>{money(total)}</Text>
        <Text style={styles.portfolioGain}>Onchain balances · {holdings.length} position{holdings.length === 1 ? "" : "s"}</Text>
      </View>
      <Text style={styles.sectionTitle}>Your stocks</Text>
      {holdings.length === 0 ? (
        <EmptyState title="No stocks yet" copy="Your confirmed tokenized-stock purchases will appear here." />
      ) : (
        holdings.map((holding) => (
          <View key={holding.assetId} style={styles.holdingCard}>
            <Pressable style={styles.holdingTop} onPress={() => setExpanded(expanded === holding.assetId ? null : holding.assetId)}>
              <View style={styles.stockMark}>
                <Text style={styles.stockMarkText}>{holding.ticker.slice(0, 2)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stockTicker}>{holding.ticker}</Text>
                <Text style={styles.stockName}>
                  {holding.name} · {holding.variants.length} issuer{holding.variants.length === 1 ? "" : "s"}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.stockPrice}>{money(holding.valueUsd)}</Text>
                <Text style={styles.expandText}>{expanded === holding.assetId ? "Hide" : "Details"}</Text>
              </View>
            </Pressable>
            {expanded === holding.assetId && (
              <View style={styles.variantBreakdown}>
                {holding.variants.map((variant) => (
                  <View key={variant.variantId} style={styles.variantHolding}>
                    <View>
                      <Text style={styles.variantSymbol}>{variant.symbol}</Text>
                      <Text style={styles.stockName}>{variant.issuerLabel}</Text>
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.variantSymbol}>{Number(variant.scaledAmount).toFixed(4)} shares</Text>
                      <Text style={styles.stockName}>
                        {money(variant.valueUsd)} · Avg {variant.averageCostUsd ? money(variant.averageCostUsd) : "—"}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        ))
      )}
    </ScrollView>
  )
}

function OrdersList({ orders, error }: { orders: Order[]; error: boolean }) {
  if (error && orders.length === 0) return <Text style={styles.profileMuted}>Couldn't load your orders — pull to refresh.</Text>
  if (orders.length === 0) return <Text style={styles.profileMuted}>No orders yet. Your market buys will appear here.</Text>
  return (
    <View>
      {orders.map((order) => (
        <View key={order.id} style={styles.orderRow}>
          <View style={styles.orderIcon}>
            <Text style={styles.orderIconText}>{order.ticker.slice(0, 2)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.stockTicker}>Bought {order.ticker}</Text>
            <Text style={styles.stockName}>
              {order.issuerLabel} · {order.venueLabel}
            </Text>
            <Text style={styles.orderDate}>{new Date(order.createdAt).toLocaleDateString()}</Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.stockPrice}>{money(order.inputAmountUsdc)}</Text>
            <Text
              style={[
                styles.orderStatus,
                order.status === "confirmed"
                  ? styles.statusConfirmed
                  : order.status === "failed"
                    ? styles.statusFailed
                    : styles.statusPending,
              ]}
            >
              {order.status === "confirmed" ? "Confirmed" : order.status === "failed" ? "Failed" : "Awaiting signature"}
            </Text>
          </View>
        </View>
      ))}
    </View>
  )
}

function ProfileSheet({
  visible,
  orders,
  ordersError,
  demo,
  onClose,
}: {
  visible: boolean
  orders: Order[]
  ordersError: boolean
  demo: boolean
  onClose: () => void
}) {
  const { address, connect, connecting, disconnect } = useKoveWallet()
  const [connectError, setConnectError] = useState<string | null>(null)

  function handleWalletPress() {
    setConnectError(null)
    if (address) {
      disconnect().catch(() => setConnectError("Couldn't disconnect — try again"))
    } else {
      connect().catch(() => setConnectError("Couldn't connect — open your wallet app and try again"))
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.profilePage}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>Profile</Text>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.closeButton}>×</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.profileContent}>
          <View style={styles.profileCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{address ? address.slice(0, 2).toUpperCase() : "K"}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName}>{address ? "Solana wallet" : "Not connected"}</Text>
              <Text style={styles.profileSub}>{address ? shortAddress(address) : "Connect to trade and see holdings"}</Text>
            </View>
            <Pressable
              style={({ pressed }) => [styles.walletButton, pressed && styles.pressed]}
              onPress={handleWalletPress}
              accessibilityRole="button"
              accessibilityLabel={address ? "Disconnect wallet" : "Connect wallet"}
              hitSlop={8}
            >
              {connecting ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.walletButtonText}>{address ? "Disconnect" : "Connect"}</Text>
              )}
            </Pressable>
          </View>
          {connectError && <Text style={styles.warningText}>{connectError}</Text>}

          <Text style={styles.sectionTitle}>Your orders</Text>
          <View style={styles.ordersCard}>
            <OrdersList orders={orders} error={ordersError} />
          </View>

          <View style={styles.aboutCard}>
            <Text style={styles.aboutTitle}>Kove · {demo ? "demo build" : "beta build"}</Text>
            <Text style={styles.aboutCopy}>
              {demo
                ? "Quotes and prices are demo data until API keys are configured. Tokenized stocks are issuer products, not the underlying registered shares."
                : "Live quotes and prices, routed across Jupiter, Raydium, Orca, and Orca. Tokenized stocks are issuer products, not the underlying registered shares."}
            </Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

function SearchModal({ visible, stocks, onClose, onSelect }: { visible: boolean; stocks: Stock[]; onClose: () => void; onSelect: (stock: Stock) => void }) {
  const [query, setQuery] = useState("")
  const results = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return needle
      ? stocks.filter(
          (stock) =>
            stock.name.toLowerCase().includes(needle) ||
            stock.ticker.toLowerCase().includes(needle) ||
            stock.variants.some((variant) => variant.symbol.toLowerCase().includes(needle)),
        )
      : stocks
  }, [query, stocks])
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.modalPage}>
        <View style={styles.searchHeader}>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close search">
            <Text style={styles.backButton}>‹</Text>
          </Pressable>
          <View style={styles.searchField}>
            <Text style={styles.searchGlyph}>⌕</Text>
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder="Search name or ticker"
              placeholderTextColor={colors.muted}
              style={styles.searchInput}
              autoCapitalize="characters"
            />
          </View>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.searchResults}>
          <Text style={styles.resultsLabel}>{query ? `${results.length} RESULTS` : "ALL STOCKS"}</Text>
          {results.map((stock) => (
            <Pressable
              key={stock.assetId}
              style={styles.searchResult}
              onPress={() => {
                onSelect(stock)
                onClose()
              }}
            >
              <View style={styles.searchMark}>
                <Text style={styles.searchMarkText}>{stock.ticker.slice(0, 2)}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stockTicker}>{stock.ticker}</Text>
                <Text style={styles.stockName}>
                  {stock.name} · {stock.variants.map((variant) => variant.symbol).join(" / ")}
                </Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
          {results.length === 0 && <EmptyState title="No stock found" copy="Try a company name, ticker, xStock, or Ondo symbol." />}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

function RouteRow({ candidate, selected, best, onPress }: { candidate: QuoteCandidate; selected: boolean; best: boolean; onPress: () => void }) {
  return (
    <Pressable style={[styles.routeRow, selected && styles.routeRowSelected]} onPress={onPress}>
      <View style={[styles.radio, selected && styles.radioSelected]}>{selected && <View style={styles.radioDot} />}</View>
      <View style={{ flex: 1 }}>
        <View style={styles.routeTitleLine}>
          <Text style={styles.routeTitle}>
            {candidate.symbol} · {candidate.venueLabel}
          </Text>
          {best && <Text style={styles.bestBadge}>BEST</Text>}
        </View>
        <Text style={styles.routeMeta}>
          {candidate.issuerLabel} · {candidate.routeLabel}
          {candidate.feeBps ? ` · Kove fee ${(candidate.feeBps / 100).toFixed(2)}%` : ""}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={styles.routeOutput}>{Number(candidate.scaledOutput).toFixed(5)}</Text>
        <Text style={styles.routeMeta}>{money(candidate.effectivePriceUsd)} / share</Text>
      </View>
    </Pressable>
  )
}

type PayAsset = "USDC" | "SOL"

function BuySheet({ stock, visible, onClose, onOrderComplete }: { stock: Stock; visible: boolean; onClose: () => void; onOrderComplete: (order: Order) => void }) {
  const { address, connect, signTransactions } = useKoveWallet()
  const [amount, setAmount] = useState("500")
  const [payAsset, setPayAsset] = useState<PayAsset>("USDC")
  const [quote, setQuote] = useState<QuoteResponse | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState<"amount" | "routes" | "review" | "signing" | "success">("amount")
  const [error, setError] = useState<string | null>(null)
  const [countryCode, setCountryCode] = useState("")
  const [notUsPerson, setNotUsPerson] = useState(false)
  const [understoodTokenized, setUnderstoodTokenized] = useState(false)
  const eligible = notUsPerson && understoodTokenized
  const countryValid = /^[A-Z]{2}$/.test(countryCode)
  const [lastExecutionMode, setLastExecutionMode] = useState<"fixture" | "live" | null>(null)
  const submittedRef = useRef<string | null>(null)
  const idempotencyRef = useRef<string | null>(null) // stable per buy session — server dedupes retries
  const [listPaused, setListPaused] = useState(false) // user is scrolling the routes list — hold the re-rank
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null)
  const [nowMs, setNowMs] = useState(0)

  useEffect(() => {
    if (!visible) return
    setCompletedOrder(null)
  }, [visible])

  // 1s tick while the user is on review/signing so the quote-age line stays honest.
  useEffect(() => {
    if (stage !== "review" && stage !== "signing") return
    const interval = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [stage])

  const quoteExpiresAt = quote ? Date.parse(quote.expiresAt) : 0
  const quoteExpired = Boolean(quote && nowMs > 0 && nowMs > quoteExpiresAt)

  useEffect(() => {
    if (visible) {
      setStage("amount")
      setQuote(null)
      setSelectedId(null)
      setError(null)
      setPayAsset("USDC")
      setLastExecutionMode(null)
      submittedRef.current = null
      idempotencyRef.current = null
      AsyncStorage.getItem("kove_country_code")
        .then((saved) => saved && setCountryCode(saved))
        .catch(() => {})
    }
  }, [visible, stock.assetId])

  const selected = quote?.candidates.find((candidate) => candidate.id === selectedId) ?? null
  const solUsd = quote?.solUsd ?? SOL_USD // live rate from server; SOL_USD is the labeled demo fallback
  const effectiveUsdc = payAsset === "SOL" ? Number(amount) * solUsd : Number(amount)

  const refreshingRef = useRef(false)
  const fetchQuotes = useCallback(
    async (preserveSelection = false) => {
      if (refreshingRef.current) return
      if (!Number.isFinite(effectiveUsdc) || effectiveUsdc < 1) return setError("Enter at least 1 USDC")
      refreshingRef.current = true
      setLoading(true)
      setError(null)
      try {
        const next = await getQuotes(stock, effectiveUsdc.toFixed(2), address)
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
        setQuote(next)
        setSelectedId((current) =>
          preserveSelection && current && next.candidates.some((candidate) => candidate.id === current) ? current : next.winnerId,
        )
        setStage("routes")
      } catch (nextError) {
        if (!preserveSelection) setError(userError(nextError))
      } finally {
        refreshingRef.current = false
        setLoading(false)
      }
    },
    [address, effectiveUsdc, stock],
  )

  useEffect(() => {
    if (stage !== "routes") return
    const interval = setInterval(() => {
      if (listPaused) return // don't reshuffle rows under the user's finger
      fetchQuotes(true)
    }, 1200)
    return () => clearInterval(interval)
  }, [stage, fetchQuotes, listPaused])

  const execute = useCallback(async () => {
    if (!selected) return
    if (submittedRef.current) return setError("This order was already submitted — check your profile. Do not retry.")
    if (quote?.mode === "fixture") return setError("Demo mode — orders are not executed. Configure API keys for live trading.")
    if (quoteExpired) {
      setStage("routes")
      await fetchQuotes(true)
      return
    }
    setError(null)
    setLoading(true)
    try {
      const walletAddress = address ?? (await connect())
      const country = countryCode.trim().toUpperCase()
      if (country.length !== 2 || !eligible) throw new Error("Confirm your eligible country and the risk acknowledgement")
      await AsyncStorage.setItem("kove_country_code", country)
      setStage("signing")
      idempotencyRef.current ??= `kove-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      const built = await createOrder(selected, country, walletAddress, idempotencyRef.current)
      submittedRef.current = built.order.id
      if (built.executionMode === "fixture") {
        setLastExecutionMode("fixture")
        setCompletedOrder(built.order)
        onOrderComplete(built.order)
        setStage("success")
        return
      }
      try {
        const signed = await signTransactions(built.serializedTransactions)
        const result = await submitOrder(built.order.id, signed)
        setLastExecutionMode("live")
        setCompletedOrder(result.order)
        onOrderComplete(result.order)
        setStage("success")
      } catch (submitError) {
        // The order may have landed on-chain even though the server call failed.
        setError(`Order ${built.order.id.slice(0, 8)} was submitted — check your profile. Do not retry.`)
        setStage("review")
      }
    } catch (nextError) {
      setError(userError(nextError))
      setStage("review")
    } finally {
      setLoading(false)
    }
  }, [address, connect, countryCode, eligible, onOrderComplete, quote?.mode, quoteExpired, selected, signTransactions, fetchQuotes])

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.buyPage}>
        <View style={styles.buyHeader}>
          <Pressable onPress={stage === "amount" ? onClose : () => setStage(stage === "review" ? "routes" : "amount")} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back">
            <Text style={styles.backButton}>‹</Text>
          </Pressable>
          <Text style={styles.buyHeaderTitle}>{stage === "success" ? "Order placed" : `Buy ${stock.ticker}`}</Text>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.closeButton}>×</Text>
          </Pressable>
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={styles.buyContent}
            keyboardShouldPersistTaps="handled"
            onScrollBeginDrag={() => setListPaused(true)}
            onScrollEndDrag={() => setListPaused(false)}
          >
            {stage === "amount" && (
              <>
                <View style={styles.buyStockIdentity}>
                  <View style={styles.buyMark}>
                    <Text style={styles.buyMarkText}>{stock.ticker.slice(0, 2)}</Text>
                  </View>
                  <View>
                    <Text style={styles.buyStockName}>{stock.name}</Text>
                    <Text style={styles.stockName}>{stock.variants.length} issuer variants compared</Text>
                  </View>
                </View>
                <View style={styles.amountCard}>
                  <View style={styles.payAssetRow}>
                    {(["USDC", "SOL"] as PayAsset[]).map((asset) => (
                      <Pressable
                        key={asset}
                        onPress={() => setPayAsset(asset)}
                        style={({ pressed }) => [styles.payAssetChip, payAsset === asset && styles.payAssetChipActive, pressed && { opacity: 0.7 }]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: payAsset === asset }}
                        accessibilityLabel={`Pay in ${asset}`}
                        hitSlop={6}
                      >
                        <Text style={[styles.payAssetText, payAsset === asset && styles.payAssetTextActive]}>{asset}</Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={styles.mutedLabel}>You pay</Text>
                  <View style={styles.amountLine}>
                    <Text style={styles.currencySign}>{payAsset === "SOL" ? "◎" : "$"}</Text>
                    <TextInput
                      value={amount}
                      onChangeText={setAmount}
                      keyboardType="decimal-pad"
                      style={styles.amountInput}
                      selectTextOnFocus
                    />
                    <Text style={styles.usdcPill}>{payAsset}</Text>
                  </View>
                  <Text style={styles.amountHint}>
                    Minimum 1 USDC · Market buy{payAsset === "SOL" ? ` · 1 SOL ≈ ${money(solUsd)}${quote?.solUsd ? "" : " (demo rate)"}` : ""}
                  </Text>
                </View>
                <View style={styles.compareExplainer}>
                  <Text style={styles.compareIcon}>↗</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.compareTitle}>Kove checks every combination</Text>
                    <Text style={styles.compareCopy}>
                      {stock.variants.map((variant) => variant.symbol).join(" and ")} across Jupiter, Raydium, and Orca
                      for the best price.
                    </Text>
                  </View>
                </View>
                <Pressable
                  style={({ pressed }) => [styles.primaryButton, (loading || !Number.isFinite(effectiveUsdc) || effectiveUsdc < 1) && styles.buttonDisabled, pressed && { opacity: 0.9 }]}
                  onPress={() => fetchQuotes()}
                  disabled={loading || !Number.isFinite(effectiveUsdc) || effectiveUsdc < 1}
                >
                  {loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>Find best quote</Text>}
                </Pressable>
              </>
            )}
            {stage === "routes" && quote && (
              <>
                <View style={styles.bestSummary}>
                  <Text style={styles.bestSummaryLabel}>BEST QUOTE FOUND</Text>
                  <Text style={styles.bestSummaryValue}>{selected ? Number(selected.scaledOutput).toFixed(5) : "—"} shares</Text>
                  <Text style={styles.bestSummaryMeta}>
                    for {money(effectiveUsdc)}
                    {quote.mode === "live" ? " · refreshes before signing" : " · demo quotes — not live"}
                  </Text>
                </View>
                <View style={styles.routeSectionTitle}>
                  <Text style={styles.sectionTitle}>Compare routes</Text>
                  <Text style={styles.livePill}>{quote.mode === "live" ? "LIVE" : "DEMO"}</Text>
                </View>
                {loading && quote.mode === "live" && <Text style={styles.updatingText}>Updating every second…</Text>}
                {quote.mode === "fixture" && <Text style={styles.warningText}>Demo quotes — no live venue was checked. Buying is disabled in demo mode.</Text>}
                {(() => {
                  const groups = new Map<string, QuoteCandidate[]>()
                  for (const candidate of quote.candidates) {
                    const list = groups.get(candidate.issuerLabel) ?? []
                    list.push(candidate)
                    groups.set(candidate.issuerLabel, list)
                  }
                  const entries = Array.from(groups.entries())
                    .map(([issuer, candidates]) => ({
                      issuer,
                      candidates: [...candidates].sort(
                        (a, b) => Number(a.effectivePriceUsd) - Number(b.effectivePriceUsd),
                      ),
                      bestIssuer: candidates.some((candidate) => candidate.id === quote.winnerId),
                    }))
                    .sort((a, b) => Number(b.bestIssuer) - Number(a.bestIssuer))
                  return entries.map((group) => (
                    <View key={group.issuer} style={styles.issuerGroup}>
                      <View style={styles.issuerHeader}>
                        <Text style={styles.issuerHeaderText}>{group.issuer}</Text>
                        {group.bestIssuer && <Text style={styles.issuerBestBadge}>BEST ISSUER</Text>}
                      </View>
                      {group.candidates.map((candidate) => (
                        <RouteRow
                          key={candidate.id}
                          candidate={candidate}
                          selected={candidate.id === selectedId}
                          best={candidate.id === quote.winnerId}
                          onPress={() => setSelectedId(candidate.id)}
                        />
                      ))}
                    </View>
                  ))
                })()}
                {quote.warnings.map((warning) => (
                  <Text key={warning} style={styles.warningText}>
                    {warning}
                  </Text>
                ))}
                <Pressable
                  style={({ pressed }) => [styles.primaryButton, quote.mode === "fixture" && styles.buttonDisabled, pressed && { opacity: 0.9 }]}
                  onPress={() => setStage("review")}
                  disabled={quote.mode === "fixture"}
                >
                  <Text style={styles.primaryButtonText}>
                    {quote.mode === "fixture" ? "Demo mode — live trading disabled" : "Review order"}
                  </Text>
                </Pressable>
              </>
            )}
            {(stage === "review" || stage === "signing") && selected && (
              <>
                <View style={styles.reviewHero}>
                  <Text style={styles.reviewTicker}>{selected.symbol}</Text>
                  <Text style={styles.reviewShares}>{Number(selected.scaledOutput).toFixed(5)} shares</Text>
                  <Text style={styles.reviewSub}>
                    {selected.issuerLabel} via {selected.venueLabel}
                  </Text>
                </View>
                <View style={styles.reviewCard}>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>You pay</Text>
                    <Text style={styles.reviewValue}>
                      {payAsset === "SOL" ? `${amount} SOL` : `${money(amount)} USDC`}
                    </Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Effective price</Text>
                    <Text style={styles.reviewValue}>{money(selected.effectivePriceUsd)} / share</Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Price impact</Text>
                    <Text style={styles.reviewValue}>{(selected.priceImpactBps / 100).toFixed(2)}%</Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Network fee</Text>
                    <Text style={styles.reviewValue}>≈ {money(selected.estimatedNetworkFeeUsd, 4)}</Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Kove fee</Text>
                    <Text style={styles.reviewValue}>
                      {selected.feeBps ? `≈ ${money(selected.estimatedKoveFeeUsd ?? 0, 4)} (${(selected.feeBps / 100).toFixed(2)}%)` : "—"}
                    </Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>You receive at least</Text>
                    <Text style={styles.reviewValue}>
                      ≈{" "}
                      {(
                        (Number(selected.minOutputRaw ?? 0) / Math.max(1, Number(selected.outputAmountRaw))) *
                        Number(selected.scaledOutput)
                      ).toFixed(5)}{" "}
                      shares (0.5% slippage)
                    </Text>
                  </View>
                  <View style={styles.reviewRow}>
                    <Text style={styles.reviewLabel}>Total cost</Text>
                    <Text style={styles.reviewValue}>
                      ≈{" "}
                      {money(
                        Number(effectiveUsdc) +
                          Number(selected.estimatedNetworkFeeUsd ?? 0) +
                          Number(selected.estimatedKoveFeeUsd ?? 0),
                        4,
                      )}
                    </Text>
                  </View>
                  <View style={[styles.reviewRow, { borderBottomWidth: 0 }]}>
                    <Text style={styles.reviewLabel}>Quote route</Text>
                    <Text style={styles.reviewValue}>{selected.routeLabel}</Text>
                  </View>
                </View>
                <Text style={[styles.quoteAgeText, quoteExpired && { color: colors.red }]}>
                  {quoteExpired
                    ? "Quote expired — sign to refresh"
                    : `Quote refreshes live · valid ${Math.max(0, Math.ceil((quoteExpiresAt - nowMs) / 1000))}s`}
                </Text>
                <View style={styles.eligibilityCard}>
                  <Text style={styles.eligibilityTitle}>Eligibility confirmation</Text>
                  <Text style={styles.eligibilityCopy}>
                    Enter your two-letter country code. Trading is denied by default unless the launch allowlist permits
                    your country.
                  </Text>
                  <TextInput
                    value={countryCode}
                    onChangeText={(value) => setCountryCode(value.toUpperCase())}
                    placeholder="IN"
                    autoCapitalize="characters"
                    maxLength={2}
                    style={styles.countryInput}
                    placeholderTextColor={colors.muted}
                    accessibilityLabel="Two-letter country code"
                  />
                  {countryCode.length === 2 && !/^[A-Z]{2}$/.test(countryCode) && (
                    <Text style={styles.fieldError}>Two letters only, e.g. IN</Text>
                  )}
                  <View style={styles.switchRow}>
                    <Text style={styles.switchCopy}>I confirm I am not a US person.</Text>
                    <Switch
                      value={notUsPerson}
                      onValueChange={setNotUsPerson}
                      trackColor={{ true: colors.green }}
                      accessibilityLabel="I am not a US person"
                    />
                  </View>
                  <View style={styles.switchRow}>
                    <Text style={styles.switchCopy}>
                      I understand this is a tokenized product, not the underlying share.
                    </Text>
                    <Switch
                      value={understoodTokenized}
                      onValueChange={setUnderstoodTokenized}
                      trackColor={{ true: colors.green }}
                      accessibilityLabel="I understand this is a tokenized product"
                    />
                  </View>
                </View>
                <Pressable
                  style={({ pressed }) => [
                    styles.primaryButton,
                    (loading || quoteExpired || !eligible || !countryValid) && styles.buttonDisabled,
                    pressed && { opacity: 0.9 },
                  ]}
                  onPress={execute}
                  disabled={loading || quoteExpired || !eligible || !countryValid}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.primaryButtonText}>
                      {quoteExpired ? "Quote expired — tap to refresh" : !countryValid ? "Enter your country code" : "Sign & pay"}
                    </Text>
                  )}
                </Pressable>
              </>
            )}
            {stage === "success" && (
              <View style={styles.successState}>
                <View style={styles.successIcon}>
                  <Text style={styles.successIconText}>✓</Text>
                </View>
                <Text style={styles.successTitle}>Order submitted</Text>
                <Text style={styles.successCopy}>
                  {lastExecutionMode === "fixture"
                    ? "Demo order — nothing was traded on-chain. Configure API keys to place real orders."
                    : "Your purchase is now visible in your profile. Confirmed token balances will appear in Holdings."}
                </Text>
                {completedOrder?.signature ? (
                  <Pressable
                    style={styles.solscanLink}
                    onPress={() => Linking.openURL(`https://solscan.io/tx/${completedOrder.signature}`)}
                  >
                    <Text style={styles.solscanLinkText}>View on Solscan ↗</Text>
                  </Pressable>
                ) : null}
                <Pressable style={styles.primaryButton} onPress={onClose}>
                  <Text style={styles.primaryButtonText}>Done</Text>
                </Pressable>
              </View>
            )}
            {error && <Text style={styles.errorBanner}>{error}</Text>}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  )
}

function ConfigScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <SafeAreaView style={styles.splash}>
      <LogoMark size={56} />
      <Text style={styles.configTitle}>Kove API not configured</Text>
      <Text style={styles.configCopy}>
        Set EXPO_PUBLIC_API_URL to your Kove API endpoint and rebuild the app. Release builds require an https API URL.
      </Text>
      <Pressable style={styles.primarySmall} onPress={onRetry}>
        <Text style={styles.primarySmallText}>Retry</Text>
      </Pressable>
    </SafeAreaView>
  )
}

function KoveApp() {
  const wallet = useKoveWallet()
  const [stocks, setStocks] = useState<Stock[]>([])
  const [holdings, setHoldings] = useState<Holding[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [tab, setTab] = useState<StocksTab>("explore")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [offline, setOffline] = useState(false)
  const [demoBanner, setDemoBanner] = useState<string | null>(null)
  const [cacheAgeMin, setCacheAgeMin] = useState<number | null>(null)
  const [holdingsError, setHoldingsError] = useState(false)
  const [ordersError, setOrdersError] = useState(false)
  const [apiConfigured, setApiConfigured] = useState(getApiConfig().configured)
  const [searchOpen, setSearchOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [selectedStock, setSelectedStock] = useState<Stock | null>(null)
  const [buyOpen, setBuyOpen] = useState(false)

  const load = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true)
      else setLoading(true)
      try {
        const [catalogResult, holdingsResult, ordersResult] = await Promise.allSettled([
          getStocks(),
          getHoldings(wallet.address),
          getOrders(wallet.address),
        ])
        if (catalogResult.status === "fulfilled") {
          setStocks(catalogResult.value.stocks)
          if (catalogResult.value.fromCache && catalogResult.value.cachedAt) {
            setCacheAgeMin(Math.max(1, Math.round((Date.now() - catalogResult.value.cachedAt) / 60_000)))
          } else {
            setCacheAgeMin(null)
          }
          if (catalogResult.value.mode === "fixture") {
            setDemoBanner("Demo data — configure API keys for the live catalog and quotes")
          } else if (catalogResult.value.fromCache) {
            setDemoBanner("Offline — showing cached catalog data")
          } else {
            setDemoBanner(null)
          }
        } else if (catalogResult.reason instanceof ApiUnconfiguredError) {
          setApiConfigured(false)
        } else {
          setDemoBanner("Couldn't load the stock catalog — check your connection")
        }
        if (holdingsResult.status === "fulfilled") {
          setHoldings(holdingsResult.value)
          setHoldingsError(false)
        } else {
          setHoldingsError(Boolean(wallet.address))
        }
        if (ordersResult.status === "fulfilled") {
          setOrders(ordersResult.value)
          setOrdersError(false)
        } else {
          setOrdersError(Boolean(wallet.address))
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [wallet.address],
  )

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => NetInfo.addEventListener((state) => setOffline(!state.isConnected)), [])
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && wallet.address) load(true)
    })
    return () => subscription.remove()
  }, [load, wallet.address])

  function orderComplete(order: Order) {
    setOrders((current) => [order, ...current.filter((item) => item.id !== order.id)])
    void load(true) // refresh holdings so the success promise ("balances appear in Holdings") is true
  }

  if (!apiConfigured) return <ConfigScreen onRetry={() => setApiConfigured(getApiConfig().configured)} />
  if (loading && stocks.length === 0) return <Splash />

  return (
    <SafeAreaView style={styles.app} edges={["top"]}>
      <StatusBar style="dark" />
      {offline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineText}>You’re offline · live quotes are paused</Text>
        </View>
      )}
      <View style={styles.appHeader}>
        <LogoMark size={34} />
        <View style={styles.headerActions}>
          <Pressable
            style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]}
            onPress={() => setSearchOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Search assets"
            hitSlop={8}
          >
            <Text style={styles.searchButtonText}>⌕</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.profileButton, pressed && styles.pressed]}
            onPress={() => setProfileOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Profile and orders"
            hitSlop={8}
          >
            <View style={styles.personHead} />
            <View style={styles.personBody} />
          </Pressable>
        </View>
      </View>
      {demoBanner && (
        <View style={styles.noticeBanner}>
          <View style={styles.demoDot} />
          <Text style={styles.noticeText}>{demoBanner}</Text>
        </View>
      )}
      {cacheAgeMin !== null && (
        <View style={styles.cacheBanner}>
          <Text style={styles.cacheText}>Prices updated {cacheAgeMin} min ago · offline data</Text>
        </View>
      )}
      <SegmentTabs active={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === "explore" && (
          <ExploreScreen stocks={stocks} loading={loading} refreshing={refreshing} onRefresh={() => load(true)} onSelect={setSelectedStock} />
        )}
        {tab === "holdings" && (
          <HoldingsView holdings={holdings} connected={Boolean(wallet.address)} error={holdingsError} onRefresh={() => load(true)} onConnect={() => wallet.connect().catch(() => {})} />
        )}
      </View>
      <SearchModal visible={searchOpen} stocks={stocks} onClose={() => setSearchOpen(false)} onSelect={setSelectedStock} />
      <ProfileSheet visible={profileOpen} orders={orders} ordersError={ordersError} demo={Boolean(demoBanner)} onClose={() => setProfileOpen(false)} />
      <StockDetailScreen
        stock={selectedStock}
        visible={Boolean(selectedStock) && !buyOpen}
        onClose={() => setSelectedStock(null)}
        onBuy={() => setBuyOpen(true)}
      />
      {selectedStock && <BuySheet stock={selectedStock} visible={buyOpen} onClose={() => setBuyOpen(false)} onOrderComplete={orderComplete} />}
    </SafeAreaView>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <WalletProvider>
        <KoveApp />
      </WalletProvider>
    </SafeAreaProvider>
  )
}

const legacyStyles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  splashCopy: { marginTop: 14, color: colors.muted, fontSize: 14 },
  configTitle: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 18 },
  configCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 8 },
  offlineBanner: { backgroundColor: colors.text, paddingVertical: 8, alignItems: "center" },
  offlineText: { color: colors.white, fontSize: 12, fontWeight: "600" },
  noticeBanner: { marginHorizontal: 16, marginBottom: 4, paddingVertical: 9, paddingHorizontal: 12, flexDirection: "row", borderRadius: radius, backgroundColor: colors.greenSoft, alignItems: "center" },
  demoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green, marginRight: 8 },
  noticeText: { color: colors.greenDeep, flex: 1, fontSize: 11, lineHeight: 15, fontWeight: "600" },
  cacheBanner: { marginHorizontal: 16, marginBottom: 4, paddingVertical: 7, paddingHorizontal: 12, borderRadius: radius, backgroundColor: colors.soft, alignItems: "center" },
  cacheText: { color: colors.muted, fontSize: 11, fontWeight: "600" },
  segmentTabs: { flexDirection: "row", paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  segmentTab: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center" },
  segmentTabText: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  segmentTabTextActive: { color: colors.text, fontWeight: "700" },
  segmentIndicator: { position: "absolute", left: 16, right: 16, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.green },
  scrollContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "700", letterSpacing: -0.4, marginBottom: 10 },
  primaryButton: { minHeight: 54, borderRadius: radius, backgroundColor: colors.greenDeep, alignItems: "center", justifyContent: "center", marginTop: 18, paddingHorizontal: 18 }, // AA-safe surface (white text 4.6:1) — APPROVALS 2026-08-06
  buttonDisabled: { opacity: 0.45 },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  primarySmall: { marginTop: 20, backgroundColor: colors.greenDeep, paddingHorizontal: 22, paddingVertical: 13, borderRadius: radius },
  primarySmallText: { color: colors.white, fontSize: 13, fontWeight: "700" },
  pressed: { opacity: 0.64, transform: [{ scale: 0.97 }] },
  emptyState: { alignItems: "center", paddingHorizontal: 40, paddingTop: 80 },
  emptyIcon: { width: 54, height: 54, borderRadius: radius, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  emptyIconText: { color: colors.green, fontSize: 26, fontWeight: "700" },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "700", marginTop: 14 },
  emptyCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 6 },
})

const styles = StyleSheet.create({
  ...legacyStyles,
  app: { flex: 1, backgroundColor: colors.background },
  appHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  searchButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  searchButtonText: { color: colors.text, fontSize: 20, lineHeight: 22, transform: [{ rotate: "-18deg" }] },
  profileButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center", gap: 1 },
  personHead: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted },
  personBody: { width: 16, height: 7, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: colors.muted },
  portfolioCard: { padding: 20, borderRadius: radius, backgroundColor: colors.text, marginBottom: 20 },
  mutedLabelLight: { color: colors.muted, fontSize: 11, fontWeight: "600" },
  portfolioValue: { color: colors.white, fontSize: 30, fontWeight: "700", letterSpacing: -1, marginTop: 6 },
  portfolioGain: { color: colors.muted, fontSize: 11, marginTop: 6 },
  holdingCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, marginBottom: 10, overflow: "hidden" },
  holdingTop: { flexDirection: "row", alignItems: "center", gap: 11, padding: 13 },
  stockMark: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  stockMarkText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  stockTicker: { color: colors.text, fontSize: 14, fontWeight: "700" },
  stockName: { color: colors.muted, fontSize: 11, marginTop: 3 },
  stockPrice: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  expandText: { color: colors.green, fontSize: 11, fontWeight: "700", marginTop: 4 },
  variantBreakdown: { borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: 13, paddingVertical: 6 },
  variantHolding: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 },
  variantSymbol: { color: colors.text, fontSize: 12, fontWeight: "700" },
  profilePage: { flex: 1, backgroundColor: colors.background },
  sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 14 },
  sheetTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  closeButton: { color: colors.muted, fontSize: 24, lineHeight: 26 },
  profileContent: { paddingHorizontal: 16, paddingBottom: 40 },
  profileCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14 },
  avatar: { width: 46, height: 46, borderRadius: radius, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.green, fontSize: 16, fontWeight: "700" },
  profileName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  profileSub: { color: colors.muted, fontSize: 11, marginTop: 3 },
  walletButton: { backgroundColor: colors.text, borderRadius: radius, paddingHorizontal: 14, paddingVertical: 9, minHeight: 36, justifyContent: "center" },
  walletButtonText: { color: colors.white, fontSize: 12, fontWeight: "700" },
  ordersCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 13, paddingVertical: 4 },
  orderRow: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  orderIcon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  orderIconText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  orderDate: { color: colors.muted, fontSize: 10, marginTop: 3 },
  orderStatus: { fontSize: 10, marginTop: 4, fontWeight: "700" },
  statusConfirmed: { color: colors.green },
  statusFailed: { color: colors.red },
  statusPending: { color: colors.muted },
  profileMuted: { color: colors.muted, fontSize: 12, paddingVertical: 14 },
  aboutCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 18 },
  aboutTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  aboutCopy: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 6 },
  modalPage: { flex: 1, backgroundColor: colors.background },
  searchHeader: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  backButton: { color: colors.text, fontSize: 26, lineHeight: 28, paddingHorizontal: 2 },
  searchField: { flex: 1, flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius, paddingHorizontal: 12, height: 42 },
  searchGlyph: { color: colors.muted, fontSize: 16, marginRight: 8, transform: [{ rotate: "-18deg" }] },
  searchInput: { flex: 1, color: colors.text, fontSize: 14 },
  searchResults: { paddingHorizontal: 16, paddingBottom: 40 },
  resultsLabel: { color: colors.muted, fontSize: 10, fontWeight: "700", letterSpacing: 1.1, marginTop: 8, marginBottom: 6 },
  searchResult: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  searchMark: { width: 40, height: 40, borderRadius: 13, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  searchMarkText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  chevron: { color: colors.muted, fontSize: 18 },
  buyPage: { flex: 1, backgroundColor: colors.background },
  buyHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 12 },
  buyHeaderTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  buyContent: { paddingHorizontal: 16, paddingBottom: 40 },
  buyStockIdentity: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  buyMark: { width: 52, height: 52, borderRadius: 17, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  buyMarkText: { color: colors.text, fontSize: 16, fontWeight: "700" },
  buyStockName: { color: colors.text, fontSize: 16, fontWeight: "700" },
  amountCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 16 },
  payAssetRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
  payAssetChip: { paddingHorizontal: 16, paddingVertical: 7, minHeight: 38, justifyContent: "center", borderRadius: radius, backgroundColor: colors.soft },
  payAssetChipActive: { backgroundColor: colors.text },
  payAssetText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  payAssetTextActive: { color: colors.white },
  mutedLabel: { color: colors.muted, fontSize: 11, fontWeight: "600" },
  amountLine: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  currencySign: { color: colors.text, fontSize: 26, fontWeight: "700", marginRight: 6 },
  amountInput: { flex: 1, color: colors.text, fontSize: 34, fontWeight: "700", paddingVertical: 2, fontVariant: ["tabular-nums"] },
  usdcPill: { backgroundColor: colors.soft, borderRadius: radius, paddingHorizontal: 10, paddingVertical: 5, color: colors.text, fontSize: 12, fontWeight: "700", overflow: "hidden" },
  amountHint: { color: colors.muted, fontSize: 11, marginTop: 10 },
  compareExplainer: { flexDirection: "row", gap: 12, alignItems: "flex-start", padding: 14, borderRadius: radius, backgroundColor: colors.greenSoft, marginTop: 16 },
  compareIcon: { color: colors.green, fontSize: 16, fontWeight: "700" },
  compareTitle: { color: colors.greenDeep, fontSize: 12, fontWeight: "700" },
  compareCopy: { color: colors.greenMuted, fontSize: 11, lineHeight: 16, marginTop: 3 },
  bestSummary: { backgroundColor: colors.text, borderRadius: radius, padding: 16, marginTop: 8 },
  bestSummaryLabel: { color: colors.green, fontSize: 10, fontWeight: "700", letterSpacing: 1.1 },
  bestSummaryValue: { color: colors.white, fontSize: 26, fontWeight: "700", marginTop: 6, fontVariant: ["tabular-nums"] },
  bestSummaryMeta: { color: colors.muted, fontSize: 11, marginTop: 4 },
  routeSectionTitle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 18, marginBottom: 4 },
  livePill: { color: colors.green, fontSize: 10, fontWeight: "700", letterSpacing: 0.8, backgroundColor: colors.greenSoft, paddingHorizontal: 7, paddingVertical: 3, borderRadius: 4, overflow: "hidden" },
  issuerGroup: { marginBottom: 12 },
  issuerHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 4 },
  issuerHeaderText: { color: colors.text, fontSize: 11, fontWeight: "700", letterSpacing: 0.4 },
  issuerBestBadge: { color: colors.white, backgroundColor: colors.greenDeep, fontSize: 9, fontWeight: "700", letterSpacing: 0.5, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: "hidden" },
  updatingText: { color: colors.green, fontSize: 11, fontWeight: "700", marginTop: 4, marginBottom: 2 },
  routeRow: { flexDirection: "row", alignItems: "center", gap: 11, backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 13, marginTop: 8 },
  routeRowSelected: { borderColor: colors.green, borderWidth: 1.5 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  radioSelected: { borderColor: colors.green },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  routeTitleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  routeTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  bestBadge: { color: colors.white, backgroundColor: colors.greenDeep, fontSize: 9, fontWeight: "700", paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, overflow: "hidden" },
  routeMeta: { color: colors.muted, fontSize: 10, marginTop: 3 },
  routeOutput: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  warningText: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 8 },
  fieldError: { color: colors.red, fontSize: 11, fontWeight: "600", marginTop: 6 },
  quoteAgeText: { color: colors.muted, fontSize: 11, fontWeight: "600", marginTop: 10, textAlign: "center" },
  solscanLink: { marginTop: 12, paddingVertical: 6 },
  solscanLinkText: { color: colors.greenDeep, fontSize: 13, fontWeight: "700", textAlign: "center" },
  reviewHero: { alignItems: "center", paddingVertical: 20 },
  reviewTicker: { color: colors.text, fontSize: 13, fontWeight: "700" },
  reviewShares: { color: colors.text, fontSize: 28, fontWeight: "700", marginTop: 6, fontVariant: ["tabular-nums"] },
  reviewSub: { color: colors.muted, fontSize: 12, marginTop: 4 },
  reviewCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 4 },
  reviewRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.border },
  reviewLabel: { color: colors.muted, fontSize: 12 },
  reviewValue: { color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  eligibilityCard: { backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14, marginTop: 14 },
  eligibilityTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  eligibilityCopy: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  countryInput: { borderWidth: 1, borderColor: colors.border, borderRadius: radius, paddingHorizontal: 12, height: 44, color: colors.text, fontSize: 14, marginTop: 10, backgroundColor: colors.background },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  switchCopy: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 },
  successState: { alignItems: "center", paddingTop: 60, paddingHorizontal: 20 },
  successIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center" },
  successIconText: { color: colors.green, fontSize: 30, fontWeight: "700" },
  successTitle: { color: colors.text, fontSize: 19, fontWeight: "700", marginTop: 16 },
  successCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 8 },
  errorBanner: { color: colors.red, fontSize: 12, marginTop: 12, textAlign: "center" },
})
