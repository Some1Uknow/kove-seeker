import { createHmac, createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto"
import { PublicKey } from "@solana/web3.js"

const SESSION_TTL_MS = 30 * 60_000
const CHALLENGE_TTL_MS = 5 * 60_000
const challenges = globalThis.__koveAuthChallenges ?? new Map()
globalThis.__koveAuthChallenges = challenges

function secret() {
  const value = process.env.KOVE_SESSION_SECRET
  if (!value || value.length < 32) throw new Error("KOVE_SESSION_SECRET is not configured")
  return value
}

export function isPublicRelease() {
  return process.env.KOVE_PUBLIC_RELEASE === "true"
}

export function validAddress(value) {
  try { return new PublicKey(value).toBase58() === value } catch { return false }
}

export function createChallenge(walletAddress) {
  const nonce = randomBytes(24).toString("hex")
  const issuedAt = new Date().toISOString()
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString()
  const message = [
    "Kove wants you to sign in with your Solana account:",
    walletAddress,
    "",
    "Authenticate this wallet for Kove trading and portfolio data.",
    `URI: https://kove.finance`,
    `Nonce: ${nonce}`,
    `Issued At: ${issuedAt}`,
    `Expiration Time: ${expiresAt}`,
  ].join("\n")
  challenges.set(nonce, { walletAddress, message, expiresAt: Date.parse(expiresAt) })
  return { nonce, message, expiresAt }
}

function consumeChallenge(walletAddress, nonce, message) {
  const item = challenges.get(nonce)
  challenges.delete(nonce)
  if (!item || item.expiresAt <= Date.now() || item.walletAddress !== walletAddress || item.message !== message) return false
  return true
}

function publicKeyFor(address) {
  // Ed25519 SPKI prefix + raw Solana public key bytes.
  const prefix = Buffer.from("302a300506032b6570032100", "hex")
  return createPublicKey({ key: Buffer.concat([prefix, new PublicKey(address).toBytes()]), format: "der", type: "spki" })
}

export function verifyChallenge(walletAddress, nonce, message, signatureBase64) {
  if (!validAddress(walletAddress) || typeof signatureBase64 !== "string") return false
  let signature
  try { signature = Buffer.from(signatureBase64, "base64") } catch { return false }
  if (signature.length !== 64 || !consumeChallenge(walletAddress, nonce, message)) return false
  try { return verify(null, Buffer.from(message, "utf8"), publicKeyFor(walletAddress), signature) } catch { return false }
}

export function issueSession(walletAddress) {
  const expiresAt = Date.now() + SESSION_TTL_MS
  const payload = `${walletAddress}.${expiresAt}`
  const mac = createHmac("sha256", secret()).update(payload).digest("base64url")
  return `${payload}.${mac}`
}

export function sessionWallet(request) {
  const authorization = request.headers?.authorization ?? request.headers?.Authorization
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) return null
  const parts = authorization.slice(7).split(".")
  if (parts.length !== 3) return null
  const [walletAddress, rawExpiry, mac] = parts
  const expiresAt = Number(rawExpiry)
  if (!walletAddress || !Number.isFinite(expiresAt) || expiresAt <= Date.now() || !validAddress(walletAddress)) return null
  const expected = createHmac("sha256", secret()).update(`${walletAddress}.${expiresAt}`).digest("base64url")
  const actualBytes = Buffer.from(mac ?? "")
  const expectedBytes = Buffer.from(expected)
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) return null
  return walletAddress
}

export function requireWalletSession(request, response, walletAddress) {
  if (!isPublicRelease()) return true
  let sessionAddress = null
  try { sessionAddress = sessionWallet(request) } catch (error) {
    console.error("wallet session validation error", error)
  }
  if (!sessionAddress || sessionAddress !== walletAddress) {
    response.status(401).json({ error: "Wallet authentication required" })
    return false
  }
  return true
}

export function __resetAuthChallenges() {
  challenges.clear()
}
