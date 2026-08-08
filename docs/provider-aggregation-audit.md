# Provider aggregation audit: Raydium, Orca/Whirlpool, and Jupiter

Date: 2026-08-08

Scope: `api/_trading/providers.js`, `api/_trading/venues/{raydium,orca,jupiter}.js`, `api/_trading/{catalog,normalize,fees}.js`, `api/quotes.js`, and the live-order path in `api/orders.js`.

This is a contract audit against current first-party documentation. It does not modify implementation code. “P0” means the issue can directly cause disappearing routes, incorrect execution or fee disclosure, or an unsafe quote to pass a guard.

## Remediation verification

The implementation was hardened after this audit. A live header probe on 2026-08-08 showed the configured Jupiter key returning a 10-request fixed window (`x-ratelimit-remaining: 9` after one request, with `x-ratelimit-reset` ten seconds ahead), not ten requests per second. The shared scheduler now defaults to one sustained request per second, coordinates both Jupiter and Whirlpool-via-Metis calls within the provider window, adapts downward from live window headers, respects reset/retry headers, coalesces identical calls, caches successful quote bodies for five seconds without extending their original expiry, and negatively caches deterministic pair-specific Whirlpool no-route results.

The final live Apple acceptance run produced 10/10 complete refreshes, zero transient provider failures, and one stable candidate set: Jupiter AAPLx, Raydium AAPLx, and Jupiter AAPLon. The absent Orca rows were classified as legitimate no-route/unsupported-token results, not provider outages. The first uncached comparison took 5.625 seconds under the configured free-tier window; the following nine bounded-cache refreshes took 0–3 milliseconds.

The remediation also made partial comparisons fail closed, corrected provider-specific fee contracts, required Token-2022-compatible Whirlpool instructions, validated exact quote identity and current price-impact fields, bound the transaction build to its actual output, verified mint ownership/decimals on-chain, and replaced floating-point ranking/deterioration checks with exact arithmetic. Contract/regression verification after the change: 103 tests, mobile TypeScript check, production web build, and lint all pass (lint retains four unrelated pre-existing warnings).

## Executive finding

The refresh behavior is consistent with deterministic upstream overload, not random price movement. For an asset with two issuer variants, `quoteStock` fans out to three venue adapters, and both the `jupiter` and `orca` adapters call `api.jup.ag`. That is four concurrent Jupiter requests in one refresh. Jupiter documents 0.5 RPS for keyless access and 1 RPS for a Free API key; the code has no provider-aware limiter, retry, `Retry-After` handling, request coalescing, or short quote cache.[6] Raydium has a separate 120 quote/min/IP limit and documents HTTP 429 plus `Retry-After`, which the adapter also discards.[10]

Consequently, “Raydium only → all venues → Raydium only” is an expected failure pattern: Raydium is an independent endpoint, while the Jupiter and Orca-labelled rows fail together or recover together. The current `orca` integration is not a first-party Orca client: it is Jupiter Metis V1 constrained with `dexes=Whirlpool`. That is a valid way to isolate Whirlpool liquidity because Jupiter says `dexes` restricts the route to the indicated DEX, but it is one Jupiter API failure domain and should not be represented operationally as an independent provider.[4]

## What is actually integrated

| UI/adapter name | Actual upstream | Contract in use | Independence |
|---|---|---|---|
| Raydium | Raydium Transaction/Trade API | `GET /compute/swap-base-in`, then `POST /transaction/swap-base-in` | Independent HTTP/provider domain |
| Orca | Jupiter Metis V1 | `GET /swap/v1/quote?dexes=Whirlpool`, then `POST /swap/v1/swap` | Same API key, quota, host, and failure domain as Jupiter |
| Jupiter, keyed | Jupiter Swap V2 Meta-Aggregator | `GET /swap/v2/order`, then `POST /swap/v2/execute` | Meta-router; can select Metis, JupiterZ, Dflow, or OKX, and Metis itself can route through Raydium or Whirlpool.[1][3] |
| Jupiter, keyless | Jupiter Metis V1 | `GET /swap/v1/quote`, then `POST /swap/v1/swap` | Same Metis engine as the Orca-labelled adapter |

