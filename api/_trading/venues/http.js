const providerHttpState = globalThis.__koveProviderHttpState ?? {
  blockedUntil: 0,
  observedLimit: null,
  probeComplete: false,
  probePromise: null,
  scheduledStarts: [],
  pending: new Map(),
  cache: new Map(),
}
globalThis.__koveProviderHttpState = providerHttpState
providerHttpState.observedLimit ??= null
providerHttpState.probeComplete ??= false
providerHttpState.probePromise ??= null
providerHttpState.scheduledStarts ??= []
const providerResponseTimes = globalThis.__koveProviderResponseTimes ?? new WeakMap()
globalThis.__koveProviderResponseTimes = providerResponseTimes

function sleep(ms) {
  return ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve()
}

function boundedInteger(value, fallback, min, max) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : fallback
}

function jupiterWindowMs() {
  return boundedInteger(process.env.JUPITER_RATE_LIMIT_WINDOW_MS, 10_000, 100, 60_000)
}

function jupiterWindowLimit() {
  const requestsPerSecond = boundedInteger(process.env.JUPITER_RATE_LIMIT_RPS, 1, 1, 150)
  const configured = Math.max(1, Math.floor(requestsPerSecond * jupiterWindowMs() / 1_000))
  return providerHttpState.observedLimit == null ? configured : Math.min(configured, providerHttpState.observedLimit)
}

function header(response, name) {
  return response.headers?.get?.(name) ?? null
}

function retryDelayMs(response, fallbackMs) {
  const resetHeader = header(response, "x-ratelimit-reset")
  const resetValue = resetHeader == null ? NaN : Number(resetHeader)
  const resetAt = resetValue > 1_000_000_000_000 ? resetValue : resetValue * 1_000
  if (Number.isFinite(resetAt) && resetAt > 0) return Math.max(0, resetAt - Date.now())
  const retryAfterHeader = header(response, "retry-after")
  const retryAfter = retryAfterHeader == null ? NaN : Number(retryAfterHeader)
  if (Number.isFinite(retryAfter) && retryAfter >= 0) return retryAfter * 1_000
  return fallbackMs
}

function updateJupiterBudget(response) {
  const remainingHeader = header(response, "x-ratelimit-remaining")
  if (response.status !== 429 && remainingHeader == null) return
  const remaining = Number(remainingHeader)
  const current = Number(header(response, "x-ratelimit-current"))
  if (response.status !== 429 && Number.isFinite(current) && current >= 0 && Number.isFinite(remaining) && remaining >= 0 && current + remaining > 0) {
    // Jupiter exposes a fixed-window capacity, not a sustained-RPS contract.
    // Learn the real window size from the first response so a bad local plan
    // value can only make us more conservative, never overrun the API key.
    providerHttpState.observedLimit = current + remaining
  }
  if (response.status !== 429 && (!Number.isFinite(remaining) || remaining > 0)) return
  providerHttpState.blockedUntil = Math.max(providerHttpState.blockedUntil, Date.now() + retryDelayMs(response, 1_000))
}

function reserveJupiterStart(now) {
  const windowMs = jupiterWindowMs()
  const limit = jupiterWindowLimit()
  providerHttpState.scheduledStarts = providerHttpState.scheduledStarts.filter((startedAt) => startedAt > now - windowMs)
  const capacityStartAt = providerHttpState.scheduledStarts.length < limit
    ? now
    : providerHttpState.scheduledStarts[providerHttpState.scheduledStarts.length - limit] + windowMs
  // A provider reset can be later than the locally reserved window. Record
  // the actual post-block start, otherwise several future reservations could
  // collapse onto blockedUntil and overrun the newly opened window together.
  const startAt = Math.max(capacityStartAt, providerHttpState.blockedUntil)
  providerHttpState.scheduledStarts.push(startAt)
  return startAt
}

async function scheduleJupiter(task, deadlineAt) {
  if (!providerHttpState.probeComplete) {
    if (!providerHttpState.probePromise) {
      providerHttpState.scheduledStarts.push(Date.now())
      const probe = task()
      providerHttpState.probePromise = probe.then(() => {}, () => {}).finally(() => { providerHttpState.probeComplete = true })
      return probe
    }
    await providerHttpState.probePromise.catch(() => {})
  }
  const now = Date.now()
  const startAt = reserveJupiterStart(now)
  if (startAt >= deadlineAt) throw new ProviderHttpError("Jupiter request queue exceeded the quote deadline", { provider: "jupiter", code: "queue_timeout" })
  await sleep(startAt - now)
  return task()
}

