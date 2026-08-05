import AsyncStorage from "@react-native-async-storage/async-storage"
import * as SecureStore from "expo-secure-store"
import { transact } from "@solana-mobile/mobile-wallet-adapter-protocol-web3js"
import { PublicKey, VersionedTransaction } from "@solana/web3.js"
import { Buffer } from "buffer"
import { useCallback, useEffect, useMemo, useState } from "react"
import { WalletContext } from "./wallet"

const identity = { name: "Kove", uri: "https://kove.finance", icon: "favicon.png" }
const AUTH_TOKEN_KEY = "kove_mwa_auth"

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
    Promise.all([AsyncStorage.getItem("kove_wallet_address"), SecureStore.getItemAsync(AUTH_TOKEN_KEY)])
      .then(([savedAddress, token]) => {
        setAddress(savedAddress)
        setAuthToken(token)
      })
      .catch(() => {})
  }, [])

  const connect = useCallback(async () => {
    setConnecting(true)
    try {
      const result = await transact(async (wallet) => wallet.authorize({ chain: "solana:mainnet", identity }))
      const nextAddress = normalizeAddress(result.accounts[0] as { address: string; publicKey?: PublicKey })
      await AsyncStorage.setItem("kove_wallet_address", nextAddress).catch(() => {})
      await SecureStore.setItemAsync(AUTH_TOKEN_KEY, result.auth_token).catch(() => {})
      setAddress(nextAddress)
      setAuthToken(result.auth_token)
      return nextAddress
    } finally {
      setConnecting(false)
    }
  }, [])

  const disconnect = useCallback(async () => {
    await AsyncStorage.multiRemove(["kove_wallet_address"]).catch(() => {})
    await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY).catch(() => {})
    setAddress(null)
    setAuthToken(null)
  }, [])

  const signTransactions = useCallback(async (base64Transactions: string[]) => {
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