This distinction matters for UI truthfulness, telemetry, quota design, and fallback logic. `sourcesChecked: ["jupiter", "raydium", "orca"]` currently means three adapter labels, not three independent providers. It can also compare a direct Raydium quote with a Jupiter quote whose `routePlan` uses Raydium liquidity, while hiding that underlying route.

## P0 findings

### P0-1 — Every refresh exceeds the normal Jupiter budget

`providers.js:85-90` starts all issuer-by-adapter calls concurrently. With two Apple variants, `jupiter.js:31`/`:39` and `orca.js:28` generate four concurrent calls to `api.jup.ag`. The application-side allowance of 10 refreshes per 10 seconds (`api/quotes.js:15`) can therefore generate approximately 40 Jupiter requests in that period for one client, before other users or serverless instances are counted. Jupiter’s documented limits are 0.5 RPS keyless and 1 RPS on the Free keyed tier.[6]

There is no bounded concurrency, token bucket, single-flight by `(mint, amount, contract)`, small stale-while-revalidate cache, exponential backoff, jitter, or handling of response status/headers. A rejected attempt is simply removed from `candidates`, so transient transport health changes the visible route set and winner on every refresh.

Required correction:

- Require a production API key and size the Jupiter plan for the actual fan-out, or reduce fan-out to fit the plan.
- Put all Jupiter traffic, including the Orca venue-isolated adapter, behind one shared quota scheduler.
- Coalesce identical in-flight requests and apply a very short cache keyed by full quote contract.
- Respect 429 and `Retry-After`; use bounded exponential backoff with jitter only inside a total quote deadline.
- Preserve the last known complete comparison briefly and label it stale/degraded instead of replacing it with a partial winner.
- Emit per-upstream status, latency, HTTP status, Jupiter error code, attempt count, and cache/coalescing outcome.

### P0-2 — Fee parameters do not match either Jupiter contract

`orca.js:14-18` sends `feeBps` and `feeReceiver` to Metis V1. `jupiter.js:14-18` sends `feeBps`, `feeReceiver`, and `feeMint` to both V1 and V2. Those are not the documented integration parameters.

- Metis V1 requires `platformFeeBps` on `/quote` and an already initialized `feeAccount` token account in the `/swap` body. The fee account mint must be one side of the pair; Token-2022 fee collection requires `instructionVersion=V2`.[5]
- Swap V2 integrator fees require `referralAccount` plus `referralFee`; the documented fee range is 50–255 bps, and Jupiter chooses `feeMint`.[3] Kove’s default 15 bps therefore cannot be passed as a V2 referral fee.
- Swap V2 also charges a Jupiter platform fee included in its quote. Its top-level `feeBps` is the total charged rate, not an integrator-controlled request parameter.[3]

Meanwhile `normalize.js:43-64` always reports Kove’s configured fee and estimated USD fee even when no valid provider fee was requested or collected. This is a material quote/execution/disclosure mismatch. It also makes net-output comparison inconsistent across venues.

Required correction: define a provider-specific fee contract and fail closed when it cannot be honored. A displayed fee must be reconciled to the provider quote response and then to the built/executed transaction. Do not silently show 15 bps while the transaction collects zero, Jupiter’s own fee, or Raydium’s documented 1% referral mode.

### P0-3 — Token-2022 routes use a V1 instruction default that Orca says cannot work

Both Metis V1 adapters omit `instructionVersion`, so the documented default is `V1` (`orca.js:27`, `jupiter.js:28/39/56`). Jupiter documents `instructionVersion=V2` as required for collecting fees in Token-2022 tokens.[5] More fundamentally, Orca documents that Whirlpool V1 swap instructions do not work for pools containing Token-2022 tokens, while V2 handles all Token/Token-2022 pair combinations.[13]

