import { PublicKey } from "@solana/web3.js"
import { requireWalletSession } from "./_auth.js"
import { getCatalog } from "./_trading/catalog.js"
import { listStoredOrders } from "./_trading/store.js"

const TOKEN_PROGRAM_ID = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
const TOKEN_2022_PROGRAM_ID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"

function validAddress(value) { try { return new PublicKey(value).toBase58() === value } catch { return false } }

async function rpc(method, params) {
  if (!process.env.SOLANA_RPC_URL) throw new Error("SOLANA_RPC_URL is not configured")
  const result = await fetch(process.env.SOLANA_RPC_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }), signal: AbortSignal.timeout(8_000) })
  const body = await result.json()
  if (!result.ok || body.error) throw new Error(body.error?.message ?? "RPC request failed")
  return body.result
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store")
  if (request.method !== "GET") { response.setHeader("Allow", "GET"); return response.status(405).json({ error: "Method not allowed" }) }
  const walletAddress = String(request.query?.walletAddress ?? "")
  if (!validAddress(walletAddress)) return response.status(400).json({ error: "A valid Solana wallet is required" })
  if (!requireWalletSession(request, response, walletAddress)) return
  try {
    const [catalog, legacy, token2022, orders] = await Promise.all([
      getCatalog(),
      rpc("getTokenAccountsByOwner", [walletAddress, { programId: TOKEN_PROGRAM_ID }, { encoding: "jsonParsed", commitment: "confirmed" }]),
      rpc("getTokenAccountsByOwner", [walletAddress, { programId: TOKEN_2022_PROGRAM_ID }, { encoding: "jsonParsed", commitment: "confirmed" }]),
      listStoredOrders(walletAddress),
    ])
    const positions = new Map()
    for (const account of [...(legacy.value ?? []), ...(token2022.value ?? [])]) {
      const info = account.account?.data?.parsed?.info
      const mint = info?.mint
      const tokenAmount = info?.tokenAmount
      if (!mint || !tokenAmount || tokenAmount.amount === "0") continue
      positions.set(mint, { rawAmount: tokenAmount.amount, scaledAmount: tokenAmount.uiAmountString ?? "0" })
    }
    const holdings = []
    for (const stock of catalog.stocks) {
      const variants = stock.variants.flatMap((variant) => {
        const position = positions.get(variant.mint)
        if (!position) return []
        const completed = orders.filter((order) => order.status === "confirmed" && order.symbol === variant.symbol)
        const boughtShares = completed.reduce((sum, order) => sum + Number(order.scaledOutput), 0)
        const boughtCost = completed.reduce((sum, order) => sum + Number(order.inputAmountUsdc), 0)
        return [{ variantId: variant.id, issuerLabel: variant.issuerLabel, symbol: variant.symbol, rawAmount: position.rawAmount, scaledAmount: position.scaledAmount, valueUsd: Number(position.scaledAmount) * stock.price, averageCostUsd: boughtShares > 0 ? boughtCost / boughtShares : null }]
      })
      if (variants.length) holdings.push({ assetId: stock.assetId, ticker: stock.ticker, name: stock.name, valueUsd: variants.reduce((sum, variant) => sum + variant.valueUsd, 0), change24h: stock.change24h, variants })
    }
    return response.status(200).json({ holdings })
  } catch (error) {
    console.error("holdings error", error)
    return response.status(503).json({ error: "Holdings are temporarily unavailable" })
  }
}
