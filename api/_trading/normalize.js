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

function formatFixed(integer, precision) {
  if (precision === 0) return integer.toString()
  const digits = integer.toString().padStart(precision + 1, "0")
  return `${digits.slice(0, -precision)}.${digits.slice(-precision)}`
}

function divideToFixed(numerator, denominator, precision) {
  if (denominator <= 0n) throw new Error("Cannot divide by a non-positive amount")
  const scaledNumerator = numerator * pow10(precision)
  let quotient = scaledNumerator / denominator
  const remainder = scaledNumerator % denominator
  if (remainder * 2n >= denominator) quotient += 1n
  return formatFixed(quotient, precision)
}

export function compareDecimalStrings(left, right) {
  const a = decimalParts(left)
  const b = decimalParts(right)
  const scale = Math.max(a.scale, b.scale)
  const aScaled = a.integer * pow10(scale - a.scale)
  const bScaled = b.integer * pow10(scale - b.scale)
  return aScaled < bScaled ? -1 : aScaled > bScaled ? 1 : 0
}

function improvementExceedsBps(challenger, incumbent, minimumBps) {
  const challengerParts = decimalParts(challenger)
  const incumbentParts = decimalParts(incumbent)
  const scale = Math.max(challengerParts.scale, incumbentParts.scale)
  const challengerScaled = challengerParts.integer * pow10(scale - challengerParts.scale)
  const incumbentScaled = incumbentParts.integer * pow10(scale - incumbentParts.scale)
  if (challengerScaled >= incumbentScaled) return false
  return (incumbentScaled - challengerScaled) * 10_000n > incumbentScaled * BigInt(minimumBps)
}

export function effectivePriceFromRaw(inputAmountRaw, scaledOutput, precision = 8) {
  const input = BigInt(inputAmountRaw)
  const output = decimalParts(scaledOutput)
  if (input <= 0n || output.integer <= 0n) throw new Error("Provider returned a non-positive quote")
  return divideToFixed(input * pow10(output.scale), 1_000_000n * output.integer, precision)
}

export function exceedsOutputDeteriorationBps(referenceOutputRaw, currentOutputRaw, maximumBps) {
  const reference = BigInt(referenceOutputRaw)
  const current = BigInt(currentOutputRaw)
  const bps = BigInt(maximumBps)
  if (reference <= 0n || current <= 0n || bps < 0n) throw new Error("Invalid output deterioration comparison")
  if (current >= reference) return false
  return (reference - current) * 10_000n > current * bps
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

export function normalizeCandidate({ stock, variant, venue, venueLabel, routeLabel, adapterKind, inputAmountRaw, outputAmountRaw, minOutputRaw, priceImpactBps, estimatedNetworkFeeUsd = null, expiresAt, executable = true, executionState = "buildable", feeBps: appliedFeeBps = getFeeBps(), providerContext = {} }) {
  const scaledOutput = scaleRawAmount(outputAmountRaw, variant.decimals, variant.multiplier, 10)
  const inputUsd = Number(inputAmountRaw) / 1_000_000
  const effectivePriceUsd = effectivePriceFromRaw(inputAmountRaw, scaledOutput)
  const feeBps = Number(appliedFeeBps)
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 10_000) throw new Error("Provider returned invalid applied fee bps")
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
    effectivePriceUsd,
    minOutputRaw: String(minOutputRaw ?? outputAmountRaw),
    priceImpactBps: Math.round(Number(priceImpactBps ?? 0)),
    estimatedNetworkFeeUsd,
    feeBps,
    estimatedKoveFeeUsd: Number(estimatedFeeUsd(inputUsd, feeBps).toFixed(6)),
    expiresAt,
    executable,
    executionState,
    providerContext,
  }
}

export function rankCandidates(candidates, maxPriceImpactBps = 200, { incumbentId = null, minimumImprovementBps = 0 } = {}) {
  const ranked = candidates
    .filter((candidate) => candidate.executable && candidate.priceImpactBps <= maxPriceImpactBps && new Date(candidate.expiresAt).getTime() > Date.now())
    .sort((a, b) => compareDecimalStrings(a.effectivePriceUsd, b.effectivePriceUsd)
      || compareDecimalStrings(b.scaledOutput, a.scaledOutput)
      || String(a.id).localeCompare(String(b.id)))
  if (!incumbentId || ranked[0]?.id === incumbentId) return ranked
  const incumbentIndex = ranked.findIndex((candidate) => candidate.id === incumbentId)
  if (incumbentIndex < 1 || improvementExceedsBps(ranked[0].effectivePriceUsd, ranked[incumbentIndex].effectivePriceUsd, minimumImprovementBps)) return ranked
  const [incumbent] = ranked.splice(incumbentIndex, 1)
  ranked.unshift(incumbent)
  return ranked
}