Most stock variants are treated as Token-2022 in this repository. Therefore a quote can be displayed and ranked but fail at transaction construction or execution. Every Metis request involving a Token-2022 side must explicitly request the compatible instruction version, and tests must decode the returned instruction/program/accounts rather than only check for a base64 string.

### P0-4 — Swap V2’s deprecated price-impact field can fail open to zero

`jupiter.js:35` reads `body.priceImpactPct`, defaults missing data to zero, multiplies by 10,000, and then uses the result for the 2% safety filter. Swap V2 marks `priceImpactPct` deprecated and defines the current `priceImpact` field in percentage points (for example, `-0.1` means `-0.1%`).[2] When Jupiter removes the deprecated field, every keyed V2 route will be treated as zero impact and bypass the high-impact rejection.

Required correction: validate the current `priceImpact` field, convert percentage points to bps explicitly, define the sign/absolute-value policy, reject non-finite or missing values, and only retain the old field as a monitored compatibility fallback during migration.

### P0-5 — The transaction is built from a different quote than the one approved

The API stores only normalized numbers, not the provider’s opaque quote/order response. During order creation, `orders.js:80` requests a fresh quote and checks deterioration against the displayed candidate. Then every builder requests yet another quote/order (`raydium.js:46-51`, `orca.js:37-41`, `jupiter.js:49-59`). The actual built transaction is never compared with the approved snapshot or the immediately preceding “fresh” check.

This breaks the provider contracts’ intended threading:

- Raydium says to pass the compute response to the transaction endpoint and documents an approximately 30-second quote lifetime.[10]
- Jupiter V1 defines its quote response as the input to `/swap`.[4]
- Jupiter V2 `/order` returns the assembled transaction and request ID as one atomic response; aggregator routes expire at `lastValidBlockHeight`, while RFQ routes use `expireAt`.[2][3]

The current hard-coded `now + 10s` expiry is not derived from `lastValidBlockHeight`, `expireAt`, request start time, or the Raydium quote handle. The fix is to persist an encrypted/server-side provider context (or regenerate once atomically at final approval), validate its exact input/output mints and amounts, and compare the actual build response before returning anything for signature. Never re-quote invisibly after the deterioration guard.

### P0-6 — “Executable” Jupiter V2 candidates are price-only responses

The keyed quote path calls `/swap/v2/order` without `taker` (`jupiter.js:28-35`). Jupiter explicitly says that without `taker` the response contains a quote but no transaction; with `taker`, `transaction` can still be an empty string when pricing succeeds but construction fails, with `router + errorCode` describing why.[2][3] The adapter nevertheless normalizes every price-only response with `executable: true`.

Required correction: distinguish `price_available`, `buildable`, and `executable` states. A wallet-less V2 result is not proof of buildability. When a wallet is available, validate `transaction`, `requestId`, router-specific `errorCode`, hard expiry, exact mints, and exact amount before marking it executable.

### P0-7 — Catalog defaults unknown token programs to Token-2022

`catalog.js` assigns `token-2022` unless the upstream value is exactly `spl-token`. Missing, renamed, or malformed metadata therefore selects the Token-2022 program, triggers multiplier resolution, and derives a different ATA in the Raydium builder. Solana’s account model has two token programs, and token/mint accounts are owned by the applicable program; this identity is an on-chain fact, not a safe default.[14]

Required correction: make token program explicit and verified from the mint account owner; reject unknown ownership. Also validate decimals from the mint. Catalog metadata may be a hint/cache, never authority for transaction account derivation.

## Provider-by-provider contract review

### Raydium

What is correct:

