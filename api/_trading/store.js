import { createHash, randomUUID } from "node:crypto"
import { VersionedTransaction } from "@solana/web3.js"
import { getPool } from "../_waitlist-db.js"

const memoryOrders = globalThis.__koveOrders ?? new Map()
globalThis.__koveOrders = memoryOrders
const memoryQuotes = globalThis.__koveQuotes ?? new Map()
globalThis.__koveQuotes = memoryQuotes

// Idempotency: client-generated key -> order id, TTL 10 minutes (covers double-submit
// and retry windows). In-memory like memoryOrders; serverless instances share nothing,
// but the client guard + rate limit cover cross-instance races for beta.
const IDEMPOTENCY_TTL_MS = 10 * 60_000
const idempotencyKeys = globalThis.__koveIdempotency ?? new Map()
globalThis.__koveIdempotency = idempotencyKeys

export function findIdempotencyOrderId(key) {
  const entry = idempotencyKeys.get(key)
  if (!entry) return null
  if (entry.expiresAt < Date.now()) {
    idempotencyKeys.delete(key)
    return null
  }
  return entry.orderId
}

export function recordIdempotency(key, orderId) {
  idempotencyKeys.set(key, { orderId, expiresAt: Date.now() + IDEMPOTENCY_TTL_MS })
}

const schema = `
  create table if not exists canonical_assets (
    asset_id text primary key,
    ticker text not null,
    name text not null,
    logo_url text,
    metadata jsonb not null default '{}'::jsonb,
    synced_at timestamptz not null default now()
  );
  create table if not exists asset_variants (
    id text primary key,
    asset_id text not null references canonical_assets(asset_id),
    issuer text not null,
    symbol text not null,
    mint text not null unique,
    token_program text not null,
    decimals integer not null,
    multiplier numeric not null default 1,
    metadata jsonb not null default '{}'::jsonb,
    synced_at timestamptz not null default now()
  );
  create table if not exists venue_markets (
    id bigserial primary key,
    variant_id text not null references asset_variants(id),
    venue text not null,
    market_address text,
    quote_mint text not null,
    capability jsonb not null default '{}'::jsonb,
    unique (variant_id, venue, market_address)
  );
  create table if not exists wallet_eligibility_acceptances (
    wallet_address text not null,
    country_code char(2) not null,
    terms_version text not null,
    accepted_at timestamptz not null default now(),
    primary key (wallet_address, terms_version)
  );
  create table if not exists quote_snapshots (
    id uuid primary key,
    wallet_address text,
    asset_id text not null,
    input_amount_raw numeric(40,0) not null,
    response jsonb not null,
    expires_at timestamptz not null,
    created_at timestamptz not null default now()
  );
  create table if not exists quote_candidates (
    id text not null,
    quote_id uuid not null references quote_snapshots(id) on delete cascade,
    variant_id text not null,
    venue text not null,
    candidate jsonb not null,
    is_winner boolean not null default false,
    primary key (quote_id, id)
  );
  create table if not exists trading_orders (
    id uuid primary key,
    wallet_address text not null,
    asset_id text not null,
    ticker text not null,
    name text not null,
    variant_id text not null,
    issuer_label text not null,
    symbol text not null,
    venue text not null,
    venue_label text not null,
    input_amount_usdc numeric(30,6) not null,
    scaled_output numeric(40,12) not null,
    status text not null,
    signature text,
    error_message text,
    build_context jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  );
  create table if not exists order_events (
    id bigserial primary key,
    order_id uuid not null references trading_orders(id) on delete cascade,
    status text not null,
    detail jsonb not null default '{}'::jsonb,
    created_at timestamptz not null default now()
  );
  create index if not exists trading_orders_wallet_created_idx on trading_orders(wallet_address, created_at desc);
`

let schemaPromise
function hasDatabase() { return Boolean(process.env.DATABASE_URL) }
async function ensureSchema() {
  if (!hasDatabase()) return
  schemaPromise ??= getPool().query(schema)
  await schemaPromise
}

export function transactionMessageHash(encoded) {
  const transaction = VersionedTransaction.deserialize(Buffer.from(encoded, "base64"))
  return createHash("sha256").update(transaction.message.serialize()).digest("hex")
}

function publicOrder(order) {
  return {
    id: order.id,
    assetId: order.assetId,
    ticker: order.ticker,
    name: order.name,
    issuerLabel: order.issuerLabel,
    symbol: order.symbol,
    venueLabel: order.venueLabel,
    inputAmountUsdc: String(order.inputAmountUsdc),
    scaledOutput: String(order.scaledOutput),
    status: order.status,
    signature: order.signature ?? null,
    createdAt: order.createdAt,
    errorMessage: order.errorMessage ?? null,
  }
}

