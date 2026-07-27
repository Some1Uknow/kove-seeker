import fs from "node:fs/promises"
import process from "node:process"
import pg from "pg"

const { Pool } = pg

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required. Add it to .env.local or the shell environment.")
  process.exit(1)
}

const sql = await fs.readFile(new URL("../db/002_trading.sql", import.meta.url), "utf8")
const pool = new Pool({ connectionString: process.env.DATABASE_URL })

try {
  await pool.query(sql)
  console.log("Trading schema is ready.")
} finally {
  await pool.end()
}
