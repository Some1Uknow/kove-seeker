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

import { createOrder, getHoldings, getOrders, getQuotes, getStocks, submitOrder } from "./src/api"
import { colors } from "./src/theme"
import type { AppSection, Holding, Order, QuoteCandidate, QuoteResponse, Stock, StocksTab } from "./src/types"
import { WalletProvider } from "./src/WalletContext"
import { useKoveWallet } from "./src/wallet"

const koveWordmark = require("../../src/assets/kove-wordmark.png")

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

function Logo({ compact = false }: { compact?: boolean }) {
  return <Image source={koveWordmark} style={compact ? styles.logoCompact : styles.logo} resizeMode="contain" />
}

function StockMark({ stock, size = 44 }: { stock: Stock; size?: number }) {
  if (stock.logoUrl) return <Image source={{ uri: stock.logoUrl }} style={{ width: size, height: size, borderRadius: size / 2 }} />
  return <View style={[styles.stockMark, { width: size, height: size, borderRadius: size / 2 }]}><Text style={[styles.stockMarkText, { fontSize: Math.max(12, size * 0.29) }]}>{stock.ticker.slice(0, 2)}</Text></View>
}

function Sparkline({ points, positive }: { points: number[]; positive: boolean }) {
  const min = Math.min(...points)
  const range = Math.max(...points) - min || 1
  return <View style={styles.sparkline}>{points.map((point, index) => <View key={`${point}-${index}`} style={[styles.sparkBar, { height: 5 + ((point - min) / range) * 25, backgroundColor: positive ? colors.green : colors.red }]} />)}</View>
}

function WalletPill() {
  const { address, connect, connecting, disconnect } = useKoveWallet()
  return <Pressable style={({ pressed }) => [styles.walletPill, pressed && styles.pressed]} onPress={() => (address ? disconnect() : connect())}>{connecting ? <ActivityIndicator size="small" color={address ? colors.green : colors.white} /> : <><View style={[styles.walletDot, address && styles.walletDotLive]} /><Text style={[styles.walletPillText, address && styles.walletPillTextLive]}>{address ? shortAddress(address) : "Connect"}</Text></>}</Pressable>
}

function Splash() {
  return <SafeAreaView style={styles.splash}><Logo /><Text style={styles.splashCopy}>The best route to onchain stocks.</Text><ActivityIndicator style={{ marginTop: 28 }} color={colors.green} /></SafeAreaView>
}

function SegmentTabs({ active, onChange }: { active: StocksTab; onChange: (tab: StocksTab) => void }) {
  const labels: Record<StocksTab, string> = { explore: "Explore", holdings: "Investments", orders: "Orders" }
  return <View style={styles.segmentTabs}>{(["explore", "holdings", "orders"] as StocksTab[]).map((tab) => <Pressable key={tab} style={({ pressed }) => [styles.segmentTab, pressed && styles.pressed]} onPress={() => onChange(tab)}><Text style={[styles.segmentTabText, active === tab && styles.segmentTabTextActive]}>{labels[tab]}</Text>{active === tab && <View style={styles.segmentIndicator} />}</Pressable>)}</View>
}

function EmptyState({ title, copy, action }: { title: string; copy: string; action?: React.ReactNode }) {
  return <View style={styles.emptyState}><View style={styles.emptyIcon}><Text style={styles.emptyIconText}>K</Text></View><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyCopy}>{copy}</Text>{action}</View>
}

function Explore({ stocks, onSelect, refreshing, onRefresh }: { stocks: Stock[]; onSelect: (stock: Stock) => void; refreshing: boolean; onRefresh: () => void }) {
  return <ScrollView contentContainerStyle={styles.scrollContent} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.green} />}>
    <View style={styles.marketIntro}><Text style={styles.marketKicker}>US EQUITIES · ONCHAIN</Text><Text style={styles.marketTitle}>Invest in companies{"\n"}you believe in.</Text><Text style={styles.marketCopy}>Pay with USDC. Kove finds the most efficient onchain route while keeping the issuer visible.</Text></View>
    <View style={styles.quickActions}><Pressable style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}><View style={styles.quickIcon}><Text style={styles.quickIconText}>＋</Text></View><Text style={styles.quickLabel}>Add USDC</Text></Pressable><Pressable style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}><View style={styles.quickIcon}><Text style={styles.quickIconText}>◎</Text></View><Text style={styles.quickLabel}>How it works</Text></Pressable><Pressable style={({ pressed }) => [styles.quickAction, pressed && styles.pressed]}><View style={styles.quickIcon}><Text style={styles.quickIconText}>↗</Text></View><Text style={styles.quickLabel}>Activity</Text></Pressable></View>
    <View style={styles.sectionTitleRow}><View><Text style={styles.sectionTitle}>Top stocks</Text><Text style={styles.sectionSubtitle}>Live reference prices · settled in USDC</Text></View><Text style={styles.seeAll}>See all</Text></View>
    <View style={styles.stockList}>{stocks.map((stock, index) => <Pressable key={stock.assetId} style={({ pressed }) => [styles.stockRow, index === stocks.length - 1 && styles.stockRowLast, pressed && styles.rowPressed]} onPress={() => onSelect(stock)}><StockMark stock={stock} /><View style={styles.stockIdentity}><Text style={styles.stockTicker}>{stock.name}</Text><Text style={styles.stockName}>{stock.ticker} · {stock.variants.length} onchain issuers</Text></View><Sparkline points={stock.sparkline} positive={stock.change24h >= 0} /><View style={styles.stockPriceBlock}><Text style={styles.stockPrice}>{money(stock.price)}</Text><Text style={[styles.stockChange, { color: stock.change24h >= 0 ? colors.green : colors.red }]}>{stock.change24h >= 0 ? "+" : ""}{stock.change24h.toFixed(2)}%</Text></View></Pressable>)}</View>
    <View style={styles.trustNote}><Text style={styles.trustIcon}>✓</Text><View style={{ flex: 1 }}><Text style={styles.trustTitle}>Transparent by design</Text><Text style={styles.trustCopy}>You always see the issuer, route, price impact, and network fee before signing.</Text></View></View>
    <Text style={styles.disclosure}>Tokenized stocks are issuer products, not the underlying registered shares. Availability and rights vary by jurisdiction.</Text>
  </ScrollView>
}

