# SpaceX tokenized-stock routing audit

Audit date: 2026-08-08 (Asia/Kolkata)

Scope: the live `spacex` catalog entry and its Jupiter, Raydium, and Orca quote surfaces. This is an addendum to `provider-aggregation-audit.md`; it records provider identity, routing behavior, and the implementation verification performed after the audit.

## Executive conclusion

There is no single canonical Solana “SpaceX token.” The exact mint is the asset identity. Jupiter's official Tokens API supports search by mint, symbol, or name and returns metadata plus verification status [1]. A live `SpaceX` search returned multiple verified RWA products with overlapping names and tickers. The five variants currently returned by Kove's upstream catalog are:

| Product | Symbol | Solana mint | Decimals | Token program | Kove eligibility |
|---|---|---|---:|---|---|
| SpaceX - Backpack Securities | `SPCX` | `SPCXxcqXj6e5dJDVNovHN8744zkbhM2bYudU45BimGb` | 6 | Token-2022 | redeemable/quoted |
| SpaceX xStock | `SPCXx` | `Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8` | 8 | Token-2022 | redeemable/quoted |
| SpaceX (Ondo Tokenized) | `SPCXon` | `wzAyQTorWyoVXuJKj2x8EqKEGJpS13z6EWE9z5Aondo` | 9 | Token-2022 | quoted where supported |
| SpaceX PreStocks | `SPACEX` | `PreANxuXjsy2pvisWWMNB6YaJNzr7681wJJr2rHsfTh` | 9 | Token-2022 | excluded by Kove as non-redeemable |
| T-SpaceX | `TSPX` upstream / `tSpaceX` in Jupiter | `TSPXcLV76s6V2zDiZQ18kBfcbnjaE2ZzNT3ga2Pd99v` | 9 | Token-2022 | excluded by Kove as non-redeemable |

Backpack describes its tokenized `SPCX` as redeemable 1:1 for the real underlying security through Backpack Securities [2]. xStocks describes xStocks as 1:1-backed tokenized equities redeemable for cash value or the underlying asset [3]. Ondo separately publishes `SPCXon` as its SpaceX tokenized-stock product [4]. These are distinct claims issued under distinct programs; they must never be collapsed by name or ticker.

## Consumer-UI identity findings

The official Jupiter and Orca documentation does not publish a static, versioned list of tokens displayed by each consumer selector. An interactive browser session was unavailable during this audit, so the UI selector itself could not be captured reliably. The following is the strongest reproducible first-party evidence:

- Jupiter's official Tokens API returned all five mints above for a `SpaceX` query, marked each as verified, and ranked Backpack `SPCX`, Ondo `SPCXon`, and xStocks `SPCXx` among the first exact-name RWA results. Jupiter documents this API as the source for searching any token by name, symbol, or mint [1]. This establishes Jupiter discovery, not a guarantee about selector order at every instant.
- Orca's public API documents token search, exact mint lookup, and Whirlpool search [10][13]. Live exact-mint lookups resolved Backpack `SPCX`, xStocks `SPCXx`, and PreStocks `SPACEX`; its token search also returned those mints. Backpack and xStocks included complete metadata and prices. Exact lookup did not resolve Ondo `SPCXon` or T-SpaceX during the audit. This establishes Orca API indexing, not proof that every indexed result is promoted in the UI.
- Orca explicitly warns users to verify token mint addresses because scam tokens can mimic popular names [11]. That warning is directly applicable: the public pool search contains many unrelated `SPCX`/`SPACEX` symbols with zero or negligible liquidity.

Kove should therefore display issuer and shortened mint beside every SpaceX variant, and orders must remain bound to the selected mint. “Buy SpaceX” is an asset-level intent; it is not enough information to identify the security token.

## Reproducible route matrix

