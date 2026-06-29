import pg from "pg"

const { Pool } = pg

const waitlistSchema = `
  create table if not exists waitlist_signups (
    id bigserial primary key,
    email text not null,
    source text,
    created_at timestamptz not null default now()
  );

  create unique index if not exists waitlist_signups_email_idx
    on waitlist_signups (email);
`

function getDatabaseUrl() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error("DATABASE_URL is not configured")
  return databaseUrl
}

export function getPool() {
  if (!globalThis.__koveWaitlistPool) {
    globalThis.__koveWaitlistPool = new Pool({
      connectionString: getDatabaseUrl(),
    })
  }

  return globalThis.__koveWaitlistPool
}

export async function ensureWaitlistSchema() {
  await getPool().query(waitlistSchema)
}

export async function getWaitlistCount() {
  await ensureWaitlistSchema()
  const result = await getPool().query("select count(*)::int as count from waitlist_signups")
  return result.rows[0]?.count ?? 0
}
