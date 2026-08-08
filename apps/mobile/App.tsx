import NetInfo from "@react-native-community/netinfo"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useFonts } from "expo-font"
import { StatusBar } from "expo-status-bar"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  ActivityIndicator,
  AppState,
  FlatList,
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
  TextInput,
  View,
} from "react-native"
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context"

import { ApiError, ApiUnconfiguredError, createOrder, getApiConfig, getHoldings, getOrders, getQuotes, getStocks, submitOrder } from "./src/api"
import { colors, radius, radiusSmall } from "./src/theme"
import type { Holding, Order, QuoteCandidate, QuoteResponse, RouteStatus, Stock, StocksTab } from "./src/types"
import { WalletProvider } from "./src/WalletContext"
import { useKoveWallet } from "./src/wallet"
import { ExploreScreen } from "./src/screens/ExploreScreen"
import { StockDetailScreen } from "./src/screens/StockDetailScreen"
import { AppText, KoveBrand, StockMark } from "./src/components/ui"

const expoGoPreview = process.env.EXPO_PUBLIC_EXPO_GO === "true"
const WALLET_PREVIEW_MESSAGE = "Wallet connection requires the Kove development build. Expo Go is read-only."
const Text = AppText
const interFonts = {
  Inter_400Regular: require("@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf"),
  Inter_500Medium: require("@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf"),
  Inter_600SemiBold: require("@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf"),
  Inter_700Bold: require("@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf"),
}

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
      <KoveBrand width={168} />
      <Text style={styles.splashCopy}>The best route to onchain stocks.</Text>
      <ActivityIndicator style={{ marginTop: 28 }} color={colors.green} />
    </SafeAreaView>
  )
}

