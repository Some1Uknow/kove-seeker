export type ChartSelection = { index: number; position: number; x: number }
export type ChartCoord = { x: number; y: number }

export function chartSelectionFromLocalX(localX: number, width: number, pad: number, pointCount: number): ChartSelection
export function chartSelectionFromPageX(pageX: number, chartLeft: number, width: number, pad: number, pointCount: number): ChartSelection
export function interpolateChartY(coords: ChartCoord[], position: number): number