function HoldingsView({ holdings, connected, onConnect }: { holdings: Holding[]; connected: boolean; onConnect: () => void }) {
  const [expanded, setExpanded] = useState<string | null>(holdings[0]?.assetId ?? null)
  if (!connected) return <EmptyState title="See your holdings" copy="Connect a Solana wallet to group xStocks and Ondo positions by company." action={<Pressable style={styles.primarySmall} onPress={onConnect}><Text style={styles.primarySmallText}>Connect wallet</Text></Pressable>} />
  const total = holdings.reduce((sum, holding) => sum + holding.valueUsd, 0)
  return <ScrollView contentContainerStyle={styles.scrollContent}><View style={styles.portfolioCard}><Text style={styles.mutedLabel}>Current value</Text><Text style={styles.portfolioValue}>{money(total)}</Text><Text style={styles.portfolioGain}>Onchain balances</Text></View><Text style={styles.sectionTitle}>Your stocks</Text>{holdings.length === 0 ? <EmptyState title="No stocks yet" copy="Your confirmed tokenized-stock purchases will appear here." /> : holdings.map((holding) => <View key={holding.assetId} style={styles.holdingCard}><Pressable style={styles.holdingTop} onPress={() => setExpanded(expanded === holding.assetId ? null : holding.assetId)}><View style={styles.stockMark}><Text style={styles.stockMarkText}>{holding.ticker.slice(0, 2)}</Text></View><View style={{ flex: 1 }}><Text style={styles.stockTicker}>{holding.ticker}</Text><Text style={styles.stockName}>{holding.name} · {holding.variants.length} issuer{holding.variants.length === 1 ? "" : "s"}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={styles.stockPrice}>{money(holding.valueUsd)}</Text><Text style={styles.expandText}>{expanded === holding.assetId ? "Hide" : "Details"}</Text></View></Pressable>{expanded === holding.assetId && <View style={styles.variantBreakdown}>{holding.variants.map((variant) => <View key={variant.variantId} style={styles.variantHolding}><View><Text style={styles.variantSymbol}>{variant.symbol}</Text><Text style={styles.stockName}>{variant.issuerLabel}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={styles.variantSymbol}>{Number(variant.scaledAmount).toFixed(4)} shares</Text><Text style={styles.stockName}>{money(variant.valueUsd)} · Avg {variant.averageCostUsd ? money(variant.averageCostUsd) : "—"}</Text></View></View>)}</View>}</View>)}</ScrollView>
}

function OrdersView({ orders, connected, onConnect }: { orders: Order[]; connected: boolean; onConnect: () => void }) {
  if (!connected) return <EmptyState title="Track your orders" copy="Connect your wallet to see Kove purchases and onchain confirmations." action={<Pressable style={styles.primarySmall} onPress={onConnect}><Text style={styles.primarySmallText}>Connect wallet</Text></Pressable>} />
  return <ScrollView contentContainerStyle={styles.scrollContent}>{orders.length === 0 ? <EmptyState title="No orders yet" copy="Your market buys will appear here." /> : orders.map((order) => <View key={order.id} style={styles.orderCard}><View style={styles.orderIcon}><Text style={styles.orderIconText}>{order.ticker.slice(0, 2)}</Text></View><View style={{ flex: 1 }}><Text style={styles.stockTicker}>Bought {order.ticker}</Text><Text style={styles.stockName}>{order.issuerLabel} · {order.venueLabel}</Text><Text style={styles.orderDate}>{new Date(order.createdAt).toLocaleDateString()}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={styles.stockPrice}>{money(order.inputAmountUsdc)}</Text><Text style={[styles.orderStatus, order.status === "confirmed" ? styles.statusConfirmed : order.status === "failed" ? styles.statusFailed : styles.statusPending]}>{order.status.replace("_", " ")}</Text></View></View>)}</ScrollView>
}

function SearchModal({ visible, stocks, onClose, onSelect }: { visible: boolean; stocks: Stock[]; onClose: () => void; onSelect: (stock: Stock) => void }) {
  const [query, setQuery] = useState("")
  const results = useMemo(() => { const needle = query.trim().toLowerCase(); return needle ? stocks.filter((stock) => stock.name.toLowerCase().includes(needle) || stock.ticker.toLowerCase().includes(needle) || stock.variants.some((variant) => variant.symbol.toLowerCase().includes(needle))) : stocks }, [query, stocks])
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><SafeAreaView style={styles.modalPage}><View style={styles.searchHeader}><Pressable onPress={onClose}><Text style={styles.backButton}>‹</Text></Pressable><View style={styles.searchField}><Text style={styles.searchGlyph}>⌕</Text><TextInput autoFocus value={query} onChangeText={setQuery} placeholder="Search name or ticker" placeholderTextColor={colors.muted} style={styles.searchInput} autoCapitalize="characters" /></View></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.searchResults}><Text style={styles.resultsLabel}>{query ? `${results.length} RESULTS` : "ALL STOCKS"}</Text>{results.map((stock) => <Pressable key={stock.assetId} style={styles.searchResult} onPress={() => { onSelect(stock); onClose() }}><StockMark stock={stock} size={40} /><View style={{ flex: 1 }}><Text style={styles.stockTicker}>{stock.ticker}</Text><Text style={styles.stockName}>{stock.name} · {stock.variants.map((variant) => variant.symbol).join(" / ")}</Text></View><Text style={styles.chevron}>›</Text></Pressable>)}{results.length === 0 && <EmptyState title="No stock found" copy="Try a company name, ticker, xStock, or Ondo symbol." />}</ScrollView></SafeAreaView></Modal>
}

function RouteRow({ candidate, selected, best, onPress }: { candidate: QuoteCandidate; selected: boolean; best: boolean; onPress: () => void }) {
  return <Pressable style={[styles.routeRow, selected && styles.routeRowSelected]} onPress={onPress}><View style={[styles.radio, selected && styles.radioSelected]}>{selected && <View style={styles.radioDot} />}</View><View style={{ flex: 1 }}><View style={styles.routeTitleLine}><Text style={styles.routeTitle}>{candidate.symbol} · {candidate.venueLabel}</Text>{best && <Text style={styles.bestBadge}>BEST</Text>}</View><Text style={styles.routeMeta}>{candidate.issuerLabel} · {candidate.routeLabel}{candidate.feeBps ? ` · Kove fee ${(candidate.feeBps / 100).toFixed(2)}%` : ""}</Text></View><View style={{ alignItems: "flex-end" }}><Text style={styles.routeOutput}>{Number(candidate.scaledOutput).toFixed(5)}</Text><Text style={styles.routeMeta}>{money(candidate.effectivePriceUsd)} / share</Text></View></Pressable>
}

