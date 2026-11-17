/**
 * Host half of dsh-quota-panel.
 *
 * Serves the floating quota widget's data over loopback HTTP routes and keeps
 * the plan API keys in the credential store instead of in configuration. The
 * plugin reads the allowance of the plans it knows about:
 *
 * - OpenCode Go — `GET https://opencode.ai/zen/go/v1/usage`, which reports the
 *   percent used in the 5-hour, weekly, and monthly windows.
 * - MiniMax M Plan / Token Plan — the `remains` endpoints, which report the
 *   percent *remaining* in the 5-hour and weekly windows.
 *
 * Both are normalized to a shared shape: `usage.<window>` is the percent used,
 * so the widget never needs to know which upstream produced it.
 *
 * Keys are saved as named entries, so one plan can have several keys at once
 * (for example two OpenCode Go accounts). Every entry keeps its own type, name,
 * and key; the widget shows one of them.
 */

const STORE_SCOPE = 'quota-panel'
const KEYS_RECORD = `${STORE_SCOPE}/keys`

/**
 * The plugin was called `opencode-go-usage` while it only read OpenCode Go.
 * Records from that scope are read as they are, and retired after the next
 * successful write, so an existing install keeps its keys across the rename.
 */
const PREVIOUS_SCOPES = ['opencode-go-usage']

/** Records written by the first version, folded into the list on first write. */
const LEGACY_RECORDS = {
  'opencode-go': 'opencode-go-usage/opencode-go',
  minimax: 'opencode-go-usage/minimax',
}

const ROUTE_STATE = '/plugin-api/quota/state'
const ROUTE_USAGE = '/plugin-api/quota/usage'
const ROUTE_SAVE = '/plugin-api/quota/save'
const ROUTE_CLEAR = '/plugin-api/quota/clear'
const ROUTE_REVEAL = '/plugin-api/quota/reveal'

const OPENCODE_USAGE_URL = 'https://opencode.ai/zen/go/v1/usage'
const OPENCODE_TIMEOUT_MS = 15000

/**
 * MiniMax answers from more than one host and path: the current M Plan docs
 * document `token_plan/remains`, while keys issued for the older Token Plan
 * only answer `openplatform/coding_plan/remains`. The first endpoint that
 * returns a usable payload is remembered for later polls.
 */
const MINIMAX_ENDPOINTS = [
  'https://www.minimax.cn/v1/token_plan/remains',
  'https://www.minimaxi.com/v1/api/openplatform/coding_plan/remains',
  'https://www.minimax.io/v1/token_plan/remains',
]
const MINIMAX_TIMEOUT_MS = 9000
const MINIMAX_NO_PLAN = 2062
const MINIMAX_AUTH_CODES = new Set([1004, 2049])
let minimaxEndpoint

const MAX_BODY_BYTES = 64 * 1024
const MAX_NAME_LENGTH = 60
const MAX_KEY_LENGTH = 4096

/** The Desktop application page's origin, which may reach the loopback routes cross-origin. */
const DESKTOP_PAGE_ORIGIN = 'dsh-app://app'

/**
 * The plans this plugin can read. `envRef` is the profile credential the plan's
 * provider configuration already uses, so a configured profile works before any
 * key is saved here; saved entries take precedence.
 */
const PROVIDERS = new Map([
  ['opencode-go', { envRef: 'OPENCODE_GO_API_KEY', readUsage: readOpenCodeGo }],
  ['minimax', { envRef: 'MINIMAX_API_KEY', readUsage: readMiniMax }],
])

/** Services this plugin cannot work without: the route carrier and the credential store. */
export const inject = ['webServer', 'credentials']

