/**
 * The provider template engine.
 *
 * A template is data: where to ask, how to authenticate, which values to read
 * from the answer, and what those values mean. This module owns every rule the
 * templates rely on, so the Host keeps no per-provider code:
 *
 * - `path`: `$` followed by `.name` and `[index]` segments, nothing else.
 * - `value`: a path, a candidate list, or `{ num, den }` for a fraction.
 * - `form`: whether the value is the used side or the remaining side.
 * - `kind`: `ratio`, `money`, or `count`, which decides how the page renders it.
 *
 * Everything a template cannot express stays out of the format on purpose; a
 * provider that needs more than paths and conditions does not get a template.
 */

/** Failure codes a caller may surface to the page. */
export const FAILURE_SEVERITY = {
  'invalid-key': 6,
  'no-plan': 5,
  forbidden: 4,
  'rate-limited': 3,
  upstream: 3,
  'invalid-response': 2,
  network: 1,
}

const MAX_ENDPOINTS = 5
const MAX_METERS = 12
const MAX_TIMEOUT_MS = 30000
const DEFAULT_TIMEOUT_MS = 12000
const MAX_VALUE_BYTES = 1024 * 1024

const KINDS = new Set(['ratio', 'money', 'count'])
const OPERATORS = ['eq', 'ne', 'gt', 'gte', 'lt', 'lte']

const pathCache = new Map()

/** A template that does not satisfy the format, or a response it cannot read. */
export class TemplateFailure extends Error {
  constructor(code, detail) {
    super(detail === undefined ? code : `${code}: ${detail}`)
    this.name = 'TemplateFailure'
    this.code = code
    this.detail = detail
  }
}

function fail(code, detail) {
  throw new TemplateFailure(code, detail)
}

// ------------------------------------------------------------------ reading

/** Split a path expression into name and index segments. */
export function parsePath(expr) {
  const cached = pathCache.get(expr)
  if (cached !== undefined) return cached
  if (typeof expr !== 'string') fail('bad-path', `path must be a string, got ${typeof expr}`)
  const text = expr.trim()
  if (text[0] !== '$') fail('bad-path', `"${expr}" must start with $`)

  const segments = []
  let index = 1
  while (index < text.length) {
    const char = text[index]
    if (char === '.') {
      let end = index + 1
      while (end < text.length && text[end] !== '.' && text[end] !== '[') end += 1
      const name = text.slice(index + 1, end)
      if (name === '') fail('bad-path', `"${expr}" has an empty property name`)
      segments.push({ name })
      index = end
      continue
    }
    if (char === '[') {
      const close = text.indexOf(']', index)
      if (close === -1) fail('bad-path', `"${expr}" has an unclosed [`)
      const raw = text.slice(index + 1, close).trim()
      const position = Number(raw)
      if (!Number.isInteger(position) || position < 0) {
        fail('bad-path', `"${expr}" has a non-numeric index "${raw}"`)
      }
      segments.push({ index: position })
      index = close + 1
      continue
    }
    fail('bad-path', `"${expr}" has an unexpected "${char}"`)
  }

  pathCache.set(expr, segments)
  return segments
}

/** The value at one path, or `undefined` when any segment is missing. */
export function readPath(doc, expr) {
  let current = doc
  for (const segment of parsePath(expr)) {
    if (current === null || current === undefined) return undefined
    if (segment.index !== undefined) {
      if (!Array.isArray(current)) return undefined
      current = current[segment.index]
      continue
    }
    if (typeof current !== 'object' || Array.isArray(current)) return undefined
    current = current[segment.name]
  }
  return current
}

/** A finite number, from a number or a string such as "62%" or "1,234.50". */
export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value !== 'string') return undefined
  const cleaned = value.trim().replace(/[%,，\s]/g, '')
  if (cleaned === '') return undefined
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : undefined
}

/** Epoch milliseconds from a number (seconds or milliseconds) or a date string. */
export function toMillis(value) {
  if (typeof value === 'string' && !/^\d+(\.\d+)?$/.test(value.trim())) {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? undefined : parsed
  }
  const number = toNumber(value)
  if (number === undefined || number <= 0) return undefined
  return Math.round(number < 1e12 ? number * 1000 : number)
}

/** Read one path as a number. */
export function readNumber(doc, expr) {
  return toNumber(readPath(doc, expr))
}