function BuySheet({ stock, visible, onClose, onOrderComplete }: { stock: Stock; visible: boolean; onClose: () => void; onOrderComplete: (order: Order) => void }) {
  const { address, connect, signTransactions } = useKoveWallet()
  const [amount, setAmount] = useState("500")
  const [quote, setQuote] = useState<QuoteResponse | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [stage, setStage] = useState<"amount" | "routes" | "review" | "signing" | "success">("amount")
  const [error, setError] = useState<string | null>(null)
  const [countryCode, setCountryCode] = useState("")
  const [eligible, setEligible] = useState(false)

  useEffect(() => { if (visible) { setStage("amount"); setQuote(null); setSelectedId(null); setError(null); AsyncStorage.getItem("kove_country_code").then((saved) => saved && setCountryCode(saved)) } }, [visible, stock.assetId])
  const selected = quote?.candidates.find((candidate) => candidate.id === selectedId) ?? null

  const refreshingRef = useRef(false)
  const fetchQuotes = useCallback(async (preserveSelection = false) => {
    if (refreshingRef.current) return
    if (!Number.isFinite(Number(amount)) || Number(amount) < 1) return setError("Enter at least 1 USDC")
    refreshingRef.current = true
    setLoading(true); setError(null)
    try {
      const next = await getQuotes(stock, amount, address)
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut)
      setQuote(next)
      setSelectedId((current) => (preserveSelection && current && next.candidates.some((candidate) => candidate.id === current)) ? current : next.winnerId)
      setStage("routes")
    } catch (nextError) {
      if (!preserveSelection) setError(userError(nextError))
    } finally {
      refreshingRef.current = false
      setLoading(false)
    }
  }, [address, amount, stock])

  useEffect(() => {
    if (stage !== "routes") return
    const interval = setInterval(() => { fetchQuotes(true) }, 1200)
    return () => clearInterval(interval)
  }, [stage, fetchQuotes])

  const execute = useCallback(async () => {
    if (!selected) return
    setError(null); setLoading(true)
    try {
      const walletAddress = address ?? await connect()
      const country = countryCode.trim().toUpperCase()
      if (country.length !== 2 || !eligible) throw new Error("Confirm your eligible country and the risk acknowledgement")
      await AsyncStorage.setItem("kove_country_code", country)
      setStage("signing")
      const built = await createOrder(selected, country, walletAddress)
      if (built.executionMode === "fixture") { onOrderComplete(built.order); setStage("success"); return }
      const signed = await signTransactions(built.serializedTransactions)
      const result = await submitOrder(built.order.id, signed)
      onOrderComplete(result.order); setStage("success")
    } catch (nextError) { setError(userError(nextError)); setStage("review") } finally { setLoading(false) }
  }, [address, connect, countryCode, eligible, onOrderComplete, selected, signTransactions])

  return <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}><SafeAreaView style={styles.buyPage}><View style={styles.buyHeader}><Pressable onPress={stage === "amount" ? onClose : () => setStage(stage === "review" ? "routes" : "amount")}><Text style={styles.backButton}>‹</Text></Pressable><Text style={styles.buyHeaderTitle}>{stage === "success" ? "Order placed" : `Buy ${stock.ticker}`}</Text><Pressable onPress={onClose}><Text style={styles.closeButton}>×</Text></Pressable></View><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}><ScrollView contentContainerStyle={styles.buyContent} keyboardShouldPersistTaps="handled">
    {stage === "amount" && <><View style={styles.buyStockIdentity}><StockMark stock={stock} size={52} /><View><Text style={styles.buyStockName}>{stock.name}</Text><Text style={styles.stockName}>{stock.variants.length} issuer variants compared</Text></View></View><View style={styles.amountCard}><Text style={styles.mutedLabel}>You pay</Text><View style={styles.amountLine}><Text style={styles.currencySign}>$</Text><TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" style={styles.amountInput} selectTextOnFocus /><Text style={styles.usdcPill}>USDC</Text></View><Text style={styles.amountHint}>Minimum 1 USDC · Market buy</Text></View><View style={styles.compareExplainer}><Text style={styles.compareIcon}>↗</Text><View style={{ flex: 1 }}><Text style={styles.compareTitle}>Kove checks every combination</Text><Text style={styles.compareCopy}>{stock.variants.map((variant) => variant.symbol).join(" and ")} across Jupiter, Raydium, Orca, and Titan.</Text></View></View><Pressable style={[styles.primaryButton, loading && styles.buttonDisabled]} onPress={() => fetchQuotes()} disabled={loading}>{loading ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryButtonText}>Find best quote</Text>}</Pressable></>}
    {stage === "routes" && quote && <><View style={styles.bestSummary}><Text style={styles.bestSummaryLabel}>BEST QUOTE FOUND</Text><Text style={styles.bestSummaryValue}>{selected ? Number(selected.scaledOutput).toFixed(5) : "—"} shares</Text><Text style={styles.bestSummaryMeta}>for {money(amount)} · refreshes before signing</Text></View><View style={styles.routeSectionTitle}><Text style={styles.sectionTitle}>Compare routes</Text><Text style={styles.livePill}>{quote.mode === "live" ? "LIVE" : "DEMO"}</Text></View>{loading && <Text style={styles.updatingText}>Updating every second…</Text>}{quote.candidates.map((candidate) => <RouteRow key={candidate.id} candidate={candidate} selected={candidate.id === selectedId} best={candidate.id === quote.winnerId} onPress={() => setSelectedId(candidate.id)} />)}{quote.warnings.map((warning) => <Text key={warning} style={styles.warningText}>{warning}</Text>)}<Pressable style={styles.primaryButton} onPress={() => setStage("review")}><Text style={styles.primaryButtonText}>Review order</Text></Pressable></>}
    {(stage === "review" || stage === "signing") && selected && <><View style={styles.reviewHero}><Text style={styles.reviewTicker}>{selected.symbol}</Text><Text style={styles.reviewShares}>{Number(selected.scaledOutput).toFixed(5)} shares</Text><Text style={styles.reviewSub}>{selected.issuerLabel} via {selected.venueLabel}</Text></View><View style={styles.reviewCard}><View style={styles.reviewRow}><Text style={styles.reviewLabel}>You pay</Text><Text style={styles.reviewValue}>{money(amount)} USDC</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Effective price</Text><Text style={styles.reviewValue}>{money(selected.effectivePriceUsd)} / share</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Price impact</Text><Text style={styles.reviewValue}>{(selected.priceImpactBps / 100).toFixed(2)}%</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Network fee</Text><Text style={styles.reviewValue}>≈ {money(selected.estimatedNetworkFeeUsd, 4)}</Text></View><View style={styles.reviewRow}><Text style={styles.reviewLabel}>Kove fee</Text><Text style={styles.reviewValue}>{selected.feeBps ? `≈ ${money(selected.estimatedKoveFeeUsd ?? 0, 4)} (${(selected.feeBps / 100).toFixed(2)}%)` : "—"}</Text></View><View style={[styles.reviewRow, { borderBottomWidth: 0 }]}><Text style={styles.reviewLabel}>Quote route</Text><Text style={styles.reviewValue}>{selected.routeLabel}</Text></View></View><View style={styles.eligibilityCard}><Text style={styles.eligibilityTitle}>Eligibility confirmation</Text><Text style={styles.eligibilityCopy}>Enter your two-letter country code. Trading is denied by default unless the launch allowlist permits your country.</Text><TextInput value={countryCode} onChangeText={setCountryCode} placeholder="IN" autoCapitalize="characters" maxLength={2} style={styles.countryInput} /><View style={styles.switchRow}><Text style={styles.switchCopy}>I am not a US person and understand this is a tokenized issuer product, not the underlying registered share.</Text><Switch value={eligible} onValueChange={setEligible} trackColor={{ true: colors.green }} /></View></View><Pressable style={[styles.primaryButton, (loading || stage === "signing") && styles.buttonDisabled]} onPress={execute} disabled={loading || stage === "signing"}>{stage === "signing" ? <View style={styles.signingLine}><ActivityIndicator color={colors.white} /><Text style={styles.primaryButtonText}>Confirm in wallet…</Text></View> : <Text style={styles.primaryButtonText}>{address ? "Confirm and sign" : "Connect wallet and buy"}</Text>}</Pressable></>}
    {stage === "success" && <View style={styles.successState}><View style={styles.successIcon}><Text style={styles.successIconText}>✓</Text></View><Text style={styles.successTitle}>Order submitted</Text><Text style={styles.successCopy}>Your purchase is now visible in Orders. Confirmed token balances will appear in Holdings.</Text><Pressable style={styles.primaryButton} onPress={onClose}><Text style={styles.primaryButtonText}>Done</Text></Pressable></View>}
    {error && <Text style={styles.errorBanner}>{error}</Text>}
  </ScrollView></KeyboardAvoidingView></SafeAreaView></Modal>
}