function SearchIcon({ size = 17 }: { size?: number }) {
  return <View style={{ width: size, height: size }}><View style={[styles.searchIconRing, { width: size * 0.7, height: size * 0.7, borderRadius: size * 0.35 }]} /><View style={[styles.searchIconHandle, { width: size * 0.38 }]} /></View>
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

function HoldingsView({ holdings, connected, error, onRefresh, onConnect, walletUnavailable }: { holdings: Holding[]; connected: boolean; error: boolean; onRefresh: () => void; onConnect: () => void; walletUnavailable: boolean }) {
  const [expanded, setExpanded] = useState<string | null>(holdings[0]?.assetId ?? null)
  if (!connected) {
    return (
      <EmptyState
        title="See your holdings"
        copy={walletUnavailable ? "Wallet signing is unavailable in Expo Go. Open the Kove development build to connect." : "Connect a Solana wallet to group xStocks and Ondo positions by company."}
        action={walletUnavailable ? <Text style={styles.warningText}>{WALLET_PREVIEW_MESSAGE}</Text> : <Pressable style={styles.primarySmall} onPress={onConnect}><Text style={styles.primarySmallText}>Connect wallet</Text></Pressable>}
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
  walletUnavailable,
  onClose,
}: {
  visible: boolean
  orders: Order[]
  ordersError: boolean
  walletUnavailable: boolean
  onClose: () => void
}) {
  const { address, connect, connecting, disconnect } = useKoveWallet()
  const [connectError, setConnectError] = useState<string | null>(null)

  function handleWalletPress() {
    setConnectError(null)
    if (walletUnavailable) {
      setConnectError(WALLET_PREVIEW_MESSAGE)
      return
    }
    if (address) {
      disconnect().catch(() => setConnectError("Couldn't disconnect — try again"))
    } else {
      connect().catch(() => setConnectError("Couldn't connect — open your wallet app and try again"))
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent={false} navigationBarTranslucent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.profilePage} edges={["top", "bottom"]}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>Profile</Text>
          <Pressable style={({ pressed }) => [styles.modalIconButton, pressed && styles.pressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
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
              style={({ pressed }) => [styles.walletButton, walletUnavailable && styles.walletButtonDisabled, pressed && styles.pressed]}
              onPress={handleWalletPress}
              accessibilityRole="button"
              accessibilityLabel={address ? "Disconnect wallet" : "Connect wallet"}
              hitSlop={8}
            >
              {connecting ? (
                <ActivityIndicator size="small" color={colors.white} />
              ) : (
                <Text style={styles.walletButtonText}>{walletUnavailable ? "Dev build required" : address ? "Disconnect" : "Connect"}</Text>
              )}
            </Pressable>
          </View>
          {connectError && <Text style={styles.warningText}>{connectError}</Text>}

          <Text style={styles.sectionTitle}>Your orders</Text>
          <View style={styles.ordersCard}>
            <OrdersList orders={orders} error={ordersError} />
          </View>

          <View style={styles.aboutCard}>
            <Text style={styles.aboutTitle}>Kove · live build</Text>
            <Text style={styles.aboutCopy}>Live quotes and prices, routed across Jupiter, Raydium, and Orca. Tokenized stocks are issuer products, not the underlying registered shares.</Text>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

function SearchModal({ visible, stocks, onClose, onSelect }: { visible: boolean; stocks: Stock[]; onClose: () => void; onSelect: (stock: Stock) => void }) {
  const [query, setQuery] = useState("")
  useEffect(() => {
    if (visible) setQuery("")
  }, [visible])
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
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent={false} navigationBarTranslucent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.modalPage} edges={["top", "bottom"]}>
        <View style={styles.searchHeader}>
          <Pressable style={({ pressed }) => [styles.modalIconButton, pressed && styles.pressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close search">
            <Text style={styles.backButton}>‹</Text>
          </Pressable>
          <View style={styles.searchField}>
            <SearchIcon size={16} />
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
        <FlatList
          data={results}
          keyExtractor={(stock) => stock.assetId}
          renderItem={({ item: stock }) => <Pressable style={({ pressed }) => [styles.searchResult, pressed && styles.searchResultPressed]} onPress={() => { onSelect(stock); onClose() }} accessibilityRole="button" accessibilityLabel={`Open ${stock.name}, ${stock.ticker}`}><StockMark stock={stock} size={40} /><View style={{ flex: 1 }}><Text style={styles.stockTicker}>{stock.ticker}</Text><Text style={styles.stockName} numberOfLines={1}>{stock.name} · {stock.variants.map((variant) => variant.symbol).join(" / ")}</Text></View><Text style={styles.chevron}>›</Text></Pressable>}
          ListHeaderComponent={<Text style={styles.resultsLabel}>{query ? `${results.length} results` : "All stocks"}</Text>}
          ListEmptyComponent={<EmptyState title="No stock found" copy="Try a company name, ticker, xStock, or Ondo symbol." />}
          initialNumToRender={14}
          maxToRenderPerBatch={12}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.searchResults}
        />
      </SafeAreaView>
    </Modal>
  )
}

const venueLogos: Record<string, ReturnType<typeof require>> = {
  jupiter: require("../../public/video-assets/jupiter.png"),
  raydium: require("../../public/video-assets/raydium.jpg"),
  orca: require("../../public/video-assets/orca.png"),
}

function RouteRow({ candidate, best, flash }: { candidate: QuoteCandidate; best: boolean; flash?: "up" | "down" }) {
  const logo = venueLogos[candidate.venue]
  return <View style={[styles.routeRow, best && styles.routeRowSelected, flash === "up" && styles.routeFlashUp, flash === "down" && styles.routeFlashDown]} accessibilityRole="text"><View style={styles.routeRank}><Text style={styles.routeRankText}>{best ? "1" : "·"}</Text></View>{logo ? <Image source={logo} style={styles.venueLogo} accessibilityLabel={`${candidate.venueLabel} logo`} /> : <View style={styles.venueFallback}><Text style={styles.venueFallbackText}>{candidate.venueLabel.slice(0, 1)}</Text></View>}<View style={styles.routeCopy}><View style={styles.routeTitleLine}><Text style={styles.routeTitle}>{candidate.venueLabel}</Text>{best && <Text style={styles.bestBadge}>BEST</Text>}</View><Text style={styles.routeMeta}>{candidate.issuerLabel} · {candidate.symbol} · {shortAddress(candidate.outputMint)}</Text><Text style={styles.routeMeta} numberOfLines={1}>{candidate.routeLabel}</Text></View><View style={styles.routeNumbers}><Text style={styles.routeOutput}>{Number(candidate.scaledOutput).toFixed(5)}</Text><Text style={styles.routeMeta}>{money(candidate.effectivePriceUsd)} / share</Text></View></View>
}

function UnavailableRouteRow({ route }: { route: RouteStatus }) {
  const logo = venueLogos[route.venue]
  return <View style={styles.unavailableRouteRow} accessibilityRole="text">{logo ? <Image source={logo} style={styles.unavailableVenueLogo} accessibilityLabel={`${route.venueLabel} logo`} /> : <View style={styles.unavailableVenueFallback}><Text style={styles.venueFallbackText}>{route.venueLabel.slice(0, 1)}</Text></View>}<View style={styles.routeCopy}><Text style={styles.unavailableRouteTitle}>{route.issuerLabel} {route.symbol} · {route.venueLabel}</Text><Text style={styles.unavailableRouteReason}>{route.reason ?? "Route unavailable"}</Text></View></View>
}

function BuySheet({ stock, visible, onClose, onOrderComplete }: { stock: Stock; visible: boolean; onClose: () => void; onOrderComplete: (order: Order) => void }) {
  const { address, connect, signTransactions } = useKoveWallet()
  const [amount, setAmount] = useState("")
  const [quote, setQuote] = useState<QuoteResponse | null>(null)
  const [routeStatuses, setRouteStatuses] = useState<RouteStatus[]>([])
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState<"buy" | "review" | "signing" | "success">("buy")
  const [error, setError] = useState<string | null>(null)
  const [countryCode, setCountryCode] = useState("")
  const [notUsPerson, setNotUsPerson] = useState(false)
  const [understoodTokenized, setUnderstoodTokenized] = useState(false)
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null)
  const [nowMs, setNowMs] = useState(Date.now())
  const [refreshEpoch, setRefreshEpoch] = useState(0)
  const [flashes, setFlashes] = useState<Record<string, "up" | "down">>({})
  const previousOutputs = useRef<Record<string, number>>({})
  const submittedRef = useRef<string | null>(null)
  const idempotencyRef = useRef<string | null>(null)
  const winnerIdRef = useRef<string | null>(null)
  const refreshingRef = useRef(false)
  const eligible = notUsPerson && understoodTokenized
  const countryValid = /^[A-Z]{2}$/.test(countryCode)
  const numericAmount = Number(amount)
  const quoteExpiresAt = quote ? Date.parse(quote.expiresAt) : 0
  const quoteExpired = Boolean(quote && nowMs >= quoteExpiresAt)
  const refreshAfterMs = quote ? Math.min(30_000, Math.max(3_000, Number(quote.refreshAfterMs) || 3_000)) : 3_000
  const selected = quote?.winnerId ? quote.candidates.find((candidate) => candidate.id === quote.winnerId) ?? null : null
  const unavailableRoutes = routeStatuses.filter((route) => route.status === "unavailable")
  const issuerCount = new Set(routeStatuses.map((route) => route.variantId)).size
  const venueCount = new Set(routeStatuses.map((route) => route.venue)).size
  const upstreamCount = new Set(routeStatuses.map((route) => route.upstream ?? route.venue)).size

  useEffect(() => {
    if (!visible) return
    setAmount("")
    setQuote(null)
    setRouteStatuses([])
    setStage("buy")
    setError(null)
    setCompletedOrder(null)
    setRefreshEpoch(0)
    setFlashes({})
    previousOutputs.current = {}
    submittedRef.current = null
    idempotencyRef.current = null
    winnerIdRef.current = null
    AsyncStorage.getItem("kove_country_code").then((saved) => saved && setCountryCode(saved)).catch(() => {})
  }, [visible, stock.assetId])

  useEffect(() => {
    if (!visible || !quote) return
    const interval = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [quote, visible])

  const fetchQuotes = useCallback(async () => {
    if (refreshingRef.current || !Number.isFinite(numericAmount) || numericAmount < 1 || numericAmount > 100_000) return
    refreshingRef.current = true
    setLoading(true)
    setError(null)
    try {
      const next = await getQuotes(stock, numericAmount.toFixed(2), address, winnerIdRef.current)
      setRouteStatuses(next.routeStatuses ?? [])
      if (next.mode !== "live" || !next.candidates.length || !next.winnerId) throw new Error("No live executable route is available")
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
      const nextFlashes: Record<string, "up" | "down"> = {}
      for (const candidate of next.candidates) {
        const previous = previousOutputs.current[candidate.id]
        const current = Number(candidate.scaledOutput)
        if (previous != null && current !== previous) nextFlashes[candidate.id] = current > previous ? "up" : "down"
        previousOutputs.current[candidate.id] = current
      }
      setFlashes(nextFlashes)
      winnerIdRef.current = next.winnerId
      setQuote(next)
      setNowMs(Date.now())
      if (Object.keys(nextFlashes).length) setTimeout(() => setFlashes({}), 380)
    } catch (nextError) {
      if (nextError instanceof ApiError && Array.isArray(nextError.details.routeStatuses)) setRouteStatuses(nextError.details.routeStatuses as RouteStatus[])
      setError(userError(nextError))
    } finally {
      refreshingRef.current = false
      setLoading(false)
      // A failed refresh intentionally retains the previous complete quote.
      // Advance a separate dependency so its next retry is still scheduled.
      setRefreshEpoch((value) => value + 1)
    }
  }, [address, numericAmount, stock])

  useEffect(() => {
    if (!visible || stage !== "buy") return
    if (!Number.isFinite(numericAmount) || numericAmount < 1 || numericAmount > 100_000) {
      setQuote(null)
      setRouteStatuses([])
      return
    }
    const debounce = setTimeout(() => void fetchQuotes(), 400)
    return () => clearTimeout(debounce)
  }, [fetchQuotes, numericAmount, stage, visible])

  useEffect(() => {
    if (!visible || stage !== "buy" || !Number.isFinite(numericAmount) || numericAmount < 1 || numericAmount > 100_000) return
    const timer = setTimeout(() => void fetchQuotes(), quote ? refreshAfterMs : 3_000)
    return () => clearTimeout(timer)
  }, [fetchQuotes, numericAmount, quote, refreshAfterMs, refreshEpoch, stage, visible])

  const execute = useCallback(async () => {
    if (!selected || !quote) return
    if (submittedRef.current) return setError("This order was already submitted. Check Profile before retrying.")
    if (quoteExpired) {
      setStage("buy")
      await fetchQuotes()
      return
    }
    setLoading(true)
    setError(null)
    try {
      const walletAddress = address ?? (await connect())
      const country = countryCode.trim().toUpperCase()
      if (!countryValid || !eligible) throw new Error("Confirm your country and both eligibility acknowledgements")
      await AsyncStorage.setItem("kove_country_code", country)
      setStage("signing")
      idempotencyRef.current ??= `kove-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
      const built = await createOrder(quote.quoteId, selected.id, country, walletAddress, idempotencyRef.current)
      if (built.executionMode === "fixture") throw new Error("Live trading is unavailable")
      submittedRef.current = built.order.id
      try {
        const signed = await signTransactions(built.serializedTransactions)
        const result = await submitOrder(built.order.id, signed)
        setCompletedOrder(result.order)
        onOrderComplete(result.order)
        setStage("success")
      } catch {
        setError(`Order ${built.order.id.slice(0, 8)} was submitted. Check Profile before retrying.`)
        setStage("review")
      }
    } catch (nextError) {
      setError(userError(nextError))
      setStage("review")
    } finally {
      setLoading(false)
    }
  }, [address, connect, countryCode, countryValid, eligible, fetchQuotes, onOrderComplete, quote, quoteExpired, selected, signTransactions])

  return <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" statusBarTranslucent={false} navigationBarTranslucent={false} onRequestClose={onClose}><SafeAreaView style={styles.buyPage} edges={["top", "bottom"]}><View style={styles.buyHeader}><Pressable style={({ pressed }) => [styles.modalIconButton, pressed && styles.pressed]} onPress={stage === "buy" ? onClose : () => setStage(stage === "review" ? "buy" : "review")} accessibilityRole="button" accessibilityLabel="Back"><Text style={styles.backButton}>‹</Text></Pressable><Text style={styles.buyHeaderTitle}>{stage === "success" ? "Order placed" : stage === "review" || stage === "signing" ? "Review order" : `Buy ${stock.ticker}`}</Text><Pressable style={({ pressed }) => [styles.modalIconButton, pressed && styles.pressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close"><Text style={styles.closeButton}>×</Text></Pressable></View><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}><ScrollView contentContainerStyle={styles.buyContent} keyboardShouldPersistTaps="handled">
    {stage === "buy" && <>
      <View style={styles.buyStockIdentity}><StockMark stock={stock} size={48} /><View style={styles.buyIdentityCopy}><Text style={styles.buyStockName}>{stock.name}</Text><Text style={styles.stockName}>{routeStatuses.length ? `${issuerCount} issuers · ${venueCount} route adapters · ${upstreamCount} upstreams` : "Every live issuer and route is checked"}</Text></View></View>
      <View style={styles.amountCard}><Text style={styles.mutedLabel}>You pay</Text><View style={styles.amountLine}><Text style={styles.currencySign}>$</Text><TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" style={styles.amountInput} selectTextOnFocus placeholder="0.00" placeholderTextColor={colors.muted} accessibilityLabel="USDC amount" /><Text style={styles.usdcPill}>USDC</Text></View><Text style={styles.amountHint}>Minimum $1 · Maximum $100,000 · quotes refresh while this page is open</Text></View>
      {loading && <View style={styles.refreshRow}><ActivityIndicator size="small" color={colors.greenDeep} /><Text style={styles.updatingText}>Checking live routes…</Text></View>}
      {quote && selected && <><View style={styles.bestSummary}><Text style={styles.bestSummaryLabel}>BEST COMPLETE COMPARISON</Text><Text style={styles.bestSummaryValue}>{Number(selected.scaledOutput).toFixed(5)} shares</Text><Text style={styles.bestSummaryMeta}>for {money(numericAmount)} USDC · {quoteExpired ? "refresh required" : `updates every ${Math.ceil(refreshAfterMs / 1_000)} seconds`}</Text></View><Text style={styles.routeHeading}>Current route estimates</Text>{quote.candidates.map((candidate) => <RouteRow key={candidate.id} candidate={candidate} best={candidate.id === quote.winnerId} flash={flashes[candidate.id]} />)}</>}
      {unavailableRoutes.length > 0 && <><Text style={styles.unavailableHeading}>Unavailable right now</Text><View style={styles.unavailableRoutes}>{unavailableRoutes.map((route) => <UnavailableRouteRow key={`${route.variantId}:${route.venue}`} route={route} />)}</View></>}
      {quote && selected && <Pressable style={[styles.primaryButton, quoteExpired && styles.buttonDisabled]} onPress={() => { setNowMs(Date.now()); setStage("review") }} disabled={quoteExpired} accessibilityRole="button" accessibilityLabel="Review order" accessibilityState={{ disabled: quoteExpired }}><Text style={styles.primaryButtonText}>{quoteExpired ? "Waiting for complete refresh" : "Review order"}</Text></Pressable>}
      {!loading && !quote && !error && Number.isFinite(numericAmount) && numericAmount >= 1 && <Text style={styles.warningText}>Waiting for a live quote…</Text>}
      {error && <Text style={styles.errorBanner}>{error}</Text>}
    </>}
    {(stage === "review" || stage === "signing") && selected && <><View style={styles.reviewHero}><Text style={styles.reviewTicker}>{selected.symbol}</Text><Text style={styles.reviewShares}>{Number(selected.scaledOutput).toFixed(5)} shares</Text><Text style={styles.reviewSub}>{selected.issuerLabel} via {selected.venueLabel}</Text></View><View style={styles.reviewCard}><View style={styles.reviewRow}><Text style={styles.reviewLabel}>You pay</Text><Text style={styles.reviewValue}>{money(amount)} USDC</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Token mint</Text><Text style={styles.reviewValue}>{shortAddress(selected.outputMint)}</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Effective price</Text><Text style={styles.reviewValue}>{money(selected.effectivePriceUsd)} / share</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Price impact</Text><Text style={styles.reviewValue}>{(selected.priceImpactBps / 100).toFixed(2)}%</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Network fee</Text><Text style={styles.reviewValue}>Calculated by the live transaction</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Kove fee</Text><Text style={styles.reviewValue}>{selected.feeBps ? `${(selected.feeBps / 100).toFixed(2)}%` : "—"}</Text></View><View style={[styles.reviewRow, { borderBottomWidth: 0 }]}><Text style={styles.reviewLabel}>Quote validity</Text><Text style={[styles.reviewValue, quoteExpired && { color: colors.red }]}>{quoteExpired ? "Expired" : `${Math.max(0, Math.ceil((quoteExpiresAt - nowMs) / 1000))}s remaining`}</Text></View></View><View style={styles.eligibilityCard}><Text style={styles.eligibilityTitle}>Eligibility confirmation</Text><Text style={styles.eligibilityCopy}>Trading is available only where the launch allowlist permits it. Your answers are recorded with this order.</Text><TextInput value={countryCode} onChangeText={(value) => setCountryCode(value.toUpperCase())} autoCapitalize="characters" maxLength={2} style={styles.countryInput} placeholder="Country code" placeholderTextColor={colors.muted} accessibilityLabel="Two-letter country code" /><View style={styles.switchRow}><Text style={styles.switchCopy}>I confirm I am eligible to trade from this country.</Text><Switch value={notUsPerson} onValueChange={setNotUsPerson} trackColor={{ true: colors.greenDeep }} accessibilityLabel="I confirm I am eligible to trade from this country" /></View><View style={styles.switchRow}><Text style={styles.switchCopy}>I understand this is tokenized stock exposure, not the underlying share.</Text><Switch value={understoodTokenized} onValueChange={setUnderstoodTokenized} trackColor={{ true: colors.greenDeep }} accessibilityLabel="I understand tokenized stock exposure" /></View></View><Pressable style={[styles.primaryButton, (loading || quoteExpired || !eligible || !countryValid) && styles.buttonDisabled]} onPress={() => void execute()} disabled={loading || quoteExpired || !eligible || !countryValid} accessibilityRole="button"><Text style={styles.primaryButtonText}>{loading ? "Preparing wallet…" : quoteExpired ? "Quote expired" : !countryValid ? "Enter country code" : "Sign & pay"}</Text></Pressable>{error && <Text style={styles.errorBanner}>{error}</Text>}</>}
    {stage === "success" && <View style={styles.successState}><View style={styles.successIcon}><Text style={styles.successIconText}>✓</Text></View><Text style={styles.successTitle}>Order submitted</Text><Text style={styles.successCopy}>Your live order is in Profile. Confirmed token balances will appear in Holdings.</Text>{completedOrder?.signature && /^[1-9A-HJ-NP-Za-km-z]{32,100}$/.test(completedOrder.signature) && <Pressable style={styles.solscanLink} onPress={() => void Linking.openURL(`https://solscan.io/tx/${completedOrder.signature}`).catch(() => {})} accessibilityRole="link"><Text style={styles.solscanLinkText}>View transaction ↗</Text></Pressable>}<Pressable style={styles.primaryButton} onPress={onClose} accessibilityRole="button"><Text style={styles.primaryButtonText}>Done</Text></Pressable></View>}
  </ScrollView></KeyboardAvoidingView></SafeAreaView></Modal>
}

function ConfigScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <SafeAreaView style={styles.splash}>
      <KoveBrand width={160} />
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
  const [catalogError, setCatalogError] = useState<string | null>(null)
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
          setCatalogError(catalogResult.value.mode === "unavailable" ? catalogResult.value.error ?? "Live stock data is unavailable" : null)
        } else if (catalogResult.reason instanceof ApiUnconfiguredError) {
          setApiConfigured(false)
        } else {
          setCatalogError("Couldn't load live stock data — check your connection and retry")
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

  const refreshMarket = useCallback(async () => {
    const result = await getStocks()
    if (result.mode === "live") {
      setStocks(result.stocks)
      setCatalogError(null)
      setCacheAgeMin(result.fromCache && result.cachedAt ? Math.max(1, Math.round((Date.now() - result.cachedAt) / 60_000)) : null)
      return
    }
    setCatalogError(result.error ?? "Live stock data is unavailable")
  }, [])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    const timer = setInterval(() => {
      if (tab === "explore" && !offline && AppState.currentState === "active") void refreshMarket().catch(() => {})
    }, 60_000)
    return () => clearInterval(timer)
  }, [offline, refreshMarket, tab])
  useEffect(() => NetInfo.addEventListener((state) => setOffline(!state.isConnected)), [])
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") load(true)
    })
    return () => subscription.remove()
  }, [load])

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
        <KoveBrand width={96} />
        <View style={styles.headerActions}>
          <Pressable
            style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]}
            onPress={() => setSearchOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Search assets"
            hitSlop={8}
          >
            <SearchIcon size={18} />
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
      {cacheAgeMin !== null && (
        <View style={styles.cacheBanner}>
          <Text style={styles.cacheText}>Prices updated {cacheAgeMin} min ago · offline data</Text>
        </View>
      )}
      <SegmentTabs active={tab} onChange={setTab} />
      <View style={{ flex: 1 }}>
        {tab === "explore" && (
          <ExploreScreen stocks={stocks} loading={loading} refreshing={refreshing} error={catalogError} onRefresh={() => load(true)} onSelect={setSelectedStock} />
        )}
        {tab === "holdings" && (
          <HoldingsView holdings={holdings} connected={Boolean(wallet.address)} error={holdingsError} onRefresh={() => load(true)} onConnect={() => wallet.connect().catch(() => {})} walletUnavailable={expoGoPreview} />
        )}
      </View>
      <SearchModal visible={searchOpen} stocks={stocks} onClose={() => setSearchOpen(false)} onSelect={setSelectedStock} />
      <ProfileSheet visible={profileOpen} orders={orders} ordersError={ordersError} walletUnavailable={expoGoPreview} onClose={() => setProfileOpen(false)} />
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
  const [fontsLoaded, fontError] = useFonts(interFonts)
  if (!fontsLoaded && !fontError) return <SafeAreaProvider><Splash /></SafeAreaProvider>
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
  splashCopy: { marginTop: 18, color: colors.muted, fontSize: 13 },
  configTitle: { color: colors.text, fontSize: 18, fontWeight: "700", marginTop: 18 },
  configCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 8 },
  offlineBanner: { backgroundColor: colors.text, paddingVertical: 7, alignItems: "center" },
  offlineText: { color: colors.white, fontSize: 12, fontWeight: "600" },
  noticeBanner: { marginHorizontal: 16, marginBottom: 4, paddingVertical: 9, paddingHorizontal: 12, flexDirection: "row", borderRadius: radius, backgroundColor: colors.greenSoft, alignItems: "center" },
  demoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green, marginRight: 8 },
  noticeText: { color: colors.greenDeep, flex: 1, fontSize: 11, lineHeight: 15, fontWeight: "600" },
  cacheBanner: { marginHorizontal: 16, marginBottom: 4, paddingVertical: 7, paddingHorizontal: 12, borderRadius: radiusSmall, backgroundColor: colors.soft, alignItems: "center" },
  cacheText: { color: colors.muted, fontSize: 11, fontWeight: "600" },
  segmentTabs: { flexDirection: "row", paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  segmentTab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center" },
  segmentTabText: { fontSize: 12, color: colors.muted, fontWeight: "600" },
  segmentTabTextActive: { color: colors.text, fontWeight: "700" },
  segmentIndicator: { position: "absolute", left: 16, right: 16, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.green },
  scrollContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 40 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "700", letterSpacing: -0.3, marginBottom: 10 },
  primaryButton: { minHeight: 54, borderRadius: radius, backgroundColor: colors.greenDeep, alignItems: "center", justifyContent: "center", marginTop: 18, paddingHorizontal: 18 }, // AA-safe surface (white text 4.6:1) — APPROVALS 2026-08-06
  buttonDisabled: { opacity: 0.45 },
  primaryButtonText: { color: colors.white, fontSize: 15, fontWeight: "700" },
  primarySmall: { marginTop: 20, minHeight: 48, backgroundColor: colors.greenDeep, paddingHorizontal: 22, paddingVertical: 13, borderRadius: radius, alignItems: "center", justifyContent: "center" },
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
  appHeader: { minHeight: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingVertical: 8 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  searchIconRing: { position: "absolute", left: 1, top: 1, borderWidth: 1.7, borderColor: colors.text },
  searchIconHandle: { position: "absolute", height: 1.7, right: 0, bottom: 2, borderRadius: 1, backgroundColor: colors.text, transform: [{ rotate: "45deg" }] },
  profileButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", gap: 1 },
  personHead: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted },
  personBody: { width: 16, height: 7, borderTopLeftRadius: 8, borderTopRightRadius: 8, backgroundColor: colors.muted },
  portfolioCard: { padding: 18, borderRadius: radius, backgroundColor: colors.text, marginBottom: 20 },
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
  sheetHeader: { height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 16, paddingRight: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  sheetTitle: { color: colors.text, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 },
  modalIconButton: { width: 44, height: 44, borderRadius: radiusSmall, alignItems: "center", justifyContent: "center" },
  closeButton: { color: colors.muted, fontSize: 25, lineHeight: 27 },
  profileContent: { paddingHorizontal: 16, paddingBottom: 40 },
  profileCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 14 },
  avatar: { width: 46, height: 46, borderRadius: radius, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.green, fontSize: 16, fontWeight: "700" },
  profileName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  profileSub: { color: colors.muted, fontSize: 11, marginTop: 3 },
  walletButton: { backgroundColor: colors.text, borderRadius: radius, paddingHorizontal: 14, paddingVertical: 9, minHeight: 48, justifyContent: "center" },
  walletButtonDisabled: { backgroundColor: colors.muted },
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
  searchHeader: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 8, paddingRight: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
  backButton: { color: colors.text, fontSize: 27, lineHeight: 29, marginTop: -2 },
  searchField: { flex: 1, flexDirection: "row", alignItems: "center", gap: 9, backgroundColor: colors.soft, borderRadius: radiusSmall, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, color: colors.text, fontSize: 13, fontFamily: "Inter_400Regular" },
  searchResults: { paddingHorizontal: 16, paddingBottom: 32 },
  resultsLabel: { color: colors.text, fontSize: 17, fontWeight: "700", letterSpacing: -0.3, marginTop: 16, marginBottom: 8 },
  searchResult: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  searchResultPressed: { backgroundColor: colors.soft },
  chevron: { color: colors.muted, fontSize: 18 },
  buyPage: { flex: 1, backgroundColor: colors.background },
  buyHeader: { height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  buyHeaderTitle: { color: colors.text, fontSize: 14, fontWeight: "700" },
  buyContent: { paddingHorizontal: 16, paddingBottom: 24 },
  buyStockIdentity: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 8 },
  buyIdentityCopy: { flex: 1, minWidth: 0 },
  buyMark: { width: 52, height: 52, borderRadius: 17, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  buyMarkText: { color: colors.text, fontSize: 16, fontWeight: "700" },
  buyStockName: { color: colors.text, fontSize: 16, fontWeight: "700" },
  amountCard: { backgroundColor: colors.surface, borderRadius: radius, padding: 14, marginTop: 16 },
  payAssetRow: { flexDirection: "row", gap: 8, marginBottom: 14 },
  payAssetChip: { paddingHorizontal: 16, paddingVertical: 7, minHeight: 38, justifyContent: "center", borderRadius: radius, backgroundColor: colors.soft },
  payAssetChipActive: { backgroundColor: colors.text },
  payAssetText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  payAssetTextActive: { color: colors.white },
  mutedLabel: { color: colors.muted, fontSize: 11, fontWeight: "600" },
  amountLine: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  currencySign: { color: colors.text, fontSize: 26, fontWeight: "700", marginRight: 6 },
  amountInput: { flex: 1, color: colors.text, fontSize: 34, fontWeight: "700", fontFamily: "Inter_700Bold", paddingVertical: 2, fontVariant: ["tabular-nums"] },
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
  refreshRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  routeHeading: { color: colors.text, fontSize: 16, fontWeight: "700", marginTop: 22, marginBottom: 4 },
  routeRow: { minHeight: 70, flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: radius, borderWidth: 1, borderColor: colors.border, padding: 11, marginTop: 8 },
  routeRowSelected: { borderColor: colors.green, borderWidth: 1.5 },
  routeFlashUp: { backgroundColor: colors.greenSoft, borderColor: colors.greenDeep },
  routeFlashDown: { backgroundColor: "#FFF0F1", borderColor: colors.red },
  routeRank: { width: 18, alignItems: "center" },
  routeRankText: { color: colors.muted, fontSize: 12, fontWeight: "700" },
  venueLogo: { width: 34, height: 34, borderRadius: 10 },
  venueFallback: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  venueFallbackText: { color: colors.text, fontSize: 14, fontWeight: "700" },
  routeCopy: { flex: 1, minWidth: 0 },
  routeNumbers: { alignItems: "flex-end", minWidth: 90 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.muted, alignItems: "center", justifyContent: "center" },
  radioSelected: { borderColor: colors.green },
  radioDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  routeTitleLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  routeTitle: { color: colors.text, fontSize: 13, fontWeight: "700" },
  bestBadge: { color: colors.white, backgroundColor: colors.greenDeep, fontSize: 9, fontWeight: "700", paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4, overflow: "hidden" },
  routeMeta: { color: colors.muted, fontSize: 10, marginTop: 3 },
  routeOutput: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  unavailableHeading: { color: colors.text, fontSize: 13, fontWeight: "700", marginTop: 20, marginBottom: 4 },
  unavailableRoutes: { borderTopWidth: 1, borderTopColor: colors.border },
  unavailableRouteRow: { minHeight: 58, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: colors.border },
  unavailableVenueLogo: { width: 28, height: 28, borderRadius: 8, opacity: 0.5 },
  unavailableVenueFallback: { width: 28, height: 28, borderRadius: 8, backgroundColor: colors.soft, opacity: 0.6, alignItems: "center", justifyContent: "center" },
  unavailableRouteTitle: { color: colors.muted, fontSize: 11, fontWeight: "700" },
  unavailableRouteReason: { color: colors.muted, fontSize: 10, lineHeight: 14, marginTop: 2 },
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
  countryInput: { borderWidth: 1, borderColor: colors.border, borderRadius: radiusSmall, paddingHorizontal: 12, height: 48, color: colors.text, fontSize: 14, fontFamily: "Inter_400Regular", marginTop: 10, backgroundColor: colors.background },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  switchCopy: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 },
  successState: { alignItems: "center", paddingTop: 60, paddingHorizontal: 20 },
  successIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center" },
  successIconText: { color: colors.green, fontSize: 30, fontWeight: "700" },
  successTitle: { color: colors.text, fontSize: 19, fontWeight: "700", marginTop: 16 },
  successCopy: { color: colors.muted, fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 8 },
  errorBanner: { color: colors.red, fontSize: 12, marginTop: 12, textAlign: "center" },
})