/** Read one path as epoch milliseconds. */
export function readTime(doc, expr) {
  return toMillis(readPath(doc, expr))
}

function compare(left, right) {
  if (typeof left === 'number' && typeof right === 'number') return left - right
  const a = String(left)
  const b = String(right)
  return a < b ? -1 : a > b ? 1 : 0
}

/**
 * A condition, evaluated against one document: `{ exists }`, `{ truthy }`, or
 * `{ eq | ne | gt | gte | lt | lte: [path, expected] }`.
 */
export function readCondition(doc, condition) {
  if (condition === undefined) return true
  if (condition === null || typeof condition !== 'object' || Array.isArray(condition)) {
    fail('bad-condition', 'a condition must be an object')
  }
  if ('exists' in condition) return readPath(doc, condition.exists) !== undefined
  if ('truthy' in condition) return Boolean(readPath(doc, condition.truthy))

  for (const operator of OPERATORS) {
    if (!(operator in condition)) continue
    const pair = condition[operator]
    if (!Array.isArray(pair) || pair.length !== 2) {
      fail('bad-condition', `"${operator}" takes [path, expected]`)
    }
    const actual = readPath(doc, pair[0])
    if (operator === 'eq') return compare(actual, pair[1]) === 0
    if (operator === 'ne') return compare(actual, pair[1]) !== 0
    if (actual === undefined) return false
    const order = compare(actual, pair[1])
    if (operator === 'gt') return order > 0
    if (operator === 'gte') return order >= 0
    if (operator === 'lt') return order < 0
    return order <= 0
  }
  fail('bad-condition', `unknown condition ${JSON.stringify(condition)}`)
}

/**
 * Narrow an array before the meters are read. `where` keeps the elements that
 * satisfy every condition, `prefer` picks the first whose path matches, and the
 * first survivor is the answer.
 */
export function selectElement(body, select) {
  const list = readPath(body, select.array)
  if (!Array.isArray(list)) return undefined
  const where = Array.isArray(select.where) ? select.where : []
  const pool = list.filter(
    (element) =>
      element !== null &&
      typeof element === 'object' &&
      !Array.isArray(element) &&
      where.every((condition) => readCondition(element, condition)),
  )
  if (pool.length === 0) return undefined
  if (select.prefer !== undefined) {
    const pattern = new RegExp(select.prefer.regex)
    const hit = pool.find((element) => {
      const value = readPath(element, select.prefer.path)
      return typeof value === 'string' && pattern.test(value)
    })
    if (hit !== undefined) return hit
  }
  return pool[0]
}

// ------------------------------------------------------------------- values

/** One candidate of a value: a number from a path, or a fraction. */
function resolveCandidate(doc, candidate) {
  if (typeof candidate === 'string') {
    const value = readNumber(doc, candidate)
    return value === undefined ? undefined : { kind: 'value', value }
  }
  if (candidate !== null && typeof candidate === 'object' && !Array.isArray(candidate)) {
    const numerator = readNumber(doc, candidate.num)
    const denominator = readNumber(doc, candidate.den)
    if (numerator === undefined || denominator === undefined) return undefined
    if (denominator === 0) return undefined
    return { kind: 'fraction', value: numerator / denominator }
  }
  return undefined
}

/** The first usable candidate of a value field. */
function resolveValue(doc, spec) {
  for (const candidate of Array.isArray(spec) ? spec : [spec]) {
    const resolved = resolveCandidate(doc, candidate)
    if (resolved !== undefined) return resolved
  }
  return undefined
}

/** A value in 0..1 describing the used side of a window. */
function resolveRatio(doc, definition) {
  const resolved = resolveValue(doc, definition.value)
  if (resolved === undefined) return undefined
  let used =
    resolved.kind === 'fraction'
      ? resolved.value
      : definition.unit === 'ratio'
        ? resolved.value
        : resolved.value / 100
  // A fraction already describes a ratio of the whole; `unit` would scale it twice.
  if (definition.form === 'remaining') used = 1 - used
  return Math.min(1, Math.max(0, used))
}

function resolveText(doc, spec) {
  if (typeof spec === 'string' && spec[0] !== '$') return spec
  const value = readPath(doc, spec)
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  return undefined
}