export function apply(ctx) {
  const webServer = ctx.get('webServer')
  const credentials = ctx.get('credentials')

  ctx.effect(() => {
    const disposers = [
      webServer.register({
        kind: 'exact',
        path: ROUTE_STATE,
        resource: async (request) => jsonResponse(await readState(credentials), 200, request),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_USAGE,
        resource: async (request) => jsonResponse(await readUsage(credentials, queryEntry(request)), 200, request),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_SAVE,
        handler: (request, response) => handleWrite(request, response, (input) => saveEntry(credentials, input)),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_CLEAR,
        handler: (request, response) => handleWrite(request, response, (input) => clearEntry(credentials, input)),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_REVEAL,
        handler: (request, response) => handleWrite(request, response, (input) => revealEntry(credentials, input)),
      }),
    ]
    return () => {
      for (const dispose of disposers) dispose()
    }
  }, 'quota-panel: loopback routes')
}

// -------------------------------------------------------------------- entries

/** One saved key: name is optional, an empty name means "use the plan name". */
function normalizeEntry(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  if (typeof raw.id !== 'string' || raw.id === '') return undefined
  // `env:` ids are virtual entries built from the profile credential.
  if (raw.id.startsWith('env:')) return undefined
  if (!PROVIDERS.has(raw.provider)) return undefined
  if (typeof raw.key !== 'string' || raw.key.trim() === '') return undefined
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, MAX_NAME_LENGTH) : ''
  const createdAt = Number(raw.createdAt)
  return {
    id: raw.id,
    provider: raw.provider,
    name,
    key: raw.key.trim(),
    createdAt: Number.isFinite(createdAt) ? createdAt : 0,
  }
}

/** The stored list, when the record holds one; `undefined` when it does not. */
function entryListOf(record) {
  if (record === null || typeof record !== 'object') return undefined
  if (record.kind !== 'grant') return undefined
  const payload = record.payload
  if (payload === null || typeof payload !== 'object' || !Array.isArray(payload.entries)) return undefined
  const entries = []
  for (const raw of payload.entries) {
    const entry = normalizeEntry(raw)
    if (entry !== undefined) entries.push(entry)
  }
  return entries
}

/** Every saved entry: this scope's list, the pre-rename list, or the first version's records. */
async function readEntries(credentials) {
  const listed = await readListRecord(credentials, KEYS_RECORD)
  if (listed !== undefined) return listed
  for (const scope of PREVIOUS_SCOPES) {
    const previous = await readListRecord(credentials, `${scope}/keys`)
    if (previous !== undefined) return previous
  }
  return readLegacyEntries(credentials)
}

/** The entry list of one record, or `undefined` when it holds no list. */
async function readListRecord(credentials, recordKey) {
  let record
  try {
    record = await credentials.readRecord(recordKey)
  } catch {
    record = undefined
  }
  return entryListOf(record)
}

async function readLegacyEntries(credentials) {
  const entries = []
  for (const [provider, recordKey] of Object.entries(LEGACY_RECORDS)) {
    let record
    try {
      record = await credentials.readRecord(recordKey)
    } catch {
      record = undefined
    }
    const apiKey = recordApiKey(record)
    if (apiKey !== undefined) {
      entries.push({ id: `legacy-${provider}`, provider, name: '', key: apiKey, createdAt: 0 })
    }
  }
  return entries
}

/** Accept the api-key record, plus the grant record an earlier version wrote. */
function recordApiKey(record) {
  if (record === null || typeof record !== 'object') return undefined
  if (record.kind === 'api-key' && typeof record.key === 'string' && record.key.trim() !== '') {
    return record.key.trim()
  }
  if (record.kind === 'grant' && record.payload !== null && typeof record.payload === 'object') {
    const legacy = record.payload.apiKey
    if (typeof legacy === 'string' && legacy.trim() !== '') return legacy.trim()
  }
  return undefined
}

/**
 * Read-modify-write over the entry list. The mutation runs inside the record
 * lock and returns the whole next list, so two saves cannot lose one another.
 * The first successful write makes the list authoritative, after which the
 * per-plan records of the first version are removed.
 */
async function writeEntries(credentials, mutate) {
  await credentials.modifyRecord(KEYS_RECORD, async (current) => {
    const listed = entryListOf(current)
    const entries = listed === undefined ? await readEntries(credentials) : listed
    const next = await mutate(entries)
    return { kind: 'grant', payload: { entries: next } }
  })
  const retired = [
    ...PREVIOUS_SCOPES.map((scope) => `${scope}/keys`),
    ...Object.values(LEGACY_RECORDS),
  ]
  for (const recordKey of retired) {
    try {
      await credentials.deleteRecord(recordKey)
    } catch {
      // A stale record only means the next read sees the same entries.
    }
  }
}

