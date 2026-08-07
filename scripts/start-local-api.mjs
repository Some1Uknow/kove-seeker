import { existsSync, readFileSync } from "node:fs"
import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { resolve } from "node:path"

export function parseEnvFile(contents) {
  const values = {}
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!match) continue
    let value = match[2]
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1)
    values[match[1]] = value
  }
  return values
}

export function loadLocalEnv(root = process.cwd()) {
  const file = resolve(root, ".env.local")
  return existsSync(file) ? parseEnvFile(readFileSync(file, "utf8")) : {}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const forwarded = process.argv.slice(2)
  if (forwarded[0] === "--") forwarded.shift()
  const args = ["exec", "vercel", "dev", "--local", ...(forwarded.length ? forwarded : ["--listen", "0.0.0.0:3000"])]
  const child = spawn("pnpm", args, { env: { ...process.env, ...loadLocalEnv() }, stdio: "inherit" })
  child.on("exit", (code, signal) => {
    if (signal) process.kill(process.pid, signal)
    else process.exit(code ?? 1)
  })
}
