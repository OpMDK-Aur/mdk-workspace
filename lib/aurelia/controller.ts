import 'server-only'
import { createCrmClient } from '@/lib/supabase/crm'
import {
  EXTERNAL_METADATA_KEYS,
  accumulateMessage,
  emptyClientActivity,
  emptyClientConfig,
  latest,
  type ActivityWindowHours,
  type ClientActivity,
  type ClientConfig,
  type ControllerActivityData,
  type ControllerConfigData,
  type MessageRow,
  type SourceStatus,
} from './controller-shared'
import { CRM_PAGE_SIZE, fetchById } from './crm-paging'
import { cachedLoad, timed } from './server-cache'
import { AURELIA_SUPABASE_PAUSED, pausedData } from './supabase-pause'

// Todas las lecturas van por PostgREST con la clave publicable del CRM: cada
// request corre con el statement_timeout del rol (3 s por defecto en Supabase),
// en páginas chicas y de a una por vez, siempre con columnas explícitas.
const PAGE_SIZE = CRM_PAGE_SIZE
const MAX_CONFIG_ROWS = 20_000
const MAX_MESSAGE_ROWS = 30_000
const MAX_OPPORTUNITY_ROWS = 10_000
const CACHE_TTL_MS = 5 * 60_000
const MIN_FORCE_INTERVAL_MS = 60_000

type Crm = ReturnType<typeof createCrmClient>
type Row = Record<string, unknown>
type PageResult = { data: unknown[] | null; error: { message: string } | null }

const str = (value: unknown) => (typeof value === 'string' && value ? value : null)
const ok = (truncated = false): SourceStatus => ({ ok: true, error: null, truncated })
const failed = (error: unknown): SourceStatus => ({ ok: false, error: error instanceof Error ? error.message : String(error), truncated: false })

/**
 * Recorre una tabla grande de la más reciente a la más vieja con paginación por
 * clave (created_at, id), sin OFFSET, y corta al llegar a `max` filas.
 */
async function scanRecent(build: (cursor: { createdAt: string; id: string } | null) => PromiseLike<PageResult>, max: number) {
  const rows: Row[] = []
  let cursor: { createdAt: string; id: string } | null = null
  while (rows.length < max) {
    const { data, error } = await build(cursor)
    if (error) throw new Error(error.message)
    const page = (data ?? []) as Row[]
    rows.push(...page)
    if (page.length < PAGE_SIZE) return { rows, truncated: false }
    const last = page[page.length - 1]
    cursor = { createdAt: String(last.created_at), id: String(last.id) }
  }
  return { rows, truncated: true }
}

const beforeCursor = (cursor: { createdAt: string; id: string }) =>
  `created_at.lt."${cursor.createdAt}",and(created_at.eq."${cursor.createdAt}",id.lt."${cursor.id}")`

function configFor(map: Record<string, ClientConfig>, clientId: unknown) {
  const id = str(clientId) ?? (typeof clientId === 'number' ? String(clientId) : null)
  if (!id) return null
  map[id] ??= emptyClientConfig()
  return map[id]
}

async function loadSection(name: string, sources: Record<string, SourceStatus>, run: () => Promise<{ truncated: boolean }>) {
  try {
    const { truncated } = await run()
    sources[name] = ok(truncated)
  } catch (error) {
    sources[name] = failed(error)
  }
}

type ConfigResult = ControllerConfigData | { available: false; message: string }

/** Estado de los agentes por cliente, compartido unos minutos entre visitas (ver server-cache). */
export function getControllerConfig(): Promise<ConfigResult> {
  if (AURELIA_SUPABASE_PAUSED) return Promise.resolve(pausedData)
  return cachedLoad('configuración de agentes', loadControllerConfig, {
    shouldCache: (data) => !('available' in data) && Object.values(data.sources).every((source) => source.ok),
  })
}