/** The entries the page may know about: masked keys, plus virtual environment entries. */
async function readState(credentials) {
  const stored = await readEntries(credentials)
  const entries = stored.map((entry) => ({
    id: entry.id,
    provider: entry.provider,
    name: entry.name,
    masked: maskKey(entry.key),
    source: 'stored',
    createdAt: entry.createdAt,
  }))

  // A plan with no saved entry still works from the profile credential; expose
  // that as a read-only entry so the card has something to show.
  for (const [provider, providerConfig] of PROVIDERS) {
    if (stored.some((entry) => entry.provider === provider)) continue
    const envKey = await resolveEnv(credentials, providerConfig.envRef)
    if (envKey === undefined) continue
    entries.push({
      id: `env:${provider}`,
      provider,
      name: '',
      masked: maskKey(envKey),
      source: 'environment',
      createdAt: 0,
    })
  }
  return { ok: true, entries }
}

/** One entry with its key, from the list or the profile credential. */
async function resolveEntry(credentials, entryId) {
  if (typeof entryId !== 'string' || entryId === '') return undefined
  if (entryId.startsWith('env:')) {
    const provider = entryId.slice(4)
    if (!PROVIDERS.has(provider)) return undefined
    const apiKey = await resolveEnv(credentials, PROVIDERS.get(provider).envRef)
    if (apiKey === undefined) return undefined
    return { id: entryId, provider, name: '', source: 'environment', apiKey }
  }
  const entries = await readEntries(credentials)
  const entry = entries.find((candidate) => candidate.id === entryId)
  if (entry === undefined) return undefined
  return { id: entry.id, provider: entry.provider, name: entry.name, source: 'stored', apiKey: entry.key }
}

async function resolveEnv(credentials, ref) {
  try {
    const hit = await credentials.resolve(ref)
    if (hit !== undefined && typeof hit.value === 'string' && hit.value.trim() !== '') {
      return hit.value.trim()
    }
  } catch {
    // No fallback is configured.
  }
  return undefined
}

function newEntryId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// --------------------------------------------------------------------- usage

async function readUsage(credentials, entryId) {
  const entry = await resolveEntry(credentials, entryId)
  if (entry === undefined) return { ok: false, code: entryId === '' ? 'not-configured' : 'entry-missing' }

  const result = await PROVIDERS.get(entry.provider).readUsage(entry.apiKey)
  if (result.ok !== true) {
    return { ok: false, entry: entry.id, provider: entry.provider, code: result.code, status: result.status }
  }
  return {
    ok: true,
    entry: entry.id,
    provider: entry.provider,
    usage: result.usage,
    fetchedAt: Date.now(),
  }
}

/** OpenCode Go: the endpoint already reports percent used per window. */
async function readOpenCodeGo(apiKey) {
  let response
  try {
    response = await fetch(OPENCODE_USAGE_URL, {
      headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
      signal: AbortSignal.timeout(OPENCODE_TIMEOUT_MS),
    })
  } catch {
    return { ok: false, code: 'network' }
  }

  if (response.status === 401) return { ok: false, code: 'invalid-key', status: 401 }
  if (response.status === 403) return { ok: false, code: 'forbidden', status: 403 }
  if (response.status === 429) return { ok: false, code: 'rate-limited', status: 429 }
  if (!response.ok) return { ok: false, code: 'upstream', status: response.status }

  let body
  try {
    body = await response.json()
  } catch {
    return { ok: false, code: 'invalid-response' }
  }
  if (body === null || typeof body !== 'object' || body.usage === null || typeof body.usage !== 'object') {
    return { ok: false, code: 'invalid-response' }
  }
  return {
    ok: true,
    usage: {
      rolling: normalizeOpenCodeMeter(body.usage.rolling),
      weekly: normalizeOpenCodeMeter(body.usage.weekly),
      monthly: normalizeOpenCodeMeter(body.usage.monthly),
    },
  }
}