- `swap-base-in`, USDC input, raw integer amount, 50 bps slippage, and V0 transaction version match the documented request contract.[9]
- The quote checks the Raydium logical envelope (`success` and `data`).
- The transaction builder preserves multiple serialized transactions and returns them in order, matching Raydium’s documented setup-transaction behavior.[10]
- The fixed 10-second local lifetime is conservative relative to Raydium’s documented approximately 30-second quote lifetime, but it is not a substitute for preserving the actual quote handle.[10]

Defects and hardening gaps:

- `fetchJson` treats any HTTP 200 as success. Raydium documents logical failures as HTTP 200 with `success:false`; the build response is never checked for `success` before parsing.[9][10]
- Error extraction ignores Raydium’s `msg`, so an HTTP error body using the standard envelope loses its provider error code. The quote path sees `msg`, the transport helper does not.
- 429 `Retry-After` is discarded, and there is no backoff even though Raydium documents both.[10]
- The code does not validate echoed `inputMint`, `outputMint`, `inputAmount`, `slippageBps`, `swapType`, positive integer outputs, `otherAmountThreshold <= outputAmount`, or a nonempty `routePlan` before ranking.
- The endpoint documentation shows `priceImpactPct` but does not explicitly state its unit in the field description. The adapter assumes percentage points and multiplies by 100. Keep that conversion behind a contract test against a known pool/size and reject implausible values instead of silently coercing.[10]
- The current Raydium documentation is internally inconsistent on referral setup: the Route V2 overview lists `referrerBps` at compute plus `referrerWallet` at build, while the Trade API guide describes a `referrer` query parameter with a fixed 1% cut.[9][10] The adapter only supplies `referrerWallet` during build, does not include a fee in the quote, and still displays Kove’s 15 bps. Treat Raydium fee collection as blocked until the live/OpenAPI contract is verified end-to-end.
- Priority fee is hard-coded to `200000` micro-lamports/CU. Raydium recommends adaptive tuning from recent prioritization fees; at minimum cap and observe this value.[10]

### Orca / Whirlpool

What is correct:

- `amount` is the USDC atomic input, `slippageBps=50` is 0.5%, and ExactIn semantics put the slippage threshold on output.[4][12]
- `dexes=Whirlpool` is a Jupiter venue allowlist; Jupiter says an indicated DEX is the only DEX used, and its current market listing names `Whirlpool` as a supported market type.[4][8]
- Jupiter’s fractional `priceImpactPct` conversion to bps is correct for Metis V1 while that field is present.[4]

Defects and hardening gaps:

- This is not an Orca SDK/API integration. Orca’s recommended high-level SDKs prepare liquidity data, token accounts, quotes, slippage, and swap instructions directly against the Whirlpool program.[11][12] The adapter must be named/observed as “Whirlpool via Jupiter Metis,” and it must share Jupiter’s limiter and health state.
- The Token-2022 V2-instruction defect and invalid Jupiter V1 fee parameters described above affect this adapter directly.[5][13]
- The response is not checked for exact mints/amount, `swapMode=ExactIn`, a nonempty route, or that every route-plan hop label/program is Whirlpool. The allowlist request should be verified in the response before labelling it Orca.
- Official no-route errors include `NO_ROUTES_FOUND`, `COULD_NOT_FIND_ANY_ROUTE`, `TOKEN_NOT_TRADABLE`, and `ROUTE_PLAN_DOES_NOT_CONSUME_ALL_THE_AMOUNT`.[7] `providerFailure` does not match the underscore forms, so it reports expected no-liquidity states as generic provider errors.
- Orca TokenExtensions have supported and conditionally supported extension sets, and some mints are rejected; a generic `tokenProgram=token-2022` flag is insufficient to claim venue support.[13]

### Jupiter

What is correct:

- Both V1 and V2 use raw atomic `amount`; V1’s `outAmount` is net of AMM/platform fees but before slippage, and `otherAmountThreshold` is the minimum after slippage.[4]
- Omitting V2 `taker` for a price preview is allowed, provided it is not called executable.[2]
- Passing `requestId` and optional `lastValidBlockHeight` to `/execute` matches the V2 contract.[3]
- V1 `dynamicComputeUnitLimit: true` is recommended for normal flows.[4]

