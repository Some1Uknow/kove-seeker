function integerString(value, field) {
  const normalized = String(value ?? "")
  if (!/^\d+$/.test(normalized) || BigInt(normalized) <= 0n) throw new Error(`Provider returned invalid ${field}`)
  return normalized
}

export function validateExactInQuote(body, expected, fields = {}) {
  const inputMint = body?.[fields.inputMint ?? "inputMint"]
  const outputMint = body?.[fields.outputMint ?? "outputMint"]
  const inputAmount = integerString(body?.[fields.inputAmount ?? "inAmount"], fields.inputAmount ?? "inAmount")
  const outputAmount = integerString(body?.[fields.outputAmount ?? "outAmount"], fields.outputAmount ?? "outAmount")
  const minimumOutput = integerString(body?.[fields.minimumOutput ?? "otherAmountThreshold"] ?? outputAmount, fields.minimumOutput ?? "otherAmountThreshold")
  if (inputMint !== expected.inputMint || outputMint !== expected.outputMint) throw new Error("Provider quote mint mismatch")
  if (inputAmount !== String(expected.inputAmount)) throw new Error("Provider quote input amount mismatch")
  if (BigInt(minimumOutput) > BigInt(outputAmount)) throw new Error("Provider minimum output exceeds quoted output")
  return { inputAmount, outputAmount, minimumOutput }
}

export function fractionalImpactToBps(value, field = "priceImpactPct") {
  const impact = Number(value)
  if (!Number.isFinite(impact)) throw new Error(`Provider returned invalid ${field}`)
  return Math.abs(impact) * 10_000
}

export function percentImpactToBps(value, field = "priceImpact") {
  const impact = Number(value)
  if (!Number.isFinite(impact)) throw new Error(`Provider returned invalid ${field}`)
  return Math.abs(impact) * 100
}

export function raydiumImpactToBps(value) {
  return percentImpactToBps(value, "Raydium priceImpactPct")
}