function errorMessage(body, url, status) {
  if (typeof body?.error === "string") return body.error
  if (typeof body?.message === "string") return body.message
  if (typeof body?.msg === "string") return body.msg
  return `${new URL(url).hostname} returned ${status}`
}

export class ProviderHttpError extends Error {
  constructor(message, { provider, status = null, code = null, retryAfterMs = null } = {}) {
    super(message)
    this.name = "ProviderHttpError"
    this.provider = provider
    this.status = status
    this.code = code
    this.retryAfterMs = retryAfterMs
  }
}

async function fetchAttempt(url, init, { provider, timeoutMs, deadlineAt, scheduled }) {
  const perform = async () => {
    const remainingMs = Math.max(1, Math.min(timeoutMs, deadlineAt - Date.now()))
    if (remainingMs <= 1) throw new ProviderHttpError(`${provider} request deadline exceeded`, { provider, code: "timeout" })
    let response
    try {
      response = await fetch(url, { ...init, signal: AbortSignal.timeout(remainingMs) })
    } catch (error) {
      if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) {
        throw new ProviderHttpError(`${provider} request timed out`, { provider, code: "timeout" })
      }
      throw error
    }
    if (scheduled) updateJupiterBudget(response)
    const body = await response.json().catch(() => null)
    if (!response.ok) {
      throw new ProviderHttpError(errorMessage(body, url, response.status), {
        provider,
        status: response.status,
        code: body?.errorCode ?? body?.code ?? null,
        retryAfterMs: retryDelayMs(response, response.status === 429 ? 1_000 : 200),
      })
    }
    if (!body || typeof body !== "object") throw new ProviderHttpError(`${provider} returned invalid JSON`, { provider, code: "invalid_response" })
    providerResponseTimes.set(body, Date.now())
    return body
  }
  return scheduled ? scheduleJupiter(perform, deadlineAt) : perform()
}

export async function fetchProviderJson(url, init = {}, options = {}) {
  const provider = options.provider ?? new URL(url).hostname
  const timeoutMs = options.timeoutMs ?? 4_000
  const totalTimeoutMs = options.totalTimeoutMs ?? Math.max(timeoutMs, 7_000)
  const deadlineAt = Date.now() + totalTimeoutMs
  const scheduled = options.schedule === "jupiter"
  const cacheTtlMs = init.method == null || init.method === "GET" ? (options.cacheTtlMs ?? 0) : 0
  const requestKey = cacheTtlMs > 0 ? `${init.method ?? "GET"}:${url}` : null

  if (requestKey) {
    const cached = providerHttpState.cache.get(requestKey)
    if (cached?.expiresAt > Date.now()) {
      if (cached.error) throw cached.error
      return cached.body
    }
    const pending = providerHttpState.pending.get(requestKey)
    if (pending) return pending
  }

  const request = (async () => {
    let attempt = 0
    while (true) {
      try {
        const body = await fetchAttempt(url, init, { provider, timeoutMs, deadlineAt, scheduled })
        if (requestKey) providerHttpState.cache.set(requestKey, { body, expiresAt: Date.now() + cacheTtlMs })
        return body
      } catch (error) {
        const retryable = error instanceof ProviderHttpError && (error.status === 429 || [502, 503, 504].includes(error.status))
        if (!retryable || attempt >= 1) throw error
        attempt += 1
        const waitMs = Math.min(error.retryAfterMs ?? 200, 2_000)
        if (Date.now() + waitMs >= deadlineAt) throw error
        await sleep(waitMs)
      }
    }
  })()

  if (requestKey) providerHttpState.pending.set(requestKey, request)
  try {
    return await request
  } catch (error) {
    if (requestKey && options.cacheErrorTtlMs > 0 && options.cacheError?.(error)) {
      providerHttpState.cache.set(requestKey, { error, expiresAt: Date.now() + options.cacheErrorTtlMs })
    }
    throw error
  } finally {
    if (requestKey && providerHttpState.pending.get(requestKey) === request) providerHttpState.pending.delete(requestKey)
  }
}

export function __resetProviderHttpState() {
  providerHttpState.blockedUntil = 0
  providerHttpState.observedLimit = null
  providerHttpState.probeComplete = false
  providerHttpState.probePromise = null
  providerHttpState.scheduledStarts = []
  providerHttpState.pending.clear()
  providerHttpState.cache.clear()
}

export function providerResponseTime(body) {
  return providerResponseTimes.get(body) ?? Date.now()
}
