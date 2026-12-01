/**
 * Host half of dsh-quota-panel.
 *
 * Serves the floating quota widget's data over loopback HTTP routes and keeps
 * the plan API keys in the credential store instead of in configuration. What a
 * plan is — where to ask, which values to read, and what they mean — comes from
 * a template (`providers/*.json`), so the Host holds no per-provider code:
 *
 * - `GET https://opencode.ai/zen/go/v1/usage` reports the percent used in the
 *   5-hour, weekly, and monthly windows.
 * - The MiniMax `remains` endpoints report the percent *remaining* in the 5-hour
 *   and weekly windows; which of the endpoints answers depends on the key.
 *
 * Both normalize to a list of meters, each with a kind (`ratio`, `money`,
 * `count`) the widget renders on its own terms.
 *
 * Keys are saved as named entries, so one plan can have several keys at once
 * (for example two OpenCode Go accounts). Every entry keeps its own type, name,
 * and key; the widget shows one of them.
 */

import { mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fetchTemplate, TemplateFailure, templateSummary, validateTemplate } from './lib/template.js'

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
const ROUTE_RAW = '/plugin-api/quota/raw'
const ROUTE_PROVIDERS = '/plugin-api/quota/providers'
const ROUTE_TEMPLATE = '/plugin-api/quota/template'
const ROUTE_TEMPLATE_CLEAR = '/plugin-api/quota/template-clear'
const ROUTE_TEMPLATE_TEST = '/plugin-api/quota/template-test'
const ROUTE_SAVE = '/plugin-api/quota/save'
const ROUTE_CLEAR = '/plugin-api/quota/clear'
const ROUTE_REVEAL = '/plugin-api/quota/reveal'
const ROUTE_MODELS = '/plugin-api/quota/models'
const ROUTE_DEFAULT = '/plugin-api/quota/default-model'

const MAX_BODY_BYTES = 64 * 1024
const MAX_NAME_LENGTH = 60
const MAX_KEY_LENGTH = 4096
const MAX_TEMPLATE_BYTES = 128 * 1024

/** The Desktop application page's origin, which may reach the loopback routes cross-origin. */
const DESKTOP_PAGE_ORIGIN = 'dsh-app://app'

// ---------------------------------------------------------------- templates

/**
 * Plans are described by templates, not by code: `providers/*.json` ship with
 * the package, and `$DSH_HOME/storages/quota-panel/templates.json` holds the
 * ones the user wrote. Adding a plan is a file, not a release.
 */
const BUILTIN_DIR = new URL('./providers/', import.meta.url)

/**
 * The endpoint that answered last, per template. A key generation served from
 * more than one host answers on only one of them, so remembering the winner
 * keeps later polls to a single request.
 */
const answeredEndpoint = new Map()

const builtinCache = new Map()
let customCache = { stamp: undefined, file: { providers: {} } }

function storageFile() {
  const home = process.env.DSH_HOME || path.join(homedir(), '.dsh')
  return path.join(home, 'storages', STORE_SCOPE, 'templates.json')
}

/** The shipped templates, validated once per process. */
function builtinTemplates() {
  if (builtinCache.size > 0) return builtinCache
  let names = []
  try {
    names = readdirSync(BUILTIN_DIR).filter((name) => name.endsWith('.json'))
  } catch {
    names = []
  }
  for (const name of names.sort()) {
    let raw
    try {
      raw = JSON.parse(readFileSync(new URL(name, BUILTIN_DIR), 'utf8'))
    } catch {
      continue
    }
    try {
      const template = validateTemplate(raw)
      builtinCache.set(template.id, { ...template, source: 'builtin' })
    } catch {
      // A shipped template that does not validate is a packaging error; the
      // remaining plans still work.
    }
  }
  return builtinCache
}

