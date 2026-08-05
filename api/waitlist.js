import { ensureWaitlistSchema, getPool, getWaitlistCount } from "./_waitlist-db.js"
import { rateLimit } from "./_trading/rate-limit.js"

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function normalizeEmail(email) {
  return String(email ?? "").trim().toLowerCase()
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST")
    return response.status(405).json({ error: "Method not allowed" })
  }
  if (!rateLimit(request, { limit: 3, windowMs: 60_000 })) {
    return response.status(429).json({ error: "Too many requests. Slow down." })
  }

  const email = normalizeEmail(request.body?.email)
  const source = String(request.body?.source ?? "landing").trim().slice(0, 64)
  const honeypot = String(request.body?.honeypot ?? "").trim()

  if (honeypot) {
    return response.status(200).json({ ok: true })
  }

  if (!emailPattern.test(email)) {
    return response.status(400).json({ error: "Enter a valid email address." })
  }

  try {
    await ensureWaitlistSchema()
    await getPool().query(
      `
        insert into waitlist_signups (email, source)
        values ($1, $2)
        on conflict (email) do nothing
      `,
      [email, source || "landing"],
    )
    const count = await getWaitlistCount()

    return response.status(200).json({ ok: true, count })
  } catch (error) {
    console.error("waitlist signup error", error)
    return response.status(500).json({ error: "Could not join the waitlist. Try again." })
  }
}
