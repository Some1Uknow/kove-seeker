// Venue adapter registry.
//
// A venue is a place where USDC can be swapped for a tokenized-stock variant.
// Each adapter module exports an object with:
//   key            — stable identifier used across quotes/orders/fixtures
//   label          — human-readable venue name
//   adapterKind    — "meta" | "direct" | "venue_isolated"
//   fixtureFactor  — synthetic fee factor used in fixture (DEMO) quotes
//   quote(stock, variant, inputAmountRaw)   -> normalized candidate
//   buildOrder(variant, inputAmountRaw, walletAddress) -> { serializedTransactions, executionMode, providerContext }
//
// Adding a venue = drop a module in venues/ and register it here. Nothing else
// in the codebase needs to change: quotes fan out over the registry, fixture
// quotes derive from it, and order building looks venues up by key.

import { jupiterVenue } from "./venues/jupiter.js"
import { raydiumVenue } from "./venues/raydium.js"
import { orcaVenue } from "./venues/orca.js"
import { titanVenue } from "./venues/titan.js"

const registry = new Map()

export function registerVenue(adapter) {
  if (!adapter?.key || !adapter?.label) throw new Error("A venue adapter needs key and label")
  if (typeof adapter.quote !== "function") throw new Error(`Venue ${adapter.key} needs a quote function`)
  if (typeof adapter.buildOrder !== "function") throw new Error(`Venue ${adapter.key} needs a buildOrder function`)
  registry.set(adapter.key, adapter)
  return adapter
}

export const venueRegistry = {
  list() {
    return [...registry.values()]
  },
  get(key) {
    return registry.get(key) ?? null
  },
}

for (const adapter of [jupiterVenue, raydiumVenue, orcaVenue, titanVenue]) registerVenue(adapter)
