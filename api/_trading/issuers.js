// Data-driven issuer registry.
//
// Adding a new issuer (e.g. Backed, RealVault) is a data change, not a code
// change: register a rule (or call registerIssuer at startup) and the catalog
// resolves it everywhere. Rules are evaluated in order; the first rule whose
// match conditions all pass wins.

export const ISSUER_RULES = [
  {
    key: "ondo",
    label: "Ondo",
    match: { haystackIncludes: "ondo", symbolSuffix: "on", mintSuffix: "ondo" },
  },
  {
    key: "xstocks",
    label: "xStocks",
    // A trailing X is common in unrelated products (SPCX, TSPX, SPACEX).
    // Require provider-owned xStock identity instead of inferring an issuer
    // from ticker punctuation.
    match: { haystackIncludes: "xstock" },
  },
]

export function registerIssuer(rule) {
  if (!rule?.key || !rule?.label || !rule?.match) throw new Error("An issuer rule needs key, label, and match")
  ISSUER_RULES.unshift(rule)
  return rule
}

function matchesAny(rule, haystack, symbol, name, mint) {
  const { mintEquals, mintSuffix, symbolPrefix, symbolSuffix, symbolIncludes, nameIncludes, haystackIncludes } = rule.match
  if (mintEquals !== undefined && mint === mintEquals) return true
  if (mintSuffix !== undefined && mint.endsWith(mintSuffix)) return true
  if (symbolPrefix !== undefined && symbol.startsWith(symbolPrefix)) return true
  if (symbolSuffix !== undefined && symbol.endsWith(symbolSuffix)) return true
  if (symbolIncludes !== undefined && symbol.includes(symbolIncludes)) return true
  if (nameIncludes !== undefined && name.includes(nameIncludes)) return true
  if (haystackIncludes !== undefined && haystack.includes(haystackIncludes)) return true
  return false
}

export function resolveIssuer(variant, _row = {}) {
  const symbol = String(variant.symbol ?? "").toLowerCase()
  const name = String(variant.name ?? "").toLowerCase()
  const mint = String(variant.mint ?? "").toLowerCase()
  const haystack = `${variant.issuer ?? ""} ${variant.issuerLabel ?? ""} ${variant.label ?? ""} ${variant.symbol ?? ""} ${variant.name ?? ""} ${variant.mint ?? ""}`.toLowerCase()

  for (const rule of ISSUER_RULES) {
    if (matchesAny(rule, haystack, symbol, name, mint)) return { issuer: rule.key, issuerLabel: rule.label }
  }

  const fallbackKey = variant.issuer ?? variant.label ?? "unknown"
  const fallbackLabel = variant.issuerLabel ?? variant.label ?? variant.issuer ?? "Other"
  return { issuer: String(fallbackKey).toLowerCase(), issuerLabel: String(fallbackLabel) }
}
