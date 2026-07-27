import { createContext, useContext } from "react"

export type WalletContextValue = {
  address: string | null
  connecting: boolean
  connect: () => Promise<string>
  disconnect: () => Promise<void>
  signTransactions: (base64Transactions: string[]) => Promise<string[]>
}

export const WalletContext = createContext<WalletContextValue | null>(null)

export function useKoveWallet() {
  const value = useContext(WalletContext)
  if (!value) throw new Error("useKoveWallet must be used inside WalletProvider")
  return value
}
