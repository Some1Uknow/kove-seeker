export function chartSelectionFromLocalX(localX, width, pad, pointCount) {
  const safeCount = Math.max(1, pointCount)
  const usableWidth = Math.max(1, width - pad * 2)
  const x = Math.max(pad, Math.min(width - pad, localX))
  const position = ((x - pad) / usableWidth) * (safeCount - 1)
  return { index: Math.round(position), position, x }
}

export function chartSelectionFromPageX(pageX, chartLeft, width, pad, pointCount) {
  return chartSelectionFromLocalX(pageX - chartLeft, width, pad, pointCount)
}

export function interpolateChartY(coords, position) {
  if (!coords.length) return 0
  const lowerIndex = Math.max(0, Math.min(coords.length - 1, Math.floor(position)))
  const upperIndex = Math.max(0, Math.min(coords.length - 1, Math.ceil(position)))
  const lower = coords[lowerIndex]
  const upper = coords[upperIndex]
  if (!lower || !upper || lowerIndex === upperIndex) return lower?.y ?? upper?.y ?? 0
  const progress = position - lowerIndex
  return lower.y + (upper.y - lower.y) * progress
}
