export type ChangeTone = "up" | "down" | "flat" | "unavailable"
export function changeTone(value: number | null | undefined): ChangeTone
export function formatChange24h(value: number | null | undefined): string
export function compareChange24h(direction: "asc" | "desc", a: number | null | undefined, b: number | null | undefined): number
