import AsyncStorage from "@react-native-async-storage/async-storage"
import * as SecureStore from "expo-secure-store"
import { PublicKey, VersionedTransaction } from "@solana/web3.js"
import { Buffer } from "buffer"
import { useCallback, useEffect, useMemo, useState } from "react"
import { getApiConfig, getAuthChallenge, setSessionToken, verifyAuth } from "./api"
import { WalletContext } from "./wallet"

const identity = { name: "Kove", uri: "https://kove.finance", icon: "favicon.png" }
const AUTH_TOKEN_KEY = "kove_mwa_auth"
const SESSION_TOKEN_KEY = "kove_api_session"
const expoGoPreview = process.env.EXPO_PUBLIC_EXPO_GO === "true"
type MwaTransact = typeof import("@solana-mobile/mobile-wallet-adapter-protocol-web3js")["transact"]
let mwaTransact: Promise<MwaTransact> | null = null

async function loadMwaTransact() {
  if (expoGoPreview) throw new Error("Wallet connection requires the Kove development build; Expo Go is preview-only")
  mwaTransact ??= import("@solana-mobile/mobile-wallet-adapter-protocol-web3js").then(({ transact }) => transact)
  return mwaTransact
}

function normalizeAddress(account: { address: string; publicKey?: PublicKey }) {
  if (account.publicKey) return account.publicKey.toBase58()
  try {
    return new PublicKey(Buffer.from(account.address, "base64")).toBase58()
  } catch {
    return account.address
  }
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null)
  const [authToken, setAuthToken] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)

  useEffect(() => {
    // Address stays in AsyncStorage (public info); the MWA auth token lives in
    // SecureStore (keychain/keystore) and is excluded from Android backups.
    Promise.all([AsyncStorage.getItem("kove_wallet_address"), SecureStore.getItemAsync(AUTH_TOKEN_KEY), SecureStore.getItemAsync(SESSION_TOKEN_KEY)])
      .then(([savedAddress, token, session]) => {
        setAddress(savedAddress)
        setAuthToken(token)
        setSessionToken(session)
      })
      .catch(() => {})
  }, [])

  const connect = useCallback(async () => {
    setConnecting(true)
    try {
      const transact = await loadMwaTransact()
      const result = await transact(async (wallet) => {
        const authorized = await wallet.authorize({ chain: "solana:mainnet", identity })
        const nextAddress = normalizeAddress(authorized.accounts[0] as { address: string; publicKey?: PublicKey })
        const challenge = await getAuthChallenge(nextAddress)
        const signed = await wallet.signMessages({ addresses: [nextAddress], payloads: [new Uint8Array(Buffer.from(challenge.message, "utf8"))] })
        return { authorized, nextAddress, challenge, signature: Buffer.from(signed[0]!).toString("base64") }
      })
      const nextAddress = result.nextAddress
      await AsyncStorage.setItem("kove_wallet_address", nextAddress).catch(() => {})
      await SecureStore.setItemAsync(AUTH_TOKEN_KEY, result.authorized.auth_token).catch(() => {})
      let session = ""
      try {
        session = (await verifyAuth(nextAddress, result.challenge.nonce, result.challenge.message, result.signature)).sessionToken
      } catch (error) {
        // Local development servers may not have a session secret yet. Public
        // release builds fail closed at the API boundary.
        if (!__DEV__ || !getApiConfig().isLocal) throw error
      }
      if (session) {
        await SecureStore.setItemAsync(SESSION_TOKEN_KEY, session).catch(() => {})
        setSessionToken(session)
      }
      setAddress(nextAddress)
      setAuthToken(result.authorized.auth_token)
      return nextAddress
    } finally {
      setConnecting(false)
    }
  }, [])

  const disconnect = useCallback(async () => {
    await AsyncStorage.multiRemove(["kove_wallet_address"]).catch(() => {})
    await Promise.all([SecureStore.deleteItemAsync(AUTH_TOKEN_KEY), SecureStore.deleteItemAsync(SESSION_TOKEN_KEY)]).catch(() => {})
    setSessionToken(null)
    setAddress(null)
    setAuthToken(null)
  }, [])

  const signTransactions = useCallback(async (base64Transactions: string[]) => {
    const transact = await loadMwaTransact()
    const signing = transact(async (wallet) => {
      if (authToken) await wallet.reauthorize({ identity, auth_token: authToken })
      else await wallet.authorize({ chain: "solana:mainnet", identity })
      const transactions = base64Transactions.map((encoded) => VersionedTransaction.deserialize(Buffer.from(encoded, "base64")))
      const signed = await wallet.signTransactions({ transactions })
      return signed.map((transaction) => Buffer.from(transaction.serialize()).toString("base64"))
    })
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Wallet signing timed out")), 120_000))
    return Promise.race([signing, timeout])
  }, [authToken])

  const value = useMemo(() => ({ address, connecting, connect, disconnect, signTransactions }), [address, connect, connecting, disconnect, signTransactions])
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}