function rowToOrder(row) {
  return {
    id: row.id, walletAddress: row.wallet_address, assetId: row.asset_id, ticker: row.ticker, name: row.name,
    variantId: row.variant_id, issuerLabel: row.issuer_label, symbol: row.symbol, venue: row.venue,
    venueLabel: row.venue_label, inputAmountUsdc: row.input_amount_usdc, scaledOutput: row.scaled_output,
    status: row.status, signature: row.signature, errorMessage: row.error_message, buildContext: row.build_context,
    createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(row.updated_at).toISOString(),
  }
}

export async function createStoredOrder(data) {
  const now = new Date().toISOString()
  const order = { id: randomUUID(), status: "awaiting_signature", signature: null, errorMessage: null, createdAt: now, updatedAt: now, ...data }
  memoryOrders.set(order.id, order)
  if (hasDatabase()) {
    await ensureSchema()
    await getPool().query(`insert into trading_orders (id,wallet_address,asset_id,ticker,name,variant_id,issuer_label,symbol,venue,venue_label,input_amount_usdc,scaled_output,status,build_context,created_at,updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$15)`, [order.id, order.walletAddress, order.assetId, order.ticker, order.name, order.variantId, order.issuerLabel, order.symbol, order.venue, order.venueLabel, order.inputAmountUsdc, order.scaledOutput, order.status, order.buildContext, now])
    await getPool().query(`insert into order_events (order_id,status,detail) values ($1,$2,$3)`, [order.id, order.status, {}])
  }
  return publicOrder(order)
}

export async function getStoredOrder(id) {
  if (memoryOrders.has(id)) return memoryOrders.get(id)
  if (!hasDatabase()) return null
  await ensureSchema()
  const result = await getPool().query(`select * from trading_orders where id=$1`, [id])
  return result.rows[0] ? rowToOrder(result.rows[0]) : null
}

export async function updateStoredOrder(id, status, detail = {}) {
  const current = await getStoredOrder(id)
  if (!current) throw new Error("Order not found")
  const updated = { ...current, status, signature: detail.signature ?? current.signature, errorMessage: detail.errorMessage ?? current.errorMessage, updatedAt: new Date().toISOString() }
  memoryOrders.set(id, updated)
  if (hasDatabase()) {
    await ensureSchema()
    await getPool().query(`update trading_orders set status=$2,signature=$3,error_message=$4,updated_at=now() where id=$1`, [id, status, updated.signature, updated.errorMessage])
    await getPool().query(`insert into order_events (order_id,status,detail) values ($1,$2,$3)`, [id, status, detail])
  }
  return publicOrder(updated)
}

export async function listStoredOrders(walletAddress) {
  if (hasDatabase()) {
    await ensureSchema()
    const result = await getPool().query(`select * from trading_orders where wallet_address=$1 order by created_at desc limit 100`, [walletAddress])
    return result.rows.map((row) => publicOrder(rowToOrder(row)))
  }
  return [...memoryOrders.values()].filter((order) => order.walletAddress === walletAddress).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(publicOrder)
}

export async function storeQuoteSnapshot(quote, walletAddress = null) {
  memoryQuotes.set(quote.quoteId, { quote, walletAddress, expiresAt: new Date(quote.expiresAt).getTime() })
  if (!hasDatabase()) return
  await ensureSchema()
  await getPool().query(`insert into quote_snapshots (id,wallet_address,asset_id,input_amount_raw,response,expires_at) values ($1,$2,$3,$4,$5,$6)`, [quote.quoteId, walletAddress, quote.assetId, Math.round(Number(quote.inputAmountUsdc) * 1_000_000), quote, quote.expiresAt])
  await Promise.all(quote.candidates.map((candidate) => getPool().query(`insert into quote_candidates (id,quote_id,variant_id,venue,candidate,is_winner) values ($1,$2,$3,$4,$5,$6)`, [candidate.id, quote.quoteId, candidate.variantId, candidate.venue, candidate, candidate.id === quote.winnerId])))
}

export async function getQuoteSnapshot(id, walletAddress = null) {
  const memory = memoryQuotes.get(id)
  if (memory) {
    if (memory.expiresAt <= Date.now()) {
      memoryQuotes.delete(id)
      return null
    }
    if (memory.walletAddress && walletAddress && memory.walletAddress !== walletAddress) return null
    return memory.quote
  }
  if (!hasDatabase()) return null
  await ensureSchema()
  const result = await getPool().query(`select response, wallet_address, expires_at from quote_snapshots where id=$1`, [id])
  const row = result.rows[0]
  if (!row || new Date(row.expires_at).getTime() <= Date.now()) return null
  if (row.wallet_address && walletAddress && row.wallet_address !== walletAddress) return null
  return row.response
}

export async function storeEligibility(walletAddress, countryCode) {
  if (!hasDatabase()) return
  await ensureSchema()
  await getPool().query(`insert into wallet_eligibility_acceptances (wallet_address,country_code,terms_version) values ($1,$2,'2026-07-v1') on conflict (wallet_address,terms_version) do update set country_code=excluded.country_code,accepted_at=now()`, [walletAddress, countryCode])
}
