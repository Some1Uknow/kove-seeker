import { getFeeBps, estimatedFeeUsd } from "./fees.js"

function pow10(exponent) {
  return 10n ** BigInt(exponent)
}

function decimalParts(value) {
  const normalized = String(value ?? "1").trim()
  if (!/^\d+(\.\d+)?$/.test(normalized)) throw new Error(`Invalid decimal: ${normalized}`)
  const [whole = "0", fraction = ""] = normalized.split(".")
  return { integer: BigInt(`${whole}${fraction}`), scale: fraction.length }
}

export function scaleRawAmount(rawAmount, decimals, multiplier = "1", precision = 8) {
  const raw = BigInt(rawAmount)
  const multiplierParts = decimalParts(multiplier)
  const numerator = raw * multiplierParts.integer
  const denominatorScale = Number(decimals) + multiplierParts.scale
  const whole = numerator / pow10(denominatorScale)
  const remainder = numerator % pow10(denominatorScale)
  if (precision === 0) return whole.toString()
  const fraction = (remainder * pow10(precision) / pow10(denominatorScale)).toString().padStart(precision, "0").replace(/0+$/, "")
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

export function deriveMultiplier(rawAmount, decimals, uiAmount, precision = 12) {
  const raw = BigInt(rawAmount)
  if (raw <= 0n) return "1"
  const ui = decimalParts(uiAmount)
  const numerator = ui.integer * pow10(Number(decimals) + precision)
  const denominator = raw * pow10(ui.scale)
  const scaled = numerator / denominator
  const whole = scaled / pow10(precision)
  const fraction = (scaled % pow10(precision)).toString().padStart(precision, "0").replace(/0+$/, "")
  return fraction ? `${whole}.${fraction}` : whole.toString()
}

export function normalizeCandidate({ stock, variant, venue, venueLabel, routeLabel, adapterKind, inputAmountRaw, outputAmountRaw, minOutputRaw, priceImpactBps, estimatedNetworkFeeUsd = "0.0012", expiresAt, executable = true }) {
  const scaledOutput = scaleRawAmount(outputAmountRaw, variant.decimals, variant.multiplier, 10)
  const inputUsd = Number(inputAmountRaw) / 1_000_000
  const effectivePriceUsd = inputUsd / Number(scaledOutput)
  if (!Number.isFinite(effectivePriceUsd) || effectivePriceUsd <= 0) throw new Error("Provider returned a non-positive quote")
  const feeBps = getFeeBps()
  return {
    id: `${variant.id}:${venue}`,
    assetId: stock.assetId,
    variantId: variant.id,
    issuer: variant.issuer,
    issuerLabel: variant.issuerLabel,
    symbol: variant.symbol,
    outputMint: variant.mint,
    venue,
    venueLabel,
    routeLabel,
    adapterKind,
    inputAmountRaw: String(inputAmountRaw),
    outputAmountRaw: String(outputAmountRaw),
    scaledOutput,
    effectivePriceUsd: effectivePriceUsd.toFixed(8),
    minOutputRaw: String(minOutputRaw ?? outputAmountRaw),
    priceImpactBps: Math.round(Number(priceImpactBps ?? 0)),
    estimatedNetworkFeeUsd,
    feeBps,
    estimatedKoveFeeUsd: Number(estimatedFeeUsd(inputUsd, feeBps).toFixed(6)),
    expiresAt,
    executable,
  }
}

export function rankCandidates(candidates, maxPriceImpactBps = 200) {
  return candidates
    .filter((candidate) => candidate.executable && candidate.priceImpactBps <= maxPriceImpactBps && new Date(candidate.expiresAt).getTime() > Date.now())
    .sort((a, b) => Number(a.effectivePriceUsd) - Number(b.effectivePriceUsd) || Number(b.scaledOutput) - Number(a.scaledOutput))
}