function buildMeter(doc, definition) {
  const meter = { id: definition.id, kind: definition.kind }
  if (definition.period !== undefined) meter.period = definition.period
  if (definition.label !== undefined) meter.label = definition.label

  const resetAt = definition.resetAt === undefined ? undefined : readTime(doc, definition.resetAt)
  if (resetAt !== undefined) meter.resetAt = resetAt

  if (definition.kind === 'money') {
    const amount = readNumber(doc, definition.amount)
    if (amount === undefined) return undefined
    const currency = resolveText(doc, definition.currency)
    if (currency === undefined) return undefined
    meter.amount = amount
    meter.currency = currency
    if (definition.limit !== undefined) {
      const limit = readNumber(doc, definition.limit)
      if (limit !== undefined && limit > 0) meter.limit = limit
    }
    if (definition.lowAt !== undefined) meter.lowAt = definition.lowAt
    if (definition.detail !== undefined) {
      const detail = {}
      for (const [key, spec] of Object.entries(definition.detail)) {
        const value = readPath(doc, spec)
        if (value !== undefined && value !== null && value !== '') detail[key] = value
      }
      if (Object.keys(detail).length > 0) meter.detail = detail
    }
    meter.level = levelOf(meter)
    return meter
  }

  if (definition.kind === 'count') {
    const value = readNumber(doc, definition.value)
    if (value === undefined) return undefined
    meter.value = value
    if (definition.total !== undefined) {
      const total = readNumber(doc, definition.total)
      if (total !== undefined && total > 0) meter.total = total
    }
    if (definition.unit !== undefined) meter.unit = definition.unit
    meter.level = levelOf(meter)
    return meter
  }

  const used = resolveRatio(doc, definition)
  if (used === undefined) return undefined
  meter.used = used
  meter.limited = definition.blocked === undefined ? false : readCondition(doc, definition.blocked)
  meter.level = levelOf(meter, definition)
  return meter
}

/** The state one meter reports: `ok`, `warn`, or `danger`. */
export function levelOf(meter, definition) {
  if (meter.kind === 'money') {
    if (meter.amount <= 0) return 'danger'
    if (meter.lowAt !== undefined && meter.amount <= meter.lowAt) return 'warn'
    return 'ok'
  }
  if (meter.kind === 'count') {
    if (meter.total !== undefined && meter.value >= meter.total) return 'danger'
    return 'ok'
  }
  const dangerAt = definition === undefined || definition.dangerAt === undefined ? 1 : definition.dangerAt
  const warnAt = definition === undefined || definition.warnAt === undefined ? 0.8 : definition.warnAt
  if (meter.limited || meter.used >= dangerAt) return 'danger'
  if (meter.used >= warnAt) return 'warn'
  return 'ok'
}

/** Every meter a response describes, in template order, without the absent ones. */
export function buildMeters(template, body) {
  if (body === null || typeof body !== 'object') fail('invalid-response', 'the body is not an object')
  const doc = template.select === undefined ? body : selectElement(body, template.select)
  if (doc === undefined) fail('invalid-response', 'select matched no element')

  const meters = []
  for (const definition of template.meters) {
    if (!readCondition(doc, definition.when)) continue
    const meter = buildMeter(doc, definition)
    if (meter !== undefined) meters.push(meter)
  }
  if (meters.length === 0) fail('invalid-response', 'no meter could be read')
  return meters
}

// ---------------------------------------------------------------- validation

function isHttpUrl(text) {
  if (typeof text !== 'string' || text === '') return false
  let parsed
  try {
    parsed = new URL(text)
  } catch {
    return false
  }
  if (parsed.protocol === 'https:') return true
  if (parsed.protocol !== 'http:') return false
  return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1'
}

function requirePath(value, field) {
  if (typeof value !== 'string') fail('bad-template', `${field} must be a path string`)
  try {
    parsePath(value)
  } catch (cause) {
    // A path that does not parse is the template author's mistake, not a
    // response the engine could not read.
    fail('bad-template', `${field} is not a path: ${cause instanceof TemplateFailure ? cause.message : String(cause)}`)
  }
}