function StockDetail({ stock, visible, onClose, onBuy }: { stock: Stock | null; visible: boolean; onClose: () => void; onBuy: () => void }) {
  if (!stock) return null
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose}><SafeAreaView style={styles.modalPage}><View style={styles.detailHeader}><Pressable onPress={onClose}><Text style={styles.backButton}>‹</Text></Pressable><Text style={styles.detailHeaderTitle}>{stock.ticker}</Text><WalletPill /></View><ScrollView contentContainerStyle={styles.detailContent}><View style={styles.detailIdentity}><StockMark stock={stock} size={58} /><View><Text style={styles.detailName}>{stock.name}</Text><Text style={styles.stockName}>{stock.ticker} · Tokenized stock exposure</Text></View></View><Text style={styles.detailPrice}>{money(stock.price)}</Text><Text style={[styles.detailChange, { color: stock.change24h >= 0 ? colors.green : colors.red }]}>{stock.change24h >= 0 ? "+" : ""}{stock.change24h.toFixed(2)}% today</Text><View style={styles.bigChart}>{stock.sparkline.map((point, index) => <View key={`${point}-${index}`} style={[styles.bigChartBar, { height: 18 + point * 1.8, backgroundColor: stock.change24h >= 0 ? colors.green : colors.red }]} />)}</View><View style={styles.timeRanges}>{["1D", "1W", "1M", "1Y", "5Y"].map((range) => <Text key={range} style={[styles.timeRange, range === "1D" && styles.timeRangeActive]}>{range}</Text>)}</View><Text style={styles.sectionTitle}>Available issuers</Text>{stock.variants.map((variant) => <View key={variant.id} style={styles.issuerCard}><View style={styles.issuerLogo}><Text style={styles.issuerLogoText}>{variant.issuerLabel[0]}</Text></View><View style={{ flex: 1 }}><Text style={styles.variantSymbol}>{variant.symbol}</Text><Text style={styles.stockName}>{variant.issuerLabel} · {variant.tokenProgram}</Text></View><Text style={styles.cashBadge}>{variant.stockVariantTier?.replace("_", " ") ?? "tokenized equity"}</Text></View>)}<View style={styles.infoCard}><Text style={styles.infoTitle}>What Kove compares</Text><Text style={styles.infoCopy}>Issuer tokens are separate products. Kove converts each route into share-equivalent output, then compares the effective USDC cost without hiding issuer identity.</Text></View></ScrollView><View style={styles.detailFooter}><View><Text style={styles.mutedLabel}>Indicative price</Text><Text style={styles.footerPrice}>{money(stock.price)}</Text></View><Pressable style={styles.buyButton} onPress={onBuy}><Text style={styles.primaryButtonText}>Buy</Text></Pressable></View></SafeAreaView></Modal>
}

function BottomNav({ active, onChange }: { active: AppSection; onChange: (section: AppSection) => void }) {
  const items: { key: AppSection; label: string; icon: string }[] = [
    { key: "stocks", label: "Home", icon: "⌂" },
    { key: "gold", label: "Markets", icon: "⌁" },
    { key: "yield", label: "Earn", icon: "◌" },
  ]
  return <View style={styles.bottomNav}>{items.map((item) => <Pressable key={item.key} style={({ pressed }) => [styles.bottomNavItem, pressed && styles.pressed]} onPress={() => onChange(item.key)}><Text style={[styles.navIconText, active === item.key && styles.navIconTextActive]}>{item.icon}</Text><Text style={[styles.bottomNavText, active === item.key && styles.bottomNavTextActive]}>{item.label}</Text>{active === item.key && <View style={styles.navIndicator} />}</Pressable>)}</View>
}

