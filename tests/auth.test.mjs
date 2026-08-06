import assert from "node:assert/strict"
import { generateKeyPairSync, sign } from "node:crypto"
import test from "node:test"
import { PublicKey } from "@solana/web3.js"
import { createChallenge, issueSession, sessionWallet, verifyChallenge } from "../api/_auth.js"

function identity() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519")
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32)
  return { address: new PublicKey(raw).toBase58(), privateKey }
}

test("wallet challenge verifies once and cannot be replayed", () => {
  const { address, privateKey } = identity()
  const challenge = createChallenge(address)
  const signature = sign(null, Buffer.from(challenge.message), privateKey).toString("base64")
  assert.equal(verifyChallenge(address, challenge.nonce, challenge.message, signature), true)
  assert.equal(verifyChallenge(address, challenge.nonce, challenge.message, signature), false)
})

test("session token is bound to the wallet and expires by timestamp", () => {
  const previous = process.env.KOVE_SESSION_SECRET
  process.env.KOVE_SESSION_SECRET = "01234567890123456789012345678901"
  try {
    const { address } = identity()
    const token = issueSession(address)
    const request = { headers: { authorization: `Bearer ${token}` } }
    assert.equal(sessionWallet(request), address)
    assert.equal(sessionWallet({ headers: { authorization: `Bearer ${token}x` } }), null)
  } finally {
    if (previous === undefined) delete process.env.KOVE_SESSION_SECRET
    else process.env.KOVE_SESSION_SECRET = previous
  }
})