Defects and hardening gaps:

- Metis V1 is explicitly no longer actively maintained and is superseded by Swap V2.[4] The keyless fallback and the entire Orca adapter depend on it. Production should not silently change routing engines based on whether an environment key exists.
- Keyless access is documented as testing/prototyping capacity, not production capacity.[6]
- Keyed V2 auto-selects slippage via RTSE because `slippageBps` is omitted; V1/Orca and Raydium use fixed 50 bps. This is a legitimate provider difference but must be disclosed and observed, not implied to be one uniform quote policy.[2][3]
- V2 can select RFQ or non-Metis routers unavailable to V1. It is therefore normal for V2 Jupiter to quote when the Whirlpool/Metis adapter has no route; do not infer that this is an Orca outage.[1][8]
- Route-plan provenance is discarded. Preserve router, DEX/program labels, quote ID, slot/context, timing, total fee, fee mint, platform fee, and hard expiry for audit and UI truthfulness.
- `/execute` returning HTTP 200 is not proof of success: the body has `status` and `code`; code 0 is success and negative values identify expiry, invalid signatures/transactions, or landing failure.[3] The execution caller must validate these fields and support idempotent re-poll/retry according to the documented contract.

## Amounts, decimals, and Scaled UI Amount

Provider requests correctly use atomic/raw integers. Cross-issuer comparison, however, converts output into share-equivalent UI units using a multiplier inferred from `getTokenSupply`. Solana documents that Scaled UI Amount is cosmetic: transfers/calculations remain raw, while end-user amounts and prices use `UIAmount = multiplier × raw amount`; it recommends reading the mint extension or using the conversion helpers, and notes that the multiplier can have a scheduled effective timestamp.[14]

Hardening requirements:

- Verify mint owner program and decimals on-chain.
- Detect the actual ScaledUiAmount extension; do not infer it from “Token-2022.”
- Read current and scheduled multiplier state from the mint, using cluster time semantics, or use the official conversion helper.
- Define zero-supply behavior. `deriveMultiplier` currently returns `1` when supply is zero even if the mint extension specifies another multiplier.
- Bind multiplier/decimals to an observed slot and carry that slot into quote provenance. Reject a comparison if multiplier data and provider route data are too far apart.
- Keep BigInt/string arithmetic through ranking; avoid converting `scaledOutput` and effective prices to `Number` for money/quantity comparisons.

## Required aggregation behavior for production

1. **Stable snapshot:** One refresh has a request ID and a total deadline. Return a complete comparison, or explicitly return a degraded snapshot that carries forward recently healthy routes with age/status. Never silently crown a winner from whichever requests happened not to be rate-limited.
2. **Failure domains:** Group Raydium and Jupiter separately. Treat “Whirlpool via Jupiter” as a Jupiter sub-route, not a third upstream.
3. **Quota scheduler:** One limiter per host/API key across all serverless requests, with queue deadline, coalescing, jittered bounded retry, and `Retry-After` support.
4. **Strict schemas:** Validate HTTP status, content type, provider success/error envelope, exact echoed request identity, raw integer bounds, route presence/provenance, fee fields, price impact, and expiry. Unknown schema means unavailable, never zero/default.
5. **Quote-to-build binding:** Preserve the exact provider quote/order context server-side. The built transaction must correspond to the approved input, output, amount, route/venue constraint, fee, slippage, and deterioration ceiling.
6. **Net ranking:** Compare the user’s total input and final received share-equivalent output after every provider/platform/integrator fee. Itemize fees; do not add an estimated fee that was not actually placed in the transaction.
7. **Deterministic tie policy:** Rank with exact decimal arithmetic and an explicit minimum-improvement threshold. If two outputs differ below the threshold, keep the incumbent winner to avoid UI flapping.
8. **Observability:** Record upstream request ID, router and underlying DEX, response slot/time, quote age, latency, status/error code, rate-limit headers, retry/coalescing, normalized units, fee reconciliation, chosen winner, and rejection reason. Never log API keys or signed transactions.
9. **Circuit breaker:** Open per upstream/error category after a measured threshold; use half-open probes. A no-route result is pair-specific negative caching, not a provider outage.
10. **Contract tests:** Use recorded first-party-shaped fixtures plus scheduled live canaries for every success, no-route, HTTP 429, HTTP 5xx, logical HTTP-200 error, malformed body, timeout, deprecated-field removal, Token-2022 V2 route, fee account/referral behavior, RFQ expiry, and multi-transaction Raydium response.