function KoveApp() {
  const wallet = useKoveWallet()
  const [stocks, setStocks] = useState<Stock[]>([])
  const [holdings, setHoldings] = useState<Holding[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [tab, setTab] = useState<StocksTab>("explore")
  const [section, setSection] = useState<AppSection>("stocks")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [offline, setOffline] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [searchOpen, setSearchOpen] = useState(false)
  const [selectedStock, setSelectedStock] = useState<Stock | null>(null)
  const [buyOpen, setBuyOpen] = useState(false)

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)
    try { const [catalog, nextHoldings, nextOrders] = await Promise.all([getStocks(), getHoldings(wallet.address), getOrders(wallet.address)]); setStocks(catalog.stocks); setHoldings(nextHoldings); setOrders(nextOrders); if (catalog.mode === "fixture") setNotice("Demo data · configure API keys for live catalog and quotes") } finally { setLoading(false); setRefreshing(false) }
  }, [wallet.address])

  useEffect(() => { load() }, [load])
  useEffect(() => NetInfo.addEventListener((state) => setOffline(!state.isConnected)), [])
  useEffect(() => { const subscription = AppState.addEventListener("change", (state) => { if (state === "active" && wallet.address) load(true) }); return () => subscription.remove() }, [load, wallet.address])
  function selectSection(next: AppSection) { if (next !== "stocks") { setNotice(`${next[0]?.toUpperCase()}${next.slice(1)} is coming soon. Stocks is the only live market in this prototype.`); return } setSection(next) }
  function orderComplete(order: Order) { setOrders((current) => [order, ...current.filter((item) => item.id !== order.id)]) }
  if (loading) return <Splash />

  return <SafeAreaView style={styles.app} edges={["top"]}><StatusBar style="dark" />{offline && <View style={styles.offlineBanner}><Text style={styles.offlineText}>You’re offline · live quotes are paused</Text></View>}<View style={styles.appHeader}><View><Text style={styles.brandName}>kove</Text><Text style={styles.greeting}>Good evening</Text></View><View style={styles.headerActions}><Pressable style={({ pressed }) => [styles.searchButton, pressed && styles.pressed]} onPress={() => setSearchOpen(true)}><Text style={styles.searchButtonText}>⌕</Text></Pressable><WalletPill /></View></View>{notice && <Pressable style={styles.noticeBanner} onPress={() => setNotice(null)}><View style={styles.demoDot} /><Text style={styles.noticeText}>{notice}</Text><Text style={styles.noticeClose}>×</Text></Pressable>}<SegmentTabs active={tab} onChange={setTab} /><View style={{ flex: 1 }}>{tab === "explore" && <Explore stocks={stocks} onSelect={setSelectedStock} refreshing={refreshing} onRefresh={() => load(true)} />}{tab === "holdings" && <HoldingsView holdings={holdings} connected={Boolean(wallet.address)} onConnect={() => wallet.connect()} />}{tab === "orders" && <OrdersView orders={orders} connected={Boolean(wallet.address)} onConnect={() => wallet.connect()} />}</View><BottomNav active={section} onChange={selectSection} /><SearchModal visible={searchOpen} stocks={stocks} onClose={() => setSearchOpen(false)} onSelect={setSelectedStock} /><StockDetail stock={selectedStock} visible={Boolean(selectedStock) && !buyOpen} onClose={() => setSelectedStock(null)} onBuy={() => setBuyOpen(true)} />{selectedStock && <BuySheet stock={selectedStock} visible={buyOpen} onClose={() => setBuyOpen(false)} onOrderComplete={orderComplete} />}</SafeAreaView>
}

export default function App() { return <SafeAreaProvider><WalletProvider><KoveApp /></WalletProvider></SafeAreaProvider> }