/** One OpenCode Go window; a window the response omits stays undefined and renders as "--". */
function normalizeOpenCodeMeter(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined
  const percent = Number(value.percent)
  if (!Number.isFinite(percent)) return undefined
  const bounded = Math.min(100, Math.max(0, percent))
  const resetsAt = typeof value.resetsAt === 'string' ? Date.parse(value.resetsAt) : Number.NaN
  return {
    percent: bounded,
    limited: value.status === 'rate-limited' || bounded >= 100,
    resetsAt: Number.isFinite(resetsAt) ? resetsAt : undefined,
  }
}

/**
 * MiniMax: try the known endpoints until one answers. A key rejected by one
 * endpoint may be valid at another, so an authentication or "no plan" answer
 * only decides the outcome when no endpoint succeeded.
 */
async function readMiniMax(apiKey) {
  const order =
    minimaxEndpoint === undefined
      ? MINIMAX_ENDPOINTS
      : [minimaxEndpoint, ...MINIMAX_ENDPOINTS.filter((url) => url !== minimaxEndpoint)]

  let failure
  for (const url of order) {
    const result = await fetchMiniMax(url, apiKey)
    if (result.ok === true) {
      minimaxEndpoint = url
      return result
    }
    failure = worseFailure(failure, result)
  }
  return failure || { ok: false, code: 'network' }
}

/** Prefer the most actionable failure when every endpoint failed. */
const FAILURE_SEVERITY = {
  'invalid-key': 6,
  'no-plan': 5,
  forbidden: 4,
  'rate-limited': 3,
  upstream: 3,
  'invalid-response': 2,
  network: 1,
}

function worseFailure(current, next) {
  if (current === undefined) return next
  const a = FAILURE_SEVERITY[current.code] || 0
  const b = FAILURE_SEVERITY[next.code] || 0
  return b > a ? next : current
}

async function fetchMiniMax(url, apiKey) {
  let response
  try {
    response = await fetch(url, {
      headers: { authorization: `Bearer ${apiKey}`, accept: 'application/json' },
      signal: AbortSignal.timeout(MINIMAX_TIMEOUT_MS),
    })
  } catch {
    return { ok: false, code: 'network' }
  }

  if (response.status === 401) return { ok: false, code: 'invalid-key', status: 401 }
  if (response.status === 403) return { ok: false, code: 'forbidden', status: 403 }
  if (response.status === 429) return { ok: false, code: 'rate-limited', status: 429 }
  if (!response.ok) return { ok: false, code: 'upstream', status: response.status }

  let body
  try {
    body = await response.json()
  } catch {
    return { ok: false, code: 'invalid-response' }
  }
  return parseMiniMax(body)
}

/**
 * MiniMax reports the percent *remaining*, and answers HTTP 200 even for a
 * rejected key: the failure lives in `base_resp.status_code`.
 */
function parseMiniMax(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, code: 'invalid-response' }
  }

  const base = body.base_resp
  if (base !== null && typeof base === 'object') {
    const status = Number(base.status_code)
    if (Number.isFinite(status) && status !== 0) {
      if (status === MINIMAX_NO_PLAN) return { ok: false, code: 'no-plan' }
      if (MINIMAX_AUTH_CODES.has(status)) return { ok: false, code: 'invalid-key' }
      return { ok: false, code: 'upstream', status }
    }
  }

  const buckets = Array.isArray(body.model_remains) ? body.model_remains : undefined
  if (buckets === undefined || buckets.length === 0) return { ok: false, code: 'invalid-response' }

  const bucket = selectMiniMaxBucket(buckets)
  const usage = {}
  const rolling = miniMaxWindow(bucket, 'current_interval', 'end_time')
  if (rolling !== undefined) usage.rolling = rolling
  const weekly = miniMaxWindow(bucket, 'current_weekly', 'weekly_end_time')
  if (weekly !== undefined) usage.weekly = weekly
  if (usage.rolling === undefined && usage.weekly === undefined) return { ok: false, code: 'no-plan' }
  return { ok: true, usage }
}