## Release blockers / acceptance tests

- Ten rapid refreshes for two issuer variants produce a stable venue set and do not exceed configured upstream quotas.
- A forced Jupiter 429 with `Retry-After` does not replace a complete comparison with Raydium-only; the response is explicitly stale/degraded and metrics identify the cause.
- Removing V2 `priceImpactPct` from a fixture does not turn price impact into zero.
- Every official Jupiter no-route code maps deterministically to `no_route` or the appropriate distinct status.
- A Token-2022 Whirlpool route uses V2 instructions and survives transaction simulation.
- Missing `tokenProgram` or decimals fails closed until the mint is verified; it never defaults to Token-2022.
- The provider response used for the deterioration check is the same response used to build the transaction.
- Raydium logical HTTP-200 errors and both documented transaction response shapes are handled without throwing accidental type errors.
- The displayed integrator fee equals the fee in the quote, built transaction, and execution result for each venue; unsupported fee configurations fail closed.
- Jupiter V2 `transaction: ""`, expired `expireAt`, exceeded `lastValidBlockHeight`, or nonzero `/execute` code cannot be reported as executable/successful.

## Documentation gaps that require live contract confirmation

- Raydium’s current first-party pages conflict on referral parameters and on whether the build response `data` is a single object or an array. The Trade API guide shows an array and explains multiple transactions; the Route V2 overview shows a single object.[9][10] Production parsing should temporarily accept and validate both, while fee collection must remain disabled until Raydium confirms the active referral contract.
- Raydium exposes `priceImpactPct` but the endpoint page does not explicitly define whether the numeric value is a decimal fraction or percentage points.[10] Do not rely only on the field name/comment; pin the conversion with a first-party response canary and an independently computed known-pool assertion.

## Sources

[1] https://developers.jup.ag/docs/swap — Jupiter Swap V2 overview
[2] https://developers.jup.ag/docs/api-reference/swap/order — Jupiter Swap V2 Order API
[3] https://developers.jup.ag/docs/swap/order-and-execute — Jupiter Order and Execute
[4] https://developers.jup.ag/docs/api-reference/swap/v1/quote — Jupiter Metis V1 Quote API
[5] https://developers.jup.ag/docs/swap/v1/add-fees-to-swap — Jupiter Metis V1 Fees
[6] https://developers.jup.ag/docs/portal/plans — Jupiter Developer Platform Plans and Limits
[7] https://developers.jup.ag/docs/swap/v1/common-errors — Jupiter Metis Common Errors
[8] https://developers.jup.ag/docs/swap/routing/market-listing — Jupiter Market Listing and Route Availability
[9] https://docs.raydium.io/api-reference/route-api-v2/overview — Raydium Transaction API Overview
[10] https://docs.raydium.io/sdk-api/trade-api — Raydium Trade API
[11] https://docs.orca.so/developers/sdks/overview — Orca SDK Overview
[12] https://docs.orca.so/developers/sdks/trade — Orca Executing a Token Swap
[13] https://docs.orca.so/developers/architecture/token-extensions — Orca TokenExtensions
[14] https://solana.com/docs/tokens/extensions/scaled-ui-amount/integration-guide — Solana Scaled UI Amount Integration Guide