const legacyStyles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background }, splash: { flex: 1, backgroundColor: colors.background, alignItems: "center", justifyContent: "center" }, logo: { width: 150, height: 52 }, logoCompact: { width: 72, height: 24, marginBottom: 8 }, splashCopy: { marginTop: 12, color: colors.muted, fontSize: 14 }, offlineBanner: { backgroundColor: colors.red, paddingVertical: 7, alignItems: "center" }, offlineText: { color: colors.white, fontSize: 12, fontWeight: "700" }, noticeBanner: { marginHorizontal: 16, marginTop: 8, padding: 10, flexDirection: "row", borderRadius: 12, backgroundColor: colors.greenSoft, alignItems: "center" }, noticeText: { color: colors.green, flex: 1, fontSize: 11, lineHeight: 15 }, noticeClose: { color: colors.green, fontSize: 20, paddingLeft: 8 }, appHeader: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 }, pageTitle: { color: colors.text, fontSize: 34, lineHeight: 38, fontWeight: "800", letterSpacing: -1.4 }, headerActions: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 2 }, searchButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border }, searchButtonText: { color: colors.text, fontSize: 25, lineHeight: 27, transform: [{ rotate: "-18deg" }] }, walletPill: { minWidth: 78, height: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.black, alignItems: "center", justifyContent: "center" }, walletPillText: { color: colors.white, fontWeight: "700", fontSize: 12 }, segmentTabs: { flexDirection: "row", marginHorizontal: 20, padding: 4, backgroundColor: colors.soft, borderRadius: 13, marginBottom: 8 }, segmentTab: { flex: 1, paddingVertical: 9, borderRadius: 10, alignItems: "center" }, segmentTabActive: { backgroundColor: colors.surface }, segmentTabText: { fontSize: 13, color: colors.muted, fontWeight: "600" }, segmentTabTextActive: { color: colors.text, fontWeight: "800" }, scrollContent: { padding: 20, paddingBottom: 120 }, heroCard: { borderRadius: 24, backgroundColor: colors.black, padding: 24, overflow: "hidden", marginBottom: 30 }, heroGlow: { position: "absolute", width: 230, height: 230, borderRadius: 115, backgroundColor: "#365E26", opacity: 0.58, right: -80, top: -100 }, heroEyebrow: { color: "#A9D494", fontSize: 10, letterSpacing: 1.8, fontWeight: "800", marginBottom: 14 }, heroTitle: { color: colors.white, fontSize: 36, lineHeight: 38, letterSpacing: -1.3, fontWeight: "800" }, heroCopy: { color: "#BFC1B9", fontSize: 13, lineHeight: 19, width: "78%", marginTop: 13 }, heroStats: { flexDirection: "row", justifyContent: "space-between", marginTop: 28, paddingTop: 18, borderTopWidth: 1, borderTopColor: "#3A3B37" }, heroStatValue: { color: colors.white, fontWeight: "800", fontSize: 15 }, heroStatLabel: { color: "#888B82", fontSize: 10, marginTop: 3 }, sectionTitleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 12 }, sectionTitle: { color: colors.text, fontSize: 19, fontWeight: "800", letterSpacing: -0.5, marginBottom: 3 }, sectionSubtitle: { color: colors.muted, fontSize: 12 }, stockList: { borderRadius: 18, backgroundColor: colors.surface, overflow: "hidden", borderWidth: 1, borderColor: colors.border }, stockRow: { minHeight: 88, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.border, gap: 11 }, stockMark: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border }, stockMarkText: { color: colors.text, fontSize: 13, fontWeight: "900" }, stockIdentity: { flex: 1, minWidth: 76 }, stockTicker: { color: colors.text, fontSize: 14, fontWeight: "800" }, stockName: { color: colors.muted, fontSize: 11, marginTop: 2 }, issuerLine: { flexDirection: "row", gap: 3, marginTop: 5 }, issuerChip: { color: colors.muted, fontSize: 8, backgroundColor: colors.soft, paddingHorizontal: 5, paddingVertical: 2, borderRadius: 5 }, sparkline: { width: 54, height: 34, flexDirection: "row", alignItems: "flex-end", gap: 1 }, sparkBar: { width: 3, borderRadius: 2, opacity: 0.78 }, stockPriceBlock: { alignItems: "flex-end", minWidth: 68 }, stockPrice: { color: colors.text, fontSize: 13, fontWeight: "800" }, stockChange: { fontSize: 10, marginTop: 4, fontWeight: "700" }, disclosure: { color: colors.muted, fontSize: 10, lineHeight: 15, paddingHorizontal: 5, marginTop: 18 }, emptyState: { flex: 1, paddingHorizontal: 36, alignItems: "center", justifyContent: "center", minHeight: 430 }, emptyIcon: { width: 62, height: 62, borderRadius: 20, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center", marginBottom: 18 }, emptyIconText: { color: colors.green, fontWeight: "900", fontSize: 24 }, emptyTitle: { color: colors.text, fontSize: 20, fontWeight: "800" }, emptyCopy: { color: colors.muted, fontSize: 13, textAlign: "center", lineHeight: 20, marginTop: 8 }, primarySmall: { marginTop: 20, backgroundColor: colors.black, paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }, primarySmallText: { color: colors.white, fontWeight: "800" }, portfolioCard: { padding: 22, borderRadius: 20, backgroundColor: colors.black, marginBottom: 26 }, mutedLabel: { color: colors.muted, fontSize: 11 }, portfolioValue: { color: colors.white, fontSize: 34, fontWeight: "800", letterSpacing: -1, marginTop: 5 }, portfolioGain: { color: "#A9D494", fontSize: 12, marginTop: 6 }, holdingCard: { backgroundColor: colors.surface, borderRadius: 17, marginTop: 10, borderWidth: 1, borderColor: colors.border, overflow: "hidden" }, holdingTop: { flexDirection: "row", alignItems: "center", gap: 11, padding: 14 }, expandText: { color: colors.green, fontSize: 10, marginTop: 4, fontWeight: "700" }, variantBreakdown: { borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: 14 }, variantHolding: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }, variantSymbol: { color: colors.text, fontSize: 12, fontWeight: "800" }, orderCard: { flexDirection: "row", gap: 11, alignItems: "center", backgroundColor: colors.surface, borderRadius: 17, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 }, orderIcon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.soft }, orderIconText: { fontSize: 11, fontWeight: "900" }, orderDate: { color: colors.muted, fontSize: 9, marginTop: 5 }, orderStatus: { paddingHorizontal: 7, paddingVertical: 4, borderRadius: 6, fontSize: 9, overflow: "hidden", marginTop: 6, textTransform: "capitalize" }, statusConfirmed: { color: colors.green, backgroundColor: colors.greenSoft }, statusFailed: { color: colors.red, backgroundColor: "#F8E6E4" }, statusPending: { color: "#816000", backgroundColor: "#FFF3C7" }, modalPage: { flex: 1, backgroundColor: colors.background }, searchHeader: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 12 }, backButton: { color: colors.text, fontSize: 38, lineHeight: 40, width: 30 }, searchField: { flex: 1, height: 48, borderRadius: 15, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, flexDirection: "row", alignItems: "center", paddingHorizontal: 13 }, searchGlyph: { fontSize: 22, color: colors.muted, marginRight: 8, transform: [{ rotate: "-18deg" }] }, searchInput: { flex: 1, color: colors.text, fontSize: 15 }, searchResults: { paddingHorizontal: 20, paddingBottom: 40 }, resultsLabel: { color: colors.muted, fontSize: 10, letterSpacing: 1.3, fontWeight: "800", marginVertical: 15 }, searchResult: { flexDirection: "row", gap: 12, alignItems: "center", paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: colors.border }, chevron: { color: colors.muted, fontSize: 27 }, buyPage: { flex: 1, backgroundColor: colors.background }, buyHeader: { height: 58, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.border }, buyHeaderTitle: { color: colors.text, fontSize: 16, fontWeight: "800" }, closeButton: { color: colors.text, fontSize: 28, lineHeight: 30, width: 30, textAlign: "right" }, buyContent: { padding: 20, paddingBottom: 50 }, buyStockIdentity: { flexDirection: "row", alignItems: "center", gap: 13, marginBottom: 22 }, buyStockName: { color: colors.text, fontSize: 19, fontWeight: "800" }, amountCard: { padding: 20, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, amountLine: { flexDirection: "row", alignItems: "center", marginTop: 12 }, currencySign: { color: colors.text, fontSize: 32, fontWeight: "500" }, amountInput: { flex: 1, color: colors.text, fontSize: 42, fontWeight: "800", letterSpacing: -1.5, paddingVertical: 2 }, usdcPill: { color: colors.text, fontWeight: "800", backgroundColor: colors.soft, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, overflow: "hidden" }, amountHint: { color: colors.muted, fontSize: 10, marginTop: 10 }, compareExplainer: { flexDirection: "row", gap: 12, padding: 15, backgroundColor: colors.greenSoft, borderRadius: 15, marginTop: 14 }, compareIcon: { color: colors.green, fontSize: 21 }, compareTitle: { color: colors.green, fontSize: 12, fontWeight: "800" }, compareCopy: { color: colors.green, fontSize: 10, lineHeight: 15, marginTop: 3 }, primaryButton: { minHeight: 55, borderRadius: 15, backgroundColor: colors.black, alignItems: "center", justifyContent: "center", marginTop: 18, paddingHorizontal: 18 }, buttonDisabled: { opacity: 0.6 }, primaryButtonText: { color: colors.white, fontSize: 14, fontWeight: "800" }, bestSummary: { backgroundColor: colors.greenSoft, borderRadius: 20, padding: 20, alignItems: "center", marginBottom: 24 }, bestSummaryLabel: { color: colors.green, fontSize: 9, letterSpacing: 1.4, fontWeight: "900" }, bestSummaryValue: { color: colors.text, fontSize: 29, fontWeight: "900", letterSpacing: -0.8, marginTop: 6 }, bestSummaryMeta: { color: colors.muted, fontSize: 10, marginTop: 5 }, routeSectionTitle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, livePill: { color: colors.green, fontWeight: "900", fontSize: 8, backgroundColor: colors.greenSoft, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7, overflow: "hidden" }, routeRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 13, marginTop: 9 }, routeRowSelected: { borderColor: colors.green, backgroundColor: "#FBFFF9" }, radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" }, radioSelected: { borderColor: colors.green }, radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.green }, routeTitleLine: { flexDirection: "row", alignItems: "center", gap: 6 }, routeTitle: { color: colors.text, fontSize: 12, fontWeight: "800" }, bestBadge: { color: colors.green, fontSize: 7, fontWeight: "900", backgroundColor: colors.greenSoft, paddingHorizontal: 5, paddingVertical: 3, borderRadius: 4, overflow: "hidden" }, routeMeta: { color: colors.muted, fontSize: 9, marginTop: 3 }, routeOutput: { color: colors.text, fontSize: 12, fontWeight: "900" }, warningText: { color: "#816000", fontSize: 10, lineHeight: 15, marginTop: 10 }, reviewHero: { alignItems: "center", paddingVertical: 18 }, reviewTicker: { color: colors.muted, fontSize: 12, fontWeight: "800" }, reviewShares: { color: colors.text, fontSize: 31, fontWeight: "900", letterSpacing: -1, marginTop: 5 }, reviewSub: { color: colors.muted, fontSize: 11, marginTop: 5 }, reviewCard: { backgroundColor: colors.surface, borderRadius: 17, paddingHorizontal: 15, borderWidth: 1, borderColor: colors.border }, reviewRow: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1, borderBottomColor: colors.border }, reviewLabel: { color: colors.muted, fontSize: 11 }, reviewValue: { color: colors.text, fontSize: 11, fontWeight: "800", maxWidth: "58%", textAlign: "right" }, eligibilityCard: { marginTop: 14, borderRadius: 17, padding: 15, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, eligibilityTitle: { color: colors.text, fontSize: 13, fontWeight: "800" }, eligibilityCopy: { color: colors.muted, fontSize: 10, lineHeight: 15, marginTop: 5 }, countryInput: { marginTop: 12, height: 44, borderRadius: 11, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 13, color: colors.text, fontWeight: "800", fontSize: 15 }, switchRow: { flexDirection: "row", gap: 12, alignItems: "center", marginTop: 13 }, switchCopy: { flex: 1, color: colors.muted, fontSize: 9, lineHeight: 14 }, signingLine: { flexDirection: "row", alignItems: "center", gap: 10 }, successState: { alignItems: "center", paddingTop: 70 }, successIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.greenSoft, alignItems: "center", justifyContent: "center" }, successIconText: { color: colors.green, fontSize: 32, fontWeight: "900" }, successTitle: { color: colors.text, fontSize: 25, fontWeight: "900", marginTop: 20 }, successCopy: { color: colors.muted, fontSize: 12, lineHeight: 19, textAlign: "center", marginTop: 8, marginBottom: 12 }, errorBanner: { color: colors.red, backgroundColor: "#F8E6E4", borderRadius: 11, padding: 12, fontSize: 11, lineHeight: 16, overflow: "hidden", marginTop: 12 }, detailHeader: { height: 58, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, detailHeaderTitle: { color: colors.text, fontSize: 15, fontWeight: "800" }, detailContent: { padding: 20, paddingBottom: 120 }, detailIdentity: { flexDirection: "row", alignItems: "center", gap: 14 }, detailName: { color: colors.text, fontSize: 21, fontWeight: "900" }, detailPrice: { color: colors.text, fontSize: 40, fontWeight: "900", letterSpacing: -1.7, marginTop: 30 }, detailChange: { fontSize: 12, fontWeight: "800", marginTop: 6 }, bigChart: { height: 190, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginTop: 25, borderBottomWidth: 1, borderBottomColor: colors.border }, bigChartBar: { flex: 1, marginHorizontal: 2, borderTopLeftRadius: 3, borderTopRightRadius: 3, opacity: 0.2 }, timeRanges: { flexDirection: "row", justifyContent: "space-between", marginVertical: 20 }, timeRange: { color: colors.muted, fontSize: 10, fontWeight: "700", paddingHorizontal: 11, paddingVertical: 7 }, timeRangeActive: { color: colors.white, backgroundColor: colors.black, borderRadius: 8, overflow: "hidden" }, issuerCard: { flexDirection: "row", alignItems: "center", gap: 11, borderRadius: 15, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 13, marginTop: 9 }, issuerLogo: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" }, issuerLogoText: { fontSize: 15, fontWeight: "900" }, cashBadge: { color: colors.muted, fontSize: 8, backgroundColor: colors.soft, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 4, overflow: "hidden", textTransform: "capitalize" }, infoCard: { marginTop: 22, padding: 17, borderRadius: 17, backgroundColor: colors.greenSoft }, infoTitle: { color: colors.green, fontSize: 13, fontWeight: "900" }, infoCopy: { color: colors.green, fontSize: 10, lineHeight: 16, marginTop: 5 }, detailFooter: { position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface }, footerPrice: { color: colors.text, fontSize: 16, fontWeight: "900", marginTop: 2 }, buyButton: { minWidth: 150, height: 52, borderRadius: 14, backgroundColor: colors.black, alignItems: "center", justifyContent: "center" }, bottomNav: { flexDirection: "row", height: 76, paddingTop: 8, paddingBottom: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }, bottomNavItem: { flex: 1, alignItems: "center", justifyContent: "center" }, navIcon: { width: 29, height: 25, borderRadius: 8, alignItems: "center", justifyContent: "center" }, navIconActive: { backgroundColor: colors.greenSoft }, navIconText: { color: colors.muted, fontSize: 15 }, navIconTextActive: { color: colors.green }, bottomNavText: { color: colors.muted, fontSize: 9, marginTop: 3, fontWeight: "600" }, bottomNavTextActive: { color: colors.green, fontWeight: "900" },
})