async function loadControllerConfig(): Promise<ConfigResult> {
  let crm: Crm
  try {
    crm = createCrmClient()
  } catch (error) {
    return { available: false, message: error instanceof Error ? error.message : 'No se pudo conectar con el CRM de Aurelia.' }
  }

  const byClient: Record<string, ClientConfig> = {}
  const sources: Record<string, SourceStatus> = {}
  const scanTable = (table: string, columns: string) =>
    timed(table, () => fetchById<Row>((afterId) => {
      const query = crm.from(table).select(columns).order('id').limit(CRM_PAGE_SIZE)
      return afterId ? query.gt('id', afterId) : query
    }, MAX_CONFIG_ROWS), (result) => result.rows.length)

  await Promise.all([
    loadSection('sofia', sources, async () => {
      const result = await scanTable('agent_conversationals', 'id,client_id,is_active,is_archived,config_at')
      for (const row of result.rows) {
        const config = configFor(byClient, row.client_id)
        if (!config) continue
        config.sofia.total += 1
        if (row.is_archived === true) config.sofia.archived += 1
        if (row.is_active === true && row.is_archived !== true) config.sofia.active += 1
        config.sofia.lastConfigAt = latest(config.sofia.lastConfigAt, str(row.config_at))
      }
      return result
    }),
    loadSection('lucas', sources, async () => {
      const result = await scanTable('agent_conversation_analysis', 'id,client_id,is_active,tags_is_active,opportunities_move_is_active,qualify_is_active')
      for (const row of result.rows) {
        const config = configFor(byClient, row.client_id)
        if (!config) continue
        const active = row.is_active === true
        config.lucas.configured = true
        config.lucas.active ||= active
        config.lucas.tags ||= active && row.tags_is_active === true
        config.lucas.opportunitiesMove ||= active && row.opportunities_move_is_active === true
        config.lucas.qualify ||= active && row.qualify_is_active === true
      }
      return result
    }),
    loadSection('lucasResults', sources, async () => {
      const result = await scanTable('agent_conversation_analysis_result', 'id,client_id,tags_at,opportunities_at,qualify_at')
      for (const row of result.rows) {
        const config = configFor(byClient, row.client_id)
        if (!config) continue
        config.lucas.tagsAt = latest(config.lucas.tagsAt, str(row.tags_at))
        config.lucas.opportunitiesAt = latest(config.lucas.opportunitiesAt, str(row.opportunities_at))
        config.lucas.qualifyAt = latest(config.lucas.qualifyAt, str(row.qualify_at))
      }
      return result
    }),
    loadSection('lucasOpportunities', sources, async () => {
      const result = await scanTable('agent_conversation_analysis_opportunities', 'id,client_id')
      for (const row of result.rows) {
        const config = configFor(byClient, row.client_id)
        if (config) config.lucas.autoOpportunities = true
      }
      return result
    }),
    loadSection('devices', sources, async () => {
      const result = await scanTable('gowa_devices', 'id,client_id,state')
      for (const row of result.rows) {
        const config = configFor(byClient, row.client_id)
        if (!config) continue
        const state = String(row.state ?? 'sin estado').toLowerCase()
        config.devices.total += 1
        if (state === 'open') config.devices.open += 1
        config.devices.states[state] = (config.devices.states[state] ?? 0) + 1
      }
      return result
    }),
  ])

  return { byClient, sources: sources as ControllerConfigData['sources'], generatedAt: new Date().toISOString() }
}

const MESSAGE_COLUMNS = ['id', 'client_id', 'sender_agent', 'status', 'direction', 'created_at', ...EXTERNAL_METADATA_KEYS.map((key) => `meta_${key}:metadata->>${key}`)].join(',')

async function computeActivity(hours: ActivityWindowHours): Promise<ControllerActivityData> {
  let crm: Crm
  try {
    crm = createCrmClient()
  } catch (error) {
    return { available: false, message: error instanceof Error ? error.message : 'No se pudo conectar con el CRM de Aurelia.' }
  }

  const since = new Date(Date.now() - hours * 3_600_000).toISOString()
  const byClient: Record<string, ClientActivity> = {}
  const statusCounts: Record<string, number> = {}
  const activityFor = (clientId: unknown) => {
    const id = clientId === null || clientId === undefined ? null : String(clientId)
    if (!id) return null
    byClient[id] ??= emptyClientActivity()
    return byClient[id]
  }

  let messages: SourceStatus
  let coveredFrom: string | null = null
  let scannedMessages = 0
  try {
    const result = await scanRecent((cursor) => {
      let query = crm.from('messages').select(MESSAGE_COLUMNS).gte('created_at', since)
      if (cursor) query = query.or(beforeCursor(cursor))
      return query.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE_SIZE)
    }, MAX_MESSAGE_ROWS)
    for (const row of result.rows as MessageRow[]) {
      const status = String(row.status ?? 'sin estado').toLowerCase()
      statusCounts[status] = (statusCounts[status] ?? 0) + 1
      const activity = activityFor(row.client_id)
      if (activity) accumulateMessage(activity, row)
    }
    scannedMessages = result.rows.length
    coveredFrom = result.truncated ? str(result.rows[result.rows.length - 1]?.created_at) : since
    messages = ok(result.truncated)
  } catch (error) {
    messages = failed(error)
  }

  let opportunities: SourceStatus
  try {
    const result = await scanRecent((cursor) => {
      let query = crm.from('opportunities').select('id,client_id,created_at').eq('source', 'auto').gte('created_at', since)
      if (cursor) query = query.or(beforeCursor(cursor))
      return query.order('created_at', { ascending: false }).order('id', { ascending: false }).limit(PAGE_SIZE)
    }, MAX_OPPORTUNITY_ROWS)
    for (const row of result.rows) {
      const activity = activityFor(row.client_id)
      if (activity) activity.autoOpportunities += 1
    }
    opportunities = ok(result.truncated)
  } catch (error) {
    opportunities = failed(error)
  }

  return {
    available: true,
    hours,
    since,
    coveredFrom,
    scannedMessages,
    statusCounts,
    byClient,
    sources: { messages, opportunities },
    generatedAt: new Date().toISOString(),
  }
}

// Evita que varias pestañas o refrescos repitan el mismo recorrido de `messages`.
const activityCache = new Map<ActivityWindowHours, { at: number; promise: Promise<ControllerActivityData> }>()

export function getControllerActivity(hours: ActivityWindowHours, { force = false } = {}): Promise<ControllerActivityData> {
  if (AURELIA_SUPABASE_PAUSED) return Promise.resolve(pausedData)
  const cached = activityCache.get(hours)
  const age = cached ? Date.now() - cached.at : Number.POSITIVE_INFINITY
  if (cached && age < (force ? MIN_FORCE_INTERVAL_MS : CACHE_TTL_MS)) return cached.promise
  const promise = computeActivity(hours)
  activityCache.set(hours, { at: Date.now(), promise })
  promise.then((data) => {
    if (!data.available) activityCache.delete(hours)
  })
  return promise
}
