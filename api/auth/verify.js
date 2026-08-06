import { issueSession, validAddress, verifyChallenge } from "../_auth.js"
import { rateLimit } from "../_trading/rate-limit.js"

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store")
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST")
    return response.status(405).json({ error: "Method not allowed" })
  }
  if (!rateLimit(request, { limit: 10, windowMs: 60_000 })) return response.status(429).json({ error: "Too many requests. Slow down." })
  const walletAddress = String(request.body?.walletAddress ?? "")
  const nonce = String(request.body?.nonce ?? "")
  const message = String(request.body?.message ?? "")
  const signature = String(request.body?.signature ?? "")
  if (!validAddress(walletAddress) || !nonce || !message || !signature) return response.status(400).json({ error: "Incomplete wallet authentication" })
  if (!verifyChallenge(walletAddress, nonce, message, signature)) return response.status(401).json({ error: "Wallet signature could not be verified" })
  try {
    return response.status(200).json({ sessionToken: issueSession(walletAddress), expiresInSeconds: 1800 })
  } catch (error) {
    console.error("auth verify error", error)
    return response.status(503).json({ error: "Wallet authentication is temporarily unavailable" })
  }
}