/** The custom template file as written, re-read only when it changed. */
function customFile() {
  const file = storageFile()
  let stamp = 'missing'
  try {
    const info = statSync(file)
    stamp = `${info.mtimeMs}:${info.size}`
  } catch {
    stamp = 'missing'
  }
  if (stamp === customCache.stamp) return customCache.file
  let parsed = { providers: {} }
  if (stamp !== 'missing') {
    try {
      const raw = JSON.parse(readFileSync(file, 'utf8'))
      if (raw !== null && typeof raw === 'object' && raw.providers !== null && typeof raw.providers === 'object') {
        parsed = raw
      }
    } catch {
      // An unreadable file reads as no custom templates; saving rewrites it.
    }
  }
  customCache = { stamp, file: parsed }
  return parsed
}

function writeCustomFile(next) {
  const file = storageFile()
  mkdirSync(path.dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`)
  renameSync(temp, file)
  customCache = { stamp: undefined, file: next }
}

/** Every plan this plugin can read: the shipped templates plus the custom ones. */
function providers() {
  const map = new Map(builtinTemplates())
  const file = customFile()
  for (const [id, raw] of Object.entries(file.providers)) {
    try {
      const template = validateTemplate(raw)
      if (template.id !== id) continue
      map.set(id, { ...template, source: 'custom' })
    } catch {
      // Reported by invalidTemplates(); the page shows which plan is broken.
    }
  }
  return map
}

/** Custom templates that do not satisfy the format, with the reason. */
function invalidTemplates() {
  const invalid = []
  for (const [id, raw] of Object.entries(customFile().providers)) {
    try {
      const template = validateTemplate(raw)
      if (template.id !== id) invalid.push({ id, code: 'bad-template', detail: `id must be "${id}"` })
    } catch (cause) {
      invalid.push({
        id,
        code: cause instanceof TemplateFailure ? cause.code : 'bad-template',
        detail: cause instanceof TemplateFailure ? cause.detail : undefined,
      })
    }
  }
  return invalid
}

/** Services this plugin cannot work without: the route carrier and the credential store. */
export const inject = ['webServer', 'credentials']

export function apply(ctx) {
  const webServer = ctx.get('webServer')
  const credentials = ctx.get('credentials')
  // Optional: the model catalog and the profile configuration editor turn the
  // saved-key list into a default-model switch. A profile without them keeps
  // the quota widget and answers these routes with a readable error. Both are
  // read per request, not once here: this plugin declares neither as an
  // injection, so either service may register after this fiber activates.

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
        path: ROUTE_RAW,
        resource: async (request) => jsonResponse(await readRaw(credentials, queryEntry(request)), 200, request),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_PROVIDERS,
        resource: async (request) => jsonResponse(readProviders(), 200, request),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_TEMPLATE,
        handler: (request, response) => handleWrite(request, response, async (input) => saveTemplate(input)),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_TEMPLATE_CLEAR,
        handler: (request, response) => handleWrite(request, response, async (input) => clearTemplate(credentials, input)),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_TEMPLATE_TEST,
        handler: (request, response) =>
          handleWrite(request, response, async (input) => testTemplate(credentials, input)),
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
      webServer.register({
        kind: 'exact',
        path: ROUTE_MODELS,
        resource: async (request) =>
          jsonResponse(await readModelCatalog(ctx.get('llm'), ctx.get('configEditor')), 200, request),
      }),
      webServer.register({
        kind: 'exact',
        path: ROUTE_DEFAULT,
        handler: (request, response) =>
          handleWrite(request, response, (input) => saveDefaultModel(ctx.get('configEditor'), input)),
      }),
    ]
    return () => {
      for (const dispose of disposers) dispose()
    }
  }, 'quota-panel: loopback routes')
}

// ----------------------------------------------------------- default models

/**
 * The plan one registered LLM provider route serves. The quota plans and the
 * adapter routes need not share an id (`minimax` keys run on the `minimax-cn`
 * route), so every route whose id is the plan or starts with `<plan>-` counts.
 */
function planOfProvider(providerId) {
  for (const plan of providers().keys()) {
    if (providerId === plan || providerId.startsWith(`${plan}-`)) return plan
  }
  return undefined
}

/** The profile's uniquely addressable root entries, keyed by Loader entry id. */
function rootEntries(configEditor) {
  const entries = new Map()
  for (const entry of configEditor.entries()) {
    const id = entry.options === undefined ? undefined : entry.options.id
    if (typeof id === 'string') entries.set(id, entry)
  }
  return entries
}

/** The preset new sessions start on: the saved selection, else the deployment default. */
function selectedPresetId(entries) {
  const registry = entries.get('agent-preset-registry')
  const config = registry === undefined ? undefined : registry.options.config
  if (config !== null && typeof config === 'object') {
    if (typeof config.selectedDefault === 'string' && config.selectedDefault !== '') return config.selectedDefault
    if (typeof config.default === 'string' && config.default !== '') return config.default
  }
  return 'standard'
}

/** The Loader entry declaring one preset, by row id or by its declared identity. */
function presetEntry(entries, presetId) {
  const byId = entries.get(`preset-${presetId}`)
  if (byId !== undefined) return byId
  for (const entry of entries.values()) {
    const config = entry.options.config
    if (entry.options.name === '@deepseek-ai/dsh-agent-preset'
      && config !== null && typeof config === 'object' && config.id === presetId) {
      return entry
    }
  }
  return undefined
}

/** Group rows keep their children in a `config` array; collect every row with this id. */
function findPluginRows(rows, id) {
  const found = []
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row === null || typeof row !== 'object') continue
    if (row.id === id) found.push(row)
    if (Array.isArray(row.config)) found.push(...findPluginRows(row.config, id))
  }
  return found
}

/** The configured defaults, as the page displays them. */
function readDefaults(configEditor) {
  if (configEditor === undefined) return { available: false, preset: undefined, sub: null }
  try {
    const entries = rootEntries(configEditor)
    const presetId = selectedPresetId(entries)
    const entry = presetEntry(entries, presetId)

    const plugins = entry === undefined || entry.options.config === undefined ? undefined : entry.options.config.plugins
    const rows = findPluginRows(plugins, 'tool-subagent')
    const agentOptions = rows.length === 0 || rows[0].config === undefined ? undefined : rows[0].config.agentOptions
    const sub = agentOptions !== null && typeof agentOptions === 'object'
      && typeof agentOptions.provider === 'string' && typeof agentOptions.model === 'string'
      ? { provider: agentOptions.provider, model: agentOptions.model, preset: presetId }
      : null

    return { available: true, preset: presetId, presetConfigured: entry !== undefined, sub }
  } catch {
    // A profile whose configuration cannot be read has no defaults to show;
    // the model catalog still answers with the plans it knows.
    return { available: false, preset: undefined, sub: null }
  }
}

/**
 * Every model the plans can use, grouped by plan and adapter route.
 *
 * The catalog never throws: a rejected route reaches the page as an empty
 * 400, which reads as "this plan has no models" and hides the real cause. A
 * failure answers an error code the page words instead.
 */
async function readModelCatalog(llm, configEditor) {
  const plans = {}
  for (const plan of providers().keys()) plans[plan] = []
  const defaults = readDefaults(configEditor)
  if (llm === undefined) return { ok: false, code: 'no-llm', plans, defaults }

  let routes
  try {
    routes = await llm.listProviders()
  } catch {
    return { ok: false, code: 'no-llm', plans, defaults }
  }

  try {
    for (const route of routes) {
      const plan = planOfProvider(route.id)
      const group = plan === undefined ? undefined : plans[plan]
      if (group === undefined) continue
      let models = []
      try {
        const listed = await withTimeout(llm.listModels(route.id), 6000)
        models = Array.isArray(listed) ? listed.map((model) => ({ id: model.id, name: model.name })) : []
      } catch {
        models = []
      }
      group.push({ provider: route.id, name: route.name, models })
    }
  } catch (cause) {
    return { ok: false, code: 'catalog-failed', detail: String(cause), plans, defaults }
  }
  return { ok: true, plans, defaults }
}

/** Resolve after the promise or the deadline, whichever settles first. */
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(undefined), ms)
    if (typeof timer.unref === 'function') timer.unref()
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (failure) => {
        clearTimeout(timer)
        reject(failure)
      },
    )
  })
}

/**
 * Write the subagent default model. It is `agentOptions` on the default
 * preset's `tool-subagent` row. The preset edit changes that one key and writes
 * the rest of the declaration back untouched, because a preset override
 * replaces the complete child list.
 *
 * The main agent's default is not written here: it is the profile's
 * `agent-default-model` row, and the chat model picker rewrites that row on
 * every manual model selection, so a value written by this plugin would not
 * survive the next pick.
 */
async function saveDefaultModel(configEditor, input) {
  if (configEditor === undefined) throw routeError('no-config-editor', 503)
  const target = input.target
  const provider = typeof input.provider === 'string' ? input.provider.trim() : ''
  const model = typeof input.model === 'string' ? input.model.trim() : ''
  if (target !== 'sub') throw routeError('unknown-target', 400)
  if (provider === '' || model === '') throw routeError('missing-model', 400)

  const entries = rootEntries(configEditor)
  const presetId = selectedPresetId(entries)
  const entry = presetEntry(entries, presetId)
  if (entry === undefined) throw routeError('no-preset', 404)
  await configEditor.edit(entry, (current) => {
    const plugins = Array.isArray(current.plugins) ? structuredClone(current.plugins) : []
    const rows = findPluginRows(plugins, 'tool-subagent')
    if (rows.length === 0) throw routeError('no-subagent-tool', 404)
    for (const row of rows) {
      const config = row.config !== null && typeof row.config === 'object' ? { ...row.config } : {}
      const previous = config.agentOptions !== null && typeof config.agentOptions === 'object'
        ? { ...config.agentOptions }
        : {}
      delete previous.reasoningEffort
      config.agentOptions = { ...previous, provider, model }
      row.config = config
    }
    return { ...current, plugins }
  })
  return { ok: true, defaults: readDefaults(configEditor) }
}

// -------------------------------------------------------------------- entries

/** One saved key: name is optional, an empty name means "use the plan name". */
function normalizeEntry(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  if (typeof raw.id !== 'string' || raw.id === '') return undefined
  // `env:` ids are virtual entries built from the profile credential.
  if (raw.id.startsWith('env:')) return undefined
  if (!providers().has(raw.provider)) return undefined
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
  for (const [provider, template] of providers()) {
    if (template.keyEnv === undefined) continue
    if (stored.some((entry) => entry.provider === provider)) continue
    const envKey = await resolveEnv(credentials, template.keyEnv)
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
    const template = providers().get(provider)
    if (template === undefined || template.keyEnv === undefined) return undefined
    const apiKey = await resolveEnv(credentials, template.keyEnv)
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

  const template = providers().get(entry.provider)
  if (template === undefined) {
    return { ok: false, entry: entry.id, provider: entry.provider, code: 'no-template' }
  }

  const result = await fetchTemplate(template, entry.apiKey, {
    preferredUrl: answeredEndpoint.get(template.id),
  })
  if (result.ok !== true) {
    return { ok: false, entry: entry.id, provider: entry.provider, code: result.code, status: result.status }
  }
  answeredEndpoint.set(template.id, result.url)
  return { ok: true, entry: entry.id, provider: entry.provider, meters: result.meters, fetchedAt: Date.now() }
}

/** The upstream body itself: the page's template author needs to see what to point at. */
async function readRaw(credentials, entryId) {
  const entry = await resolveEntry(credentials, entryId)
  if (entry === undefined) return { ok: false, code: entryId === '' ? 'not-configured' : 'entry-missing' }
  const template = providers().get(entry.provider)
  if (template === undefined) return { ok: false, code: 'no-template' }

  const result = await fetchTemplate(template, entry.apiKey, {
    preferredUrl: answeredEndpoint.get(template.id),
  })
  if (result.ok !== true) return { ok: false, code: result.code, status: result.status }
  return { ok: true, entry: entry.id, provider: entry.provider, raw: result.raw }
}

// ----------------------------------------------------------------- templates

function readProviders() {
  return {
    ok: true,
    providers: [...providers().values()].map(templateSummary),
    invalid: invalidTemplates(),
  }
}

/** Store one custom template, keeping the author's text as it was written. */
function saveTemplate(input) {
  const template = validateInputTemplate(input)
  const file = customFile()
  const next = { ...file, providers: { ...file.providers, [template.id]: template.raw } }
  writeCustomFile(next)
  return { ok: true, id: template.id, state: readProviders() }
}

async function clearTemplate(credentials, input) {
  const id = typeof input.id === 'string' ? input.id : ''
  if (id === '') throw routeError('missing-template', 400)
  const file = customFile()
  if (!(id in file.providers)) throw routeError('template-missing', 404)

  // Deleting a plan that still has saved keys would leave those keys unreachable,
  // because an entry whose plan is unknown is dropped from the list.
  const entries = await readEntries(credentials)
  const used = entries.filter((entry) => entry.provider === id).length
  if (used > 0 && input.force !== true) {
    const error = routeError('template-in-use', 409)
    error.detail = String(used)
    throw error
  }

  const remaining = { ...file.providers }
  delete remaining[id]
  writeCustomFile({ ...file, providers: remaining })
  answeredEndpoint.delete(id)
  return { ok: true, state: readProviders() }
}

/** Try a template without saving it, which is the author's edit loop. */
async function testTemplate(credentials, input) {
  const template = validateInputTemplate(input)

  let apiKey = typeof input.apiKey === 'string' ? input.apiKey.trim() : ''
  if (apiKey === '') {
    const entry = await resolveEntry(credentials, typeof input.entry === 'string' ? input.entry : '')
    if (entry === undefined) throw routeError('entry-missing', 404)
    apiKey = entry.apiKey
  }

  const result = await fetchTemplate(template.value, apiKey, {
    preferredUrl: answeredEndpoint.get(template.id),
  })
  if (result.ok !== true) return { ok: false, code: result.code, status: result.status }
  return { ok: true, url: result.url, meters: result.meters, raw: result.raw }
}

/**
 * The template a write carried, either as JSON text or as an object, validated.
 * A rejected template reports the field that is wrong, not just "bad request".
 */
function validateInputTemplate(input) {
  let raw = input.template
  if (raw === undefined && typeof input.json === 'string') {
    if (Buffer.byteLength(input.json) > MAX_TEMPLATE_BYTES) throw routeError('template-too-large', 413)
    try {
      raw = JSON.parse(input.json)
    } catch {
      throw routeError('bad-json', 400)
    }
  }
  try {
    const value = validateTemplate(raw)
    return { value, id: value.id, raw }
  } catch (failure) {
    if (!(failure instanceof TemplateFailure)) throw failure
    const error = routeError(failure.code, 400)
    error.detail = failure.detail
    throw error
  }
}


// -------------------------------------------------------------------- writes

/** Create an entry, or update one entry's type, name, and (when given) key. */
async function saveEntry(credentials, input) {
  const providerId = input.provider
  if (typeof providerId !== 'string' || !providers().has(providerId)) {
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
    const detail = failure !== null && typeof failure === 'object' && typeof failure.detail === 'string'
      ? failure.detail
      : undefined
    writeJson(response, status, detail === undefined ? { ok: false, code } : { ok: false, code, detail }, request)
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
