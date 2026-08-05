import assert from "node:assert/strict"
import test from "node:test"

import { registerVenue, venueRegistry } from "../api/_trading/venues.js"

test("venue registry lists the live venues in registration order with adapter metadata", () => {
  const venues = venueRegistry.list()
  assert.deepEqual(venues.map((venue) => venue.key), ["jupiter", "raydium", "orca"])
  for (const venue of venues) {
    assert.ok(venue.label, "venue has a label")
    assert.ok(venue.adapterKind, "venue has an adapter kind")
    assert.equal(typeof venue.quote, "function", `${venue.key} has a quote function`)
    assert.equal(typeof venue.buildOrder, "function", `${venue.key} has a buildOrder function`)
    assert.equal(typeof venue.fixtureFactor, "number", `${venue.key} has a fixture factor`)
  }
})

test("venue registry get returns the adapter by key", () => {
  assert.equal(venueRegistry.get("raydium").label, "Raydium")
  assert.equal(venueRegistry.get("jupiter").label, "Jupiter")
  assert.equal(venueRegistry.get("orca").label, "Orca")
})

test("venue registry get returns null for an unregistered venue", () => {
  assert.equal(venueRegistry.get("titan"), null)
})

test("registerVenue rejects adapters missing required fields", () => {
  assert.throws(() => registerVenue({ key: "broken", label: "Broken" }), /quote/)
  assert.throws(() => registerVenue({}), /key/)
})

test("registerVenue makes a new venue discoverable", () => {
  const venue = { key: "test-venue", label: "Test Venue", adapterKind: "direct", quote: async () => ({}), buildOrder: async () => ({}), fixtureFactor: 0.9 }
  registerVenue(venue)
  assert.equal(venueRegistry.get("test-venue"), venue)
  assert.ok(venueRegistry.list().some((item) => item.key === "test-venue"))
})
