import { createChallenge, validAddress } from "../_auth.js"
import { rateLimit } from "../_trading/rate-limit.js"

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store")
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET")
    return response.status(405).json({ error: "Method not allowed" })
  }
  if (!rateLimit(request, { limit: 10, windowMs: 60_000 })) return response.status(429).json({ error: "Too many requests. Slow down." })
  const walletAddress = String(request.query?.walletAddress ?? "")
  if (!validAddress(walletAddress)) return response.status(400).json({ error: "A valid Solana wallet is required" })
  try {
    return response.status(200).json(createChallenge(walletAddress))
  } catch (error) {
    console.error("auth challenge error", error)
    return response.status(503).json({ error: "Wallet authentication is temporarily unavailable" })
  }
}
