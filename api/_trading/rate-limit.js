// Minimal fixed-window rate limiter for public endpoints.
//
// NOTE: on serverless (Vercel) each function instance keeps its own window, so
// this is a per-instance throttle, not a global one. It stops casual abuse and
// scripting; Vercel WAF rules are the scale-up option (see BETA-FIX-PLAN.md H4).

const windows = globalThis.__koveRateLimits ?? new Map()
globalThis.__koveRateLimits = windows

function clientIp(request) {
  const forwarded = request.headers?.["x-forwarded-for"]
  if (typeof forwarded === "string" && forwarded.trim()) return forwarded.split(",")[0].trim()
  return request.socket?.remoteAddress ?? "unknown"
}

/**
 * Returns true when the request is allowed, false when it exceeds the limit.
 */
export function rateLimit(request, { limit, windowMs }) {
  const path = request.url?.split("?")[0] ?? "unknown"
  const key = `${path}:${clientIp(request)}`
  const now = Date.now()
  const entry = windows.get(key)
  if (!entry || entry.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs })
    return true
  }
  entry.count += 1
  return entry.count <= limit
}
