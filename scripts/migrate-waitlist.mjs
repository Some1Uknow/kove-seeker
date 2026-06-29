import { readFile } from "node:fs/promises"
import { existsSync } from "node:fs"
import process from "node:process"
import pg from "pg"

const { Pool } = pg

async function loadLocalEnv() {
  if (!existsSync(".env.local")) return

  const raw = await readFile(".env.local", "utf8")
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue
    const [rawKey, ...valueParts] = trimmed.split("=")
    const key = rawKey.trim()
    if (!process.env[key]) {
      process.env[key] = valueParts.join("=").trim().replace(/^['"]|['"]$/g, "")
    }
  }
}

await loadLocalEnv()

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required. Add it to .env.local or the shell environment.")
}

const sql = await readFile("db/001_waitlist.sql", "utf8")
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

try {
  await pool.query(sql)
  console.log("Waitlist migration applied.")
} finally {
  await pool.end()
}