/**
 * One entry per model. Text models share the plan's 5-hour and weekly windows
 * and are what the console leads with, so prefer a `MiniMax-M*` bucket; skip
 * entries whose `current_interval_status` reports the model as not in the plan.
 */
function selectMiniMaxBucket(buckets) {
  const objects = buckets.filter((bucket) => bucket !== null && typeof bucket === 'object' && !Array.isArray(bucket))
  if (objects.length === 0) return undefined
  const inPlan = objects.filter((bucket) => Number(bucket.current_interval_status) !== 3)
  const pool = inPlan.length > 0 ? inPlan : objects
  const text = pool.find((bucket) => typeof bucket.model_name === 'string' && /^minimax-m/i.test(bucket.model_name))
  return text || pool[0]
}

/** One MiniMax window in used-percent terms, from either reported percent or counts. */
function miniMaxWindow(bucket, prefix, endField) {
  if (bucket === undefined || bucket === null || typeof bucket !== 'object') return undefined

  const total = Number(bucket[`${prefix}_total_count`])
  const remainingCount = Number(bucket[`${prefix}_usage_count`])
  const remainingPercent = Number(bucket[`${prefix}_remaining_percent`])

  let remaining
  if (Number.isFinite(remainingPercent)) {
    remaining = remainingPercent
  } else if (Number.isFinite(remainingCount) && Number.isFinite(total) && total > 0) {
    // Despite the name, `*_usage_count` carries the quota still remaining.
    remaining = (remainingCount / total) * 100
  } else {
    return undefined
  }

  const percent = Math.min(100, Math.max(0, 100 - remaining))
  return {
    percent,
    limited: remaining <= 0,
    resetsAt: toMillis(bucket[endField]),
  }
}

function toMillis(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return undefined
  return Math.round(number < 1e12 ? number * 1000 : number)
}

// -------------------------------------------------------------------- writes

/** Create an entry, or update one entry's type, name, and (when given) key. */
async function saveEntry(credentials, input) {
  const providerId = input.provider
  if (typeof providerId !== 'string' || !PROVIDERS.has(providerId)) {
    throw routeError('unknown-provider', 400)
  }
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, MAX_NAME_LENGTH) : ''
  const apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
  if (apiKey.length > MAX_KEY_LENGTH) throw routeError('key-too-long', 400)

  const entryId = typeof input.id === 'string' && input.id !== '' ? input.id : undefined
  if (entryId !== undefined && entryId.startsWith('env:')) throw routeError('read-only-entry', 400)
  if (entryId === undefined && apiKey === '') throw routeError('missing-key', 400)

  let savedId = entryId
  await writeEntries(credentials, (entries) => {
    if (entryId === undefined) {
      savedId = newEntryId()
      entries.push({ id: savedId, provider: providerId, name, key: apiKey, createdAt: Date.now() })
      return entries
    }
    const index = entries.findIndex((entry) => entry.id === entryId)
    if (index === -1) throw routeError('entry-missing', 404)
    const current = entries[index]
    entries[index] = {
      id: entryId,
      provider: providerId,
      name,
      key: apiKey === '' ? current.key : apiKey,
      createdAt: current.createdAt,
    }
    return entries
  })

  return { ok: true, id: savedId, state: await readState(credentials) }
}

async function clearEntry(credentials, input) {
  const entryId = typeof input.id === 'string' ? input.id : ''
  if (entryId === '') throw routeError('missing-entry', 400)
  if (entryId.startsWith('env:')) throw routeError('read-only-entry', 400)

  await writeEntries(credentials, (entries) => entries.filter((entry) => entry.id !== entryId))
  return { ok: true, state: await readState(credentials) }
}

/**
 * Return a saved key so the page can copy it. Only the POST path exposes the
 * value, and a cross-origin caller cannot send this content type without a
 * preflight that the route refuses.
 */