Read-only probes used exact-in `100_000_000` raw USDC (100 USDC), canonical USDC mint `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, and 100 bps for V1/Raydium probes. Results are a point-in-time availability snapshot, not a promise of future liquidity.

| Mint/product | Jupiter Swap V2 `/order` | Metis V1 unrestricted | Metis V1 `dexes=Whirlpool` | Raydium Trade API | Direct Orca USDC Whirlpool discovery |
|---|---|---|---|---|---|
| Backpack `SPCX` | yes, Metis won | yes, Byreal | yes, direct Whirlpool | yes, direct Raydium pool | yes; four pools, leading pool `Fgjx...A9U` |
| xStocks `SPCXx` | yes, Metis won | yes, Byreal | yes, multi-hop Whirlpools | yes, multi-hop through Backpack `SPCX` | yes; four pools, leading pool `8eAa...jmp` |
| Ondo `SPCXon` | **yes, JupiterZ won** | **`TOKEN_NOT_TRADABLE`** | **`TOKEN_NOT_TRADABLE`** | `ROUTE_NOT_FOUND` | no direct USDC Whirlpool |
| T-SpaceX | yes via Metis, but about 20% price impact | no populated quote | no populated quote | `INSUFFICIENT_LIQUIDITY` | no direct USDC Whirlpool |
| PreStocks | no populated quote | no populated quote | no populated quote | `INSUFFICIENT_LIQUIDITY` | no direct USDC Whirlpool |

This matrix confirms the key failure mode. Jupiter says `/swap/v2/order` makes Metis, JupiterZ, Dflow, and OKX compete [5], and explicitly documents that a token may quote on jup.ag or V2 through a non-Metis router while V1 returns no route [6]. Ondo `SPCXon` demonstrates that behavior exactly. Metis V1 is also documented as a lower-level API without the Jupiter UI's safeguards and defaults [7].

## Why the four routing surfaces can disagree

### Jupiter Swap V2 versus Metis V1

Swap V2 `/order` is a meta-aggregator. With no optional routing restrictions, all four router families compete; without `taker`, it returns a price quote but no transaction [5]. Metis V1 is only the Metis route engine. Adding `dexes=Whirlpool` narrows it further to Orca Whirlpool-labeled hops. Therefore:

`jup.ag / V2 universe` ⊃ `Metis V1 universe` ⊃ `Metis V1 Whirlpool-only universe`.

The containment is conceptual, not a guarantee that a narrower surface will return the same route or price. Different route engines, optional parameters, timing, intermediate-token restrictions, liquidity filters, and stale-market removal all change the result [5-7].

### Orca consumer UI versus Whirlpool-only integration

Orca's consumer UI does not represent “Orca Direct only.” Its official guide says the UI shows and compares both **Orca Direct** and **Jupiter** aggregated quotes, highlights the better price, and lets the user choose [11]. Consequently, a route visible in Orca's UI can be a Jupiter route with no viable direct Whirlpool. Ondo `SPCXon` is the concrete example in this snapshot.

Direct Orca SDK swaps are pool-specific. The official SDK guide requires a Whirlpool address and calculates the swap against that pool; amounts are raw integer units shifted by token decimals [12]. Pool discovery is a separate concern, supported by Orca's public API and SDK helpers [10][12][13]. A direct SDK integration cannot claim Orca consumer-UI coverage unless it separately implements route discovery, multi-pool comparison, and the Jupiter comparison shown in the UI.

Kove's current `orca` adapter is accurately narrower than the consumer UI: it calls Jupiter Metis V1 with `dexes=Whirlpool`, validates every returned hop as Whirlpool/Orca, and labels the route “Orca Whirlpool via Jupiter Metis.” It may produce a multi-hop Whirlpool route, but it cannot reproduce the Jupiter side of Orca's UI comparison or any non-Metis router.

### Raydium Trade API versus Raydium consumer UI

Raydium says its Trade API is the same surface used by the Raydium UI and routes across Raydium CPMM, CLMM, and AMM v4 programs [8]. It also says a Trade API quote follows exactly one path and does not support same-program multi-pool splitting [8]. Separately, Raydium's UI guide describes split routes for large trades [9]. The official documentation is therefore internally inconsistent about split execution.

The defensible integration claim is narrower: the Trade API provides Raydium-only route coverage over its listed programs, and for identical parameters at the same moment it should be the closest API analogue to the Raydium UI. UI settings, re-quote timing, priority-fee choices, and any UI-only split behavior can still produce a different displayed or executed result [8, 9]. It must not be compared as if it were a Jupiter-wide route.

## Repository implications

1. **Mint identity is the invariant.** The live catalog currently chooses xStocks `SPCXx` as the primary SpaceX variant, then hydration adds all five variants. Provider ranking is not identity. Preserve `variantId`, issuer, mint, decimals, token program, and redeemability through quote, approval, order build, and receipt.
2. **The mobile quote UI must expose enough identity.** The remediated `RouteRow` in `apps/mobile/App.tsx` now displays issuer, symbol, and a shortened mint, and the review step repeats the shortened mint. Keep this invariant: a collision-prone asset such as SpaceX must never be approved from name and ticker alone.
3. **Provider labels must describe the actual universe.** `Jupiter` means Swap V2 meta-aggregation; `Orca` means Whirlpool-only through Metis, not the Orca consumer UI; `Raydium` means Raydium Trade API. The current adapter-kind/provenance fields reflect this distinction and should remain user-visible when debugging.
4. **A no-route result is variant- and surface-specific.** `SPCXon` being unsupported by Metis, Raydium, and direct Orca is not a transient outage when V2 still quotes it through JupiterZ. Do not hide the V2 candidate because venue-isolated routes are absent.
5. **Do not infer support from token discovery.** Jupiter/Orca token indexing, a verified tag, or a token's presence in a selector does not establish an executable route. Quote the exact mint on the exact surface.
6. **Do not infer economic equivalence from price.** Kove already excludes PreStocks and T-SpaceX from winner selection as non-redeemable. Keep that policy separate from technical routability; a technically quotable derivative must not win a tokenized-share comparison merely because its nominal price is lower.
7. **SpaceX is a strong production canary.** A deterministic canary should assert that Backpack and xStocks remain independently identified, Ondo may be V2-only, non-redeemable variants cannot win, every accepted route builds for the same mint, and provider-specific no-route statuses do not make the whole quote incomplete.

## Implementation verification

The application-level reproduction found a generic refresh-architecture defect rather than an Apple-specific rule. One SpaceX refresh hydrated five variants and invoked three adapters per variant. Because both the Jupiter adapter and the Whirlpool-only adapter use Jupiter-hosted APIs, that produced ten Jupiter-hosted requests at once. The app had neither a quota-aware burst scheduler nor a server-recommended refresh interval, so cold starts could return an incomplete response and repeated three-second refreshes could alternate between complete and rate-limited snapshots.

The remediation is catalog-wide:

- Jupiter-hosted requests are coalesced and scheduled against a fixed quota window, with live rate-limit headers reducing the learned capacity and `Retry-After`/reset information blocking new starts when exhausted.
- The quote response publishes a refresh interval derived from the number of Jupiter-hosted attempts; the mobile client uses one-shot adaptive polling instead of a fixed three-second interval.
- Non-redeemable products are represented with `unsupported_product` statuses but are not sent to venue APIs and cannot win the comparison.
- Issuer classification no longer treats every symbol ending in `X` as xStocks. Exact SpaceX variants retain Backpack Securities, xStocks, Ondo, TSPX, and PreStocks identities through normalization.
- Raydium `INSUFFICIENT_LIQUIDITY` is a normal `no_route` result, not a transient provider failure.
- Jupiter V2's `Quote not available from market maker` is likewise a mint-level `no_route` result; it must not invalidate valid routes for other issuer variants.
- Every hydrated mint owner program and decimal count is verified on-chain before route fan-out, even when the catalog supplies those fields.
- Exact-arithmetic route hysteresis keeps the incumbent winner unless a challenger improves effective price by more than the configured threshold (five basis points by default).
- Mobile retries continue after both initial and mid-session transient failures while preserving the last complete snapshot.

A read-only catalog sweep resolved all 396 upstream stock entries. SpaceX was the only entry with five total variants; the maximum number of redeemable variants for any stock was three. Under the remediated policy, the worst valid refresh therefore creates at most six Jupiter-hosted attempts, within the observed ten-request window capacity used during verification.

The real local `/api/quotes` SpaceX path then returned seven eligible routes: Jupiter for Backpack, xStocks, and Ondo; Raydium for Backpack and xStocks; and Whirlpool-only Metis routes for Backpack and xStocks. PreStocks and T-SpaceX were reported as unsupported products and were not ranked. A five-cycle soak at the server-recommended seven-second interval produced five complete responses, no transient provider statuses, the same seven-route set, and the same winning mint on every cycle. These results validate deterministic behavior for the tested quota and catalog snapshot; production deployments with multiple server instances still require a shared/distributed limiter or provider quota sized for aggregate traffic.

Cross-asset verification exercised Apple (two redeemable variants) and Micron (three redeemable variants) through the same application endpoint. Apple returned a complete three-route comparison with a five-second recommendation. Micron exposed a Jupiter market-maker decline for the xStocks mint; after treating that documented provider message as a pair-level no-route, the endpoint returned a complete four-route comparison for the remaining supported issuer/venue combinations with a seven-second recommendation.

## Sources

[1] [Jupiter Tokens API: Get Token Information](https://developers.jup.ag/docs/guides/how-to-get-token-information)
[2] [Backpack: How to Buy SpaceX Stock](https://learn.backpack.exchange/articles/how-to-buy-spacex-stock)
[3] [xStocks Tokenized Assets](https://xstocks.com)
[4] [Ondo SPCXon Asset Page](https://app.ondo.finance/assets/spcxon)
[5] [Jupiter Swap V2 Order & Execute](https://developers.jup.ag/docs/swap/order-and-execute)
[6] [Jupiter Market Listing and Routing Coverage](https://developers.jup.ag/docs/swap/routing/market-listing)
[7] [Jupiter Metis V1 Get Quote](https://developers.jup.ag/docs/swap/v1/get-quote)
[8] [Raydium Trade API](https://docs.raydium.io/sdk-api/trade-api)
[9] [Raydium Consumer Swap UI](https://docs.raydium.io/user-flows/swap)
[10] [Orca Public API](https://docs.orca.so/developers/api/overview)
[11] [Orca Consumer Swap UI](https://docs.orca.so/trade/how-to-swap)
[12] [Orca SDK: Executing a Token Swap](https://docs.orca.so/developers/sdks/trade)
[13] [Orca Public API OpenAPI Reference](https://api.orca.so/docs)