function validateCondition(condition, field) {
  if (condition === undefined) return
  if (condition === null || typeof condition !== 'object' || Array.isArray(condition)) {
    fail('bad-template', `${field} must be an object`)
  }
  const keys = Object.keys(condition)
  if (keys.length !== 1) fail('bad-template', `${field} takes exactly one operator`)
  const [operator] = keys
  if (operator === 'exists' || operator === 'truthy') {
    requirePath(condition[operator], `${field}.${operator}`)
    return
  }
  if (!OPERATORS.includes(operator)) fail('bad-template', `${field}.${operator} is not a condition`)
  const pair = condition[operator]
  if (!Array.isArray(pair) || pair.length !== 2) fail('bad-template', `${field}.${operator} takes [path, expected]`)
  requirePath(pair[0], `${field}.${operator}[0]`)
}

function validateValue(value, field, options = {}) {
  if (typeof value === 'string') {
    requirePath(value, field)
    return
  }
  if (Array.isArray(value)) {
    if (value.length === 0) fail('bad-template', `${field} is an empty candidate list`)
    for (const [index, candidate] of value.entries()) {
      validateValue(candidate, `${field}[${index}]`, options)
    }
    return
  }
  if (value !== null && typeof value === 'object') {
    if (options.fraction === false) fail('bad-template', `${field} cannot be a fraction`)
    if (typeof value.num !== 'string' || typeof value.den !== 'string') {
      fail('bad-template', `${field} needs num and den paths`)
    }
    requirePath(value.num, `${field}.num`)
    requirePath(value.den, `${field}.den`)
    return
  }
  fail('bad-template', `${field} must be a path, a candidate list, or { num, den }`)
}

function validateMeter(meter, index) {
  const at = `meters[${index}]`
  if (meter === null || typeof meter !== 'object' || Array.isArray(meter)) {
    fail('bad-template', `${at} must be an object`)
  }
  if (typeof meter.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(meter.id)) {
    fail('bad-template', `${at}.id must be 1-40 letters, digits, - or _`)
  }
  const kind = meter.kind === undefined ? 'ratio' : meter.kind
  if (!KINDS.has(kind)) fail('bad-template', `${at}.kind must be ratio, money, or count`)
  if (meter.period !== undefined && typeof meter.period !== 'string') {
    fail('bad-template', `${at}.period must be a string`)
  }
  if (meter.label !== undefined && typeof meter.label !== 'string') {
    fail('bad-template', `${at}.label must be a string`)
  }
  if (meter.resetAt !== undefined) requirePath(meter.resetAt, `${at}.resetAt`)
  validateCondition(meter.when, `${at}.when`)
  validateCondition(meter.blocked, `${at}.blocked`)

  if (kind === 'money') {
    if (meter.value !== undefined) fail('bad-template', `${at} is money; use amount instead of value`)
    requirePath(meter.amount, `${at}.amount`)
    if (typeof meter.currency !== 'string' || meter.currency === '') {
      fail('bad-template', `${at}.currency must be a code or a path`)
    }
    if (meter.currency[0] === '$') requirePath(meter.currency, `${at}.currency`)
    if (meter.limit !== undefined) requirePath(meter.limit, `${at}.limit`)
    if (meter.lowAt !== undefined && !Number.isFinite(meter.lowAt)) {
      fail('bad-template', `${at}.lowAt must be a number`)
    }
    if (meter.detail !== undefined) {
      if (meter.detail === null || typeof meter.detail !== 'object' || Array.isArray(meter.detail)) {
        fail('bad-template', `${at}.detail must be an object of paths`)
      }
      for (const [key, spec] of Object.entries(meter.detail)) requirePath(spec, `${at}.detail.${key}`)
    }
    return { ...meter, kind }
  }

  if (kind === 'count') {
    validateValue(meter.value, `${at}.value`, { fraction: false })
    if (meter.total !== undefined) requirePath(meter.total, `${at}.total`)
    if (meter.unit !== undefined && typeof meter.unit !== 'string') {
      fail('bad-template', `${at}.unit must be a string`)
    }
    return { ...meter, kind }
  }

  validateValue(meter.value, `${at}.value`)
  if (meter.unit !== undefined && meter.unit !== 'percent' && meter.unit !== 'ratio') {
    fail('bad-template', `${at}.unit must be percent or ratio`)
  }
  if (meter.form !== undefined && meter.form !== 'used' && meter.form !== 'remaining') {
    fail('bad-template', `${at}.form must be used or remaining`)
  }
  for (const field of ['warnAt', 'dangerAt']) {
    if (meter[field] === undefined) continue
    if (!Number.isFinite(meter[field]) || meter[field] < 0 || meter[field] > 1) {
      fail('bad-template', `${at}.${field} must be a number in 0..1`)
    }
  }
  return { ...meter, kind }
}

