// Titan Exchange venue adapter.
//
// Two capabilities, two credential states:
//
// 1. Reference prices — PUBLIC, no key needed.
//    POST https://titan.exchange/api/prices with {"addresses": [...]} and the
//    Origin header their frontend sends. Verified live (2026-08-05): returns
//    real mainnet USD prices keyed by mint.
//
// 2. Swap quotes + order building — AUTH-GATED. Titan's quote stream lives at
//    wss://api.titan.exchange/api/v1/ws (Apollo protocol) and returns 401
//    without an API token. Tokens are issued by Titan directly (partner
//    access; the Triton-hosted Titan Swap API is an alternative — contact
//    info@titandex.io). Until a token is provisioned the adapter is honest
//    about it: quotes reject with a clear message and the venue stays
//    functional in fixture (DEMO) mode, where it appears as a normal route.

export const TITAN_PRICES_URL = "https://titan.exchange/api/prices"
export const TITAN_QUOTE_WS_URL = "wss://api.titan.exchange/api/v1/ws"

export async function getTitanPrices(addresses, { fetchImpl = fetch } = {}) {
  if (!Array.isArray(addresses) || addresses.length === 0) throw new Error("Titan prices need at least one mint address")
  const response = await fetchImpl(TITAN_PRICES_URL, {
    method: "POST",
    headers: { "Origin": "https://titan.exchange", "Content-Type": "application/json" },
    body: JSON.stringify({ addresses }),
    signal: AbortSignal.timeout(6_000),
  })
  if (!response.ok) throw new Error(`Titan prices returned ${response.status}`)
  const body = await response.json()
  const prices = {}
  for (const address of addresses) {
    const price = body[address]
    if (typeof price !== "number" || !Number.isFinite(price)) throw new Error(`Titan did not return a price for ${address}`)
    prices[address] = price
  }
  return prices
}

export const titanVenue = {
  key: "titan",
  label: "Titan",
  adapterKind: "meta",
  fixtureFactor: 0.9991,
  orderCapable: false,

  async quote(_stock, _variant, _inputAmountRaw) {
    if (!process.env.TITAN_API_KEY) throw new Error("TITAN_API_KEY is not configured")
    throw new Error(`Titan swap quoting requires the Apollo WebSocket endpoint (${TITAN_QUOTE_WS_URL}); integration is pending an API token`)
  },

  async buildOrder() {
    throw new Error("Titan order building requires a TITAN_API_KEY and the Apollo WebSocket API")
  },
}
