import { PublicKey } from "@solana/web3.js"

export const TOKEN_PROGRAM_ID = new PublicKey("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA")
export const TOKEN_2022_PROGRAM_ID = new PublicKey("TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb")
const ASSOCIATED_TOKEN_PROGRAM_ID = new PublicKey("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL")

export function tokenProgramId(tokenProgram) {
  if (tokenProgram === "spl-token") return TOKEN_PROGRAM_ID
  if (tokenProgram === "token-2022") return TOKEN_2022_PROGRAM_ID
  throw new Error(`Unsupported token program: ${tokenProgram ?? "missing"}`)
}

export function associatedTokenAddress(mint, owner, tokenProgram = TOKEN_PROGRAM_ID) {
  const mintKey = mint instanceof PublicKey ? mint : new PublicKey(mint)
  const ownerKey = owner instanceof PublicKey ? owner : new PublicKey(owner)
  return PublicKey.findProgramAddressSync([ownerKey.toBuffer(), tokenProgram.toBuffer(), mintKey.toBuffer()], ASSOCIATED_TOKEN_PROGRAM_ID)[0].toBase58()
}