/**
 * Validate one template and return its normalized form. Throws a
 * `TemplateFailure` whose code is `bad-template` and whose detail names the
 * field that is wrong, so an author can fix it without reading the engine.
 */
export function validateTemplate(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    fail('bad-template', 'a template must be a JSON object')
  }
  if (typeof raw.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(raw.id)) {
    fail('bad-template', 'id must be lowercase letters, digits, and - (1-40, not starting with -)')
  }
  if (/^(env|legacy)-/.test(raw.id)) fail('bad-template', `"${raw.id}" is reserved`)

  const request = raw.request
  if (request === null || typeof request !== 'object' || Array.isArray(request)) {
    fail('bad-template', 'request must be an object')
  }
  if (!isHttpUrl(request.url)) fail('bad-template', 'request.url must be an https URL')
  if (request.method !== undefined && String(request.method).toUpperCase() !== 'GET') {
    fail('bad-template', 'request.method must be GET')
  }
  if (request.headers !== undefined) {
    if (request.headers === null || typeof request.headers !== 'object' || Array.isArray(request.headers)) {
      fail('bad-template', 'request.headers must be an object of strings')
    }
    for (const [name, value] of Object.entries(request.headers)) {
      if (typeof value !== 'string') fail('bad-template', `request.headers.${name} must be a string`)
    }
  }
  if (request.timeoutMs !== undefined) {
    if (!Number.isFinite(request.timeoutMs) || request.timeoutMs <= 0) {
      fail('bad-template', 'request.timeoutMs must be a positive number')
    }
  }

  const endpoints = raw.endpoints === undefined ? [] : raw.endpoints
  if (!Array.isArray(endpoints)) fail('bad-template', 'endpoints must be an array of URLs')
  if (endpoints.length > MAX_ENDPOINTS) fail('bad-template', `at most ${MAX_ENDPOINTS} endpoints`)
  for (const [index, url] of endpoints.entries()) {
    if (!isHttpUrl(url)) fail('bad-template', `endpoints[${index}] must be an https URL`)
  }

  if (raw.errorPath !== undefined) requirePath(raw.errorPath, 'errorPath')
  if (raw.errorMap !== undefined) {
    if (raw.errorMap === null || typeof raw.errorMap !== 'object' || Array.isArray(raw.errorMap)) {
      fail('bad-template', 'errorMap must be an object of status → error code')
    }
    for (const [status, code] of Object.entries(raw.errorMap)) {
      if (status !== 'ok' && typeof code !== 'string') fail('bad-template', `errorMap.${status} must be a code`)
    }
  }

  if (raw.select !== undefined) {
    const select = raw.select
    if (select === null || typeof select !== 'object' || Array.isArray(select)) {
      fail('bad-template', 'select must be an object')
    }
    requirePath(select.array, 'select.array')
    if (select.where !== undefined) {
      if (!Array.isArray(select.where)) fail('bad-template', 'select.where must be an array')
      for (const [index, condition] of select.where.entries()) validateCondition(condition, `select.where[${index}]`)
    }
    if (select.prefer !== undefined) {
      requirePath(select.prefer.path, 'select.prefer.path')
      if (typeof select.prefer.regex !== 'string') fail('bad-template', 'select.prefer.regex must be a string')
      try {
        new RegExp(select.prefer.regex)
      } catch {
        fail('bad-template', 'select.prefer.regex is not a regular expression')
      }
    }
  }

  const meters = raw.meters
  if (!Array.isArray(meters) || meters.length === 0) fail('bad-template', 'meters must be a non-empty array')
  if (meters.length > MAX_METERS) fail('bad-template', `at most ${MAX_METERS} meters`)
  const seen = new Set()
  const normalized = meters.map((meter, index) => {
    const next = validateMeter(meter, index)
    if (seen.has(next.id)) fail('bad-template', `meters[${index}].id "${next.id}" is used twice`)
    seen.add(next.id)
    return next
  })

  return {
    id: raw.id,
    label: typeof raw.label === 'string' && raw.label !== '' ? raw.label : raw.id,
    keyEnv: typeof raw.keyEnv === 'string' ? raw.keyEnv : undefined,
    consoleUrl: typeof raw.consoleUrl === 'string' ? raw.consoleUrl : undefined,
    placeholder: typeof raw.placeholder === 'string' ? raw.placeholder : undefined,
    hint: typeof raw.hint === 'string' ? raw.hint : undefined,
    request: {
      method: 'GET',
      url: request.url,
      headers: request.headers === undefined ? {} : { ...request.headers },
      timeoutMs: request.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : Math.min(request.timeoutMs, MAX_TIMEOUT_MS),
    },
    endpoints: [...endpoints],
    errorPath: raw.errorPath,
    errorMap: raw.errorMap,
    select: raw.select,
    meters: normalized,
    source: 'builtin',
  }
}

