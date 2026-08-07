export function changeTone(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "unavailable"
  if (Math.abs(value) < 0.005) return "flat"
  return value > 0 ? "up" : "down"
}

export function formatChange24h(value) {
  const tone = changeTone(value)
  if (tone === "unavailable") return "—"
  if (tone === "flat") return "0.00%"
  return `${tone === "up" ? "+" : ""}${value.toFixed(2)}%`
}

export function compareChange24h(direction, a, b) {
  const aAvailable = typeof a === "number" && Number.isFinite(a)
  const bAvailable = typeof b === "number" && Number.isFinite(b)
  if (!aAvailable && !bAvailable) return 0
  if (!aAvailable) return 1
  if (!bAvailable) return -1
  return direction === "desc" ? b - a : a - b
}