async function revealEntry(credentials, input) {
  const entryId = typeof input.id === 'string' ? input.id : ''
  if (entryId === '') throw routeError('missing-entry', 400)
  const entry = await resolveEntry(credentials, entryId)
  if (entry === undefined) throw routeError('entry-missing', 404)
  if (entry.source !== 'stored') throw routeError('read-only-entry', 400)
  return { ok: true, id: entry.id, provider: entry.provider, apiKey: entry.apiKey }
}

function routeError(code, status) {
  const failure = new Error(code)
  failure.code = code
  failure.status = status
  return failure
}

/** A POST handler that owns the whole response, including preflight and framing. */
async function handleWrite(request, response, run) {
  if (request.method === 'OPTIONS') {
    if (corsOrigin(request) === undefined) {
      writeJson(response, 403, { ok: false, code: 'forbidden' }, request)
      return
    }
    response.writeHead(204, {
      ...corsHeaders(request),
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
      'access-control-max-age': '600',
    })
    response.end()
    return
  }

  if (request.method !== 'POST') {
    writeJson(response, 405, { ok: false, code: 'method-not-allowed' }, request, { allow: 'POST' })
    return
  }

  // A cross-origin form cannot send this content type without a preflight, so
  // requiring JSON keeps another local page from writing, clearing, or reading
  // a key through this route.
  const contentType = String(headerValue(request, 'content-type') || '').toLowerCase()
  if (!contentType.startsWith('application/json')) {
    writeJson(response, 415, { ok: false, code: 'unsupported-media-type' }, request)
    return
  }

  let input
  try {
    input = await readJsonBody(request)
  } catch {
    writeJson(response, 400, { ok: false, code: 'bad-request' }, request)
    return
  }

  try {
    const payload = await run(input)
    writeJson(response, 200, payload, request)
  } catch (failure) {
    const code = failure !== null && typeof failure === 'object' && typeof failure.code === 'string'
      ? failure.code
      : 'store-failed'
    const status = failure !== null && typeof failure === 'object' && Number.isFinite(failure.status)
      ? failure.status
      : 500
    writeJson(response, status, { ok: false, code }, request)
  }
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw new Error('request body is too large')
    chunks.push(chunk)
  }
  const text = Buffer.concat(chunks).toString('utf8')
  if (text.trim() === '') return {}
  const parsed = JSON.parse(text)
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('request body must be a JSON object')
  }
  return parsed
}

// ------------------------------------------------------------------- helpers

/** The `entry` query parameter, from a Fetch Request or a Node IncomingMessage. */
function queryEntry(request) {
  const raw = request === null || request === undefined ? undefined : request.url
  if (typeof raw !== 'string' || raw === '') return ''
  try {
    return new URL(raw, 'http://localhost').searchParams.get('entry') || ''
  } catch {
    return ''
  }
}

/** Never disclose more than the tail of a key to the page. */
function maskKey(apiKey) {
  if (apiKey.length < 8) return '••••'
  return `••••${apiKey.slice(-4)}`
}

/** One request header, from a Fetch Request or a Node IncomingMessage. */
function headerValue(request, name) {
  const headers = request === null || request === undefined ? undefined : request.headers
  if (headers === undefined || headers === null) return undefined
  if (typeof headers.get === 'function') {
    const value = headers.get(name)
    return value === null ? undefined : value
  }
  const value = headers[name.toLowerCase()]
  return typeof value === 'string' ? value : undefined
}

/** The Desktop page's origin, when it is the caller; other origins get no CORS grant. */
function corsOrigin(request) {
  return headerValue(request, 'origin') === DESKTOP_PAGE_ORIGIN ? DESKTOP_PAGE_ORIGIN : undefined
}

function corsHeaders(request) {
  const origin = corsOrigin(request)
  return origin === undefined ? {} : { 'access-control-allow-origin': origin, vary: 'Origin' }
}

function jsonResponse(payload, status = 200, request) {
  const text = JSON.stringify(payload)
  return new Response(text, {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...corsHeaders(request),
    },
  })
}

function writeJson(response, status, payload, request, extraHeaders = {}) {
  const text = JSON.stringify(payload)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(text),
    ...corsHeaders(request),
    ...extraHeaders,
  })
  response.end(text)
}