/** What the page needs to know about a template, without its parsing rules. */
export function templateSummary(template) {
  return {
    id: template.id,
    label: template.label,
    consoleUrl: template.consoleUrl,
    keyEnv: template.keyEnv,
    builtin: template.source === 'builtin',
    meters: template.meters.map((meter) => ({
      id: meter.id,
      kind: meter.kind,
      period: meter.period,
      label: meter.label,
    })),
  }
}

// ------------------------------------------------------------------ requests

function substitute(text, apiKey) {
  return text.split('{{key}}').join(apiKey)
}

/** The concrete URLs and headers one template sends, given the key. */
export function requestOf(template, apiKey, preferredUrl) {
  const urls = [substitute(template.request.url, apiKey)]
  for (const endpoint of template.endpoints) {
    const url = substitute(endpoint, apiKey)
    if (!urls.includes(url)) urls.push(url)
  }
  const ordered =
    preferredUrl === undefined || !urls.includes(preferredUrl)
      ? urls
      : [preferredUrl, ...urls.filter((url) => url !== preferredUrl)]

  const headers = {}
  for (const [name, value] of Object.entries(template.request.headers)) {
    headers[name] = substitute(value, apiKey)
  }
  if (!Object.keys(headers).some((name) => name.toLowerCase() === 'authorization')) {
    headers.authorization = `Bearer ${apiKey}`
  }
  return { urls: ordered, headers, timeoutMs: template.request.timeoutMs }
}

function statusFailure(status) {
  if (status === 401) return { code: 'invalid-key', status }
  if (status === 403) return { code: 'forbidden', status }
  if (status === 429) return { code: 'rate-limited', status }
  return { code: 'upstream', status }
}

function worst(current, next) {
  if (current === undefined) return next
  return (FAILURE_SEVERITY[next.code] || 0) > (FAILURE_SEVERITY[current.code] || 0) ? next : current
}

async function readBody(response) {
  const text = await response.text()
  if (Buffer.byteLength(text) > MAX_VALUE_BYTES) fail('invalid-response', 'the body is too large')
  return JSON.parse(text)
}

/**
 * Fetch one template and build its meters. `preferredUrl` is the endpoint that
 * answered last time; it is tried first and the caller remembers the winner.
 */
export async function fetchTemplate(template, apiKey, options = {}) {
  const fetchImpl = options.fetchImpl === undefined ? fetch : options.fetchImpl
  const { urls, headers, timeoutMs } = requestOf(template, apiKey, options.preferredUrl)

  let failure
  for (const url of urls) {
    let body
    try {
      const response = await fetchImpl(url, { method: 'GET', headers, signal: AbortSignal.timeout(timeoutMs) })
      if (!response.ok) {
        failure = worst(failure, statusFailure(response.status))
        continue
      }
      body = await readBody(response)
    } catch (cause) {
      if (cause instanceof TemplateFailure) {
        failure = worst(failure, { code: cause.code })
      } else {
        failure = worst(failure, { code: 'network' })
      }
      continue
    }

    if (template.errorPath !== undefined) {
      const status = readPath(body, template.errorPath)
      const mapped = template.errorMap === undefined ? undefined : template.errorMap[String(status)]
      if (mapped !== undefined && mapped !== 'ok') {
        failure = worst(failure, { code: mapped })
        continue
      }
    }

    try {
      return { ok: true, url, meters: buildMeters(template, body), raw: body }
    } catch (cause) {
      failure = worst(failure, {
        code: cause instanceof TemplateFailure ? cause.code : 'invalid-response',
      })
    }
  }
  return { ok: false, code: (failure || { code: 'network' }).code, status: failure === undefined ? undefined : failure.status }
}