const styles = StyleSheet.create({
  ...legacyStyles,
  app: { flex: 1, backgroundColor: colors.background },
  pressed: { opacity: 0.64, transform: [{ scale: 0.97 }] },
  rowPressed: { backgroundColor: colors.soft },
  offlineBanner: { backgroundColor: colors.text, paddingVertical: 8, alignItems: "center" },
  offlineText: { color: colors.white, fontSize: 12, fontWeight: "600" },
  noticeBanner: { marginHorizontal: 20, marginBottom: 4, paddingVertical: 9, paddingHorizontal: 12, flexDirection: "row", borderRadius: 10, backgroundColor: colors.greenSoft, alignItems: "center" },
  demoDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.green, marginRight: 8 },
  noticeText: { color: "#287A59", flex: 1, fontSize: 11, lineHeight: 15, fontWeight: "600" },
  noticeClose: { color: "#287A59", fontSize: 18, paddingLeft: 8 },
  appHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  brandName: { color: colors.text, fontSize: 17, lineHeight: 20, fontWeight: "700", letterSpacing: -0.5 },
  greeting: { color: colors.text, fontSize: 28, lineHeight: 34, fontWeight: "700", letterSpacing: -1.1, marginTop: 3 },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 9 },
  searchButton: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  walletPill: { minWidth: 94, height: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: colors.text, flexDirection: "row", gap: 7, alignItems: "center", justifyContent: "center" },
  walletDot: { width: 7, height: 7, borderRadius: 4, borderWidth: 1.5, borderColor: colors.white },
  walletDotLive: { borderWidth: 0, backgroundColor: colors.green },
  walletPillText: { color: colors.white, fontWeight: "700", fontSize: 12 },
  walletPillTextLive: { color: colors.white },
  segmentTabs: { flexDirection: "row", paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: colors.border },
  segmentTab: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center" },
  segmentTabActive: {},
  segmentTabText: { fontSize: 13, color: colors.muted, fontWeight: "600" },
  segmentTabTextActive: { color: colors.text, fontWeight: "700" },
  segmentIndicator: { position: "absolute", left: 16, right: 16, bottom: -1, height: 2, borderRadius: 1, backgroundColor: colors.green },
  scrollContent: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 120 },
  marketIntro: { paddingBottom: 24 },
  marketKicker: { color: colors.green, fontSize: 10, fontWeight: "700", letterSpacing: 1.25 },
  marketTitle: { color: colors.text, fontSize: 35, lineHeight: 40, fontWeight: "700", letterSpacing: -1.45, marginTop: 10 },
  marketCopy: { color: colors.muted, fontSize: 14, lineHeight: 21, maxWidth: 335, marginTop: 12 },
  warningText: { color: colors.muted, fontSize: 11, lineHeight: 16, marginTop: 8 },
  updatingText: { color: colors.green, fontSize: 11, fontWeight: "700", marginTop: 6, marginBottom: 2 },
  quickActions: { flexDirection: "row", justifyContent: "space-between", marginBottom: 34 },
  quickAction: { alignItems: "center", width: "30%" },
  quickIcon: { width: 50, height: 50, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  quickIconText: { color: colors.green, fontSize: 23, fontWeight: "500" },
  quickLabel: { color: colors.text, fontSize: 11, fontWeight: "600", marginTop: 8 },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: "700", letterSpacing: -0.5, marginBottom: 3 },
  sectionSubtitle: { color: colors.muted, fontSize: 11 },
  seeAll: { color: colors.green, fontSize: 12, fontWeight: "700", paddingBottom: 3 },
  stockRow: { minHeight: 82, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.border, gap: 11 },
  stockRowLast: { borderBottomWidth: 0 },
  stockMark: { width: 44, height: 44, borderRadius: 15, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  stockMarkText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  stockIdentity: { flex: 1, minWidth: 90 },
  stockTicker: { color: colors.text, fontSize: 14, fontWeight: "700" },
  stockName: { color: colors.muted, fontSize: 11, marginTop: 3 },
  sparkline: { width: 43, height: 30, flexDirection: "row", alignItems: "flex-end", gap: 1 },
  sparkBar: { width: 2, borderRadius: 2, opacity: 0.72 },
  stockPrice: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  stockChange: { fontSize: 10, marginTop: 4, fontWeight: "700", fontVariant: ["tabular-nums"] },
  trustNote: { flexDirection: "row", gap: 12, alignItems: "flex-start", padding: 16, borderRadius: 16, backgroundColor: colors.greenSoft, marginTop: 20 },
  trustIcon: { color: colors.green, fontSize: 15, fontWeight: "800" },
  trustTitle: { color: "#1E684C", fontSize: 12, fontWeight: "700" },
  trustCopy: { color: "#487463", fontSize: 11, lineHeight: 16, marginTop: 3 },
  primarySmall: { marginTop: 20, backgroundColor: colors.green, paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14 },
  primaryButton: { minHeight: 55, borderRadius: 16, backgroundColor: colors.green, alignItems: "center", justifyContent: "center", marginTop: 18, paddingHorizontal: 18 },
  buyButton: { minWidth: 150, height: 52, borderRadius: 16, backgroundColor: colors.green, alignItems: "center", justifyContent: "center" },
  portfolioCard: { padding: 24, borderRadius: 22, backgroundColor: colors.text, marginBottom: 28 },
  bottomNav: { flexDirection: "row", height: 78, paddingTop: 8, paddingBottom: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  bottomNavItem: { flex: 1, alignItems: "center", justifyContent: "center" },
  navIconText: { color: colors.muted, fontSize: 19, lineHeight: 22 },
  navIconTextActive: { color: colors.green },
  bottomNavText: { color: colors.muted, fontSize: 10, marginTop: 3, fontWeight: "600" },
  bottomNavTextActive: { color: colors.green, fontWeight: "700" },
  navIndicator: { position: "absolute", top: -9, width: 28, height: 3, borderRadius: 2, backgroundColor: colors.green },
})
