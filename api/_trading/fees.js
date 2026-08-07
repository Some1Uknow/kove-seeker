// Single source of truth for Kove's platform fee.
//
// The fee is charged on every swap. Change KOVE_FEE_BPS (or the default below)
// in ONE place and every venue quote, order, and display updates with it.
//
//   KOVE_FEE_BPS        — platform fee in basis points (default 15 = 0.15%)
//   KOVE_FEE_RECEIVER   — Solana wallet that receives the fee. Required for
//                         venues that support protocol-level fees (Jupiter,
//                         Orca, Titan). When unset, fee params are omitted so
//                         development/DEMO flows keep working fee-free.

export const DEFAULT_FEE_BPS = 15

export function getFeeBps() {
  const raw = process.env.KOVE_FEE_BPS
  if (raw === undefined || raw === "") return DEFAULT_FEE_BPS
  const bps = Number(raw)
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    throw new Error(`KOVE_FEE_BPS must be an integer between 0 and 10000, got "${raw}"`)
  }
  return bps
}

export function getFeeReceiver() {
  const receiver = process.env.KOVE_FEE_RECEIVER
  if (!receiver || !receiver.trim()) return null
  return receiver.trim()
}

export function feeBpsToPercent(bps) {
  return `${(bps / 100).toFixed(2)}%`
}

export function estimatedFeeUsd(inputAmountUsdc, bps = getFeeBps()) {
  return Number(inputAmountUsdc) * (bps / 10_000)
}
