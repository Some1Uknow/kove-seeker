import { executeJupiter } from "./_trading/providers.js"
import { isPublicRelease, requireWalletSession, sessionWallet } from "./_auth.js"
import { rateLimit } from "./_trading/rate-limit.js"
import { getStoredOrder, transactionMessageHash, updateStoredOrder } from "./_trading/store.js"

async function rpc(method, params) {
  const endpoint = process.env.SOLANA_RPC_URL
  if (!endpoint) throw new Error("SOLANA_RPC_URL is not configured")
  const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }), signal: AbortSignal.timeout(20_000) })
  const body = await response.json()
  if (!response.ok || body.error) throw new Error(body.error?.message ?? `RPC ${method} failed`)
  return body.result
}

async function sendDirect(transactions) {
  let lastSignature = null
  for (const encoded of transactions) {
    lastSignature = await rpc("sendTransaction", [encoded, { encoding: "base64", skipPreflight: false, preflightCommitment: "confirmed", maxRetries: 3 }])
    let confirmed = false
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const status = await rpc("getSignatureStatuses", [[lastSignature], { searchTransactionHistory: true }])
      const value = status?.value?.[0]
      if (value?.err) throw new Error(`Transaction failed: ${JSON.stringify(value.err)}`)
      if (value?.confirmationStatus === "confirmed" || value?.confirmationStatus === "finalized") {
        confirmed = true
        break
      }
      await new Promise((resolve) => setTimeout(resolve, 750))
    }
    if (!confirmed) throw new Error(`Transaction confirmation timed out: ${lastSignature}`)
  }
  return lastSignature
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store")
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST")
    return response.status(405).json({ error: "Method not allowed" })
  }
  if (!rateLimit(request, { limit: 5, windowMs: 60_000 })) return response.status(429).json({ error: "Too many requests. Slow down." })
  let sessionAddress = null
  if (isPublicRelease()) {
    try { sessionAddress = sessionWallet(request) } catch (error) { console.error("order submit session error", error) }
    if (!sessionAddress) return response.status(401).json({ error: "Wallet authentication required" })
  }
  const orderId = String(request.body?.orderId ?? "")
  const signedTransactions = Array.isArray(request.body?.signedTransactions) ? request.body.signedTransactions : []
  const order = await getStoredOrder(orderId)
  if (!order) return response.status(404).json({ error: "Order not found" })
  if (sessionAddress && order.walletAddress !== sessionAddress) return response.status(404).json({ error: "Order not found" })
  if (!requireWalletSession(request, response, order.walletAddress)) return
  if (order.status !== "awaiting_signature") return response.status(409).json({ error: `Order is already ${order.status}` })
  const expectedHashes = order.buildContext?.messageHashes ?? []
  let hashesMatch = signedTransactions.length === expectedHashes.length
  if (hashesMatch) {
    try { hashesMatch = signedTransactions.every((transaction, index) => transactionMessageHash(transaction) === expectedHashes[index]) } catch { hashesMatch = false }
  }
  if (!hashesMatch) return response.status(400).json({ error: "Signed transaction does not match the reviewed order" })
  await updateStoredOrder(orderId, "submitted")
  try {
    let signature
    if (order.buildContext.executionMode === "jupiter_execute") {
      const result = await executeJupiter(signedTransactions[0], order.buildContext)
      if (result.status !== "Success") throw new Error(result.error ?? `Jupiter execution failed (${result.code})`)
      signature = result.signature
    } else {
      signature = await sendDirect(signedTransactions)
    }
    return response.status(200).json({ order: await updateStoredOrder(orderId, "confirmed", { signature }) })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Transaction failed"
    console.error("order submit error", error)
    await updateStoredOrder(orderId, "failed", { errorMessage: message })
    return response.status(502).json({ error: "The transaction could not be confirmed — check your profile before retrying" })
  }
}
