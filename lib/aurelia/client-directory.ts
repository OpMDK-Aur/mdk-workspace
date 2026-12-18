import { onboardingDuration, type OnboardingDuration } from './onboarding-duration'
import type { AureliaClient } from './metrics'
import { isInternalAccount } from './metrics'
import { STALLED_AFTER_DAYS, daysSince, isClosedLost, matchOnboarding, normalizeName, type AureliaOnboardingData, type OnboardingMatch, type OnboardingStage } from './onboarding-shared'
import { evaluateClient, healthOf, type ClientActivity, type ClientConfig, type ClientHealth, type ControllerAlert } from './controller-shared'
import { SUBSCRIPTION_STATES, derivedSubscriptionState, latestSurvey, npsCategory, onboardingStatusOf, type NpsCategory, type OnboardingStatus, type OnboardingFollowup, type OnboardingProcess, type SubscriptionState, type Survey } from './followup-shared'

export type SignalKey = 'channel' | 'agents' | 'errors' | 'waweb'
export type ClientSignal = { key: SignalKey; count: number | null }

export const SIGNALS: Record<SignalKey, { icon: string; tone: 'red' | 'amber' | 'green'; label: string; description: string }> = {
  channel: { icon: 'chat_bubble_off', tone: 'red', label: 'Canal desconectado', description: 'WhatsApp sin ningún dispositivo activo' },
  agents: { icon: 'person_off', tone: 'red', label: 'Agentes desconectados', description: 'Sofía desactivada o Lucas inactivo / sin ejecutarse' },
  errors: { icon: 'sms_failed', tone: 'amber', label: 'Errores de envío', description: 'Mensajes que no se pudieron enviar' },
  waweb: { icon: 'outbound', tone: 'green', label: 'Usa WhatsApp Web', description: 'Envía mensajes por fuera de Aurelia' },
}
export const SIGNAL_ORDER: SignalKey[] = ['channel', 'agents', 'errors', 'waweb']

export function signalsFor(config: ClientConfig, alerts: ControllerAlert[]): ClientSignal[] {
  const codes = new Set(alerts.map((alert) => alert.code))
  const sofiaOff = codes.has('sofia_desactivada') ? Math.max(1, config.sofia.total - config.sofia.archived - config.sofia.active) : 0
  const lucasOff = codes.has('lucas_inactivo') || codes.has('lucas_sin_ejecucion') ? 1 : 0
  const signals: ClientSignal[] = []
  if (codes.has('whatsapp_desconectado')) signals.push({ key: 'channel', count: null })
  if (sofiaOff + lucasOff > 0) signals.push({ key: 'agents', count: sofiaOff + lucasOff })
  if (codes.has('errores_envio')) signals.push({ key: 'errors', count: null })
  if (codes.has('whatsapp_web_externo')) signals.push({ key: 'waweb', count: null })
  return signals
}

export type OnboardingState = 'in_progress' | 'completed' | 'none'
export type ClientOnboarding = {
  state: OnboardingState
  match: OnboardingMatch | null
  /** Posición de la etapa actual dentro de las etapas ordenadas (0-based), o null. */
  stageIndex: number | null
  daysInStage: number | null
  stalled: boolean
}

export function onboardingFor(match: OnboardingMatch | null, stages: OnboardingStage[], now = Date.now()): ClientOnboarding {
  if (!match) return { state: 'none', match: null, stageIndex: null, daysInStage: null, stalled: false }
  const index = match.stage ? stages.findIndex((stage) => stage.id === match.stage?.id) : -1
  const stageIndex = index >= 0 ? index : null
  const completed = stageIndex !== null && stageIndex === stages.length - 1
  const daysInStage = daysSince(match.stageAt ?? match.updatedAt, now)
  return { state: completed ? 'completed' : 'in_progress', match, stageIndex, daysInStage, stalled: !completed && !isClosedLost(match.status) && (daysInStage ?? 0) >= STALLED_AFTER_DAYS }
}

export type DirectoryRow = {
  client: AureliaClient
  config: ClientConfig
  activity: ClientActivity | null
  alerts: ControllerAlert[]
  /** Estado que se muestra: el manual si el equipo eligió uno, si no el calculado. */
  health: ClientHealth
  computedHealth: ClientHealth
  manualHealth: ClientHealth | null
  signals: ClientSignal[]
  onboarding: ClientOnboarding
  /** Última encuesta con nota (null si nunca respondió). */
  nps: (Survey & { index: number }) | null
  /** VPO / NPO; null si todavía no se marcó. */
  process: OnboardingProcess | null
  /** Según VPO / NPO y la fecha de cierre (ver `onboardingStatusOf`); null = sin VPO / NPO. */
  onboardingStatus: OnboardingStatus | null
  /** Estado de suscripción: el elegido por el equipo o, si no hay, el derivado de Aurelia. */
  subscription: { state: SubscriptionState; manual: boolean }
  /** Fecha de cancelación cargada cuando el estado es "Solicita cancelación". */
  cancelAt: string | null
  /** Rubro cargado por el equipo; null = sin cargar. */
  rubro: string | null
  /** Fecha de la primera reunión de onboarding cargada en el seguimiento. */
  onboardingStart: string | null
  /** De la primera reunión al cierre del onboarding; null si falta alguna de las dos. */
  onboardingDuration: OnboardingDuration | null
  /** Tareas del cliente que no llegaron a Resolución / Producción; null si no se cargaron. */
  pendingTasks: number | null
  /** Próxima reunión programada (hoy o después); null si no hay. */
  nextMeeting: UpcomingMeeting | null
}

/**
 * `time`, `start` y `end` solo vienen en las reuniones del calendario; con
 * ellas se sabe si la reunión ya terminó o está en curso (`inProgress`).
 */
export type UpcomingMeeting = {
  day: string
  label: string
  time?: string | null
  start?: string
  end?: string
  endTime?: string | null
  inProgress?: boolean
}

/**
 * Reuniones futuras por cliente: las fechas del seguimiento (primera reunión y
 * cierre) más, en `extra`, las del Google Calendar conectado. Con `now` se
 * descartan las del calendario que ya terminaron y se marcan las que están en curso.
 */
export function upcomingMeetings(followups: OnboardingFollowup[], today: string, extra: Array<UpcomingMeeting & { clientId: string }> = [], now?: string) {
  const byClient = new Map<string, UpcomingMeeting[]>()
  const add = (clientId: string, input: UpcomingMeeting) => {
    if (input.day < today) return
    if (now && input.end && input.end <= now) return
    const meeting = now && input.start && input.end ? { ...input, inProgress: input.start <= now } : input
    byClient.set(clientId, [...(byClient.get(clientId) ?? []), meeting])
  }
  for (const followup of followups) {
    if (followup.primeraReunion) add(followup.clientId, { day: followup.primeraReunion.slice(0, 10), label: 'Primera reunión' })
    if (followup.cierreOnboarding) add(followup.clientId, { day: followup.cierreOnboarding.slice(0, 10), label: 'Cierre de onboarding' })
  }
  for (const { clientId, ...meeting } of extra) add(clientId, meeting)
  for (const list of byClient.values()) list.sort((a, b) => Number(Boolean(b.inProgress)) - Number(Boolean(a.inProgress)) || a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? ''))
  return byClient
}

/** Cantidad de tareas abiertas (no en Resolución / Producción) por cliente. */
export function pendingTasksByClient(tasks: Array<{ clientId: string | null; etapa: string }>) {
  const counts = new Map<string, number>()
  for (const task of tasks) {
    if (!task.clientId || task.etapa === 'produccion') continue
    counts.set(task.clientId, (counts.get(task.clientId) ?? 0) + 1)
  }
  return counts
}

export function buildDirectoryRows({
  clients,
  onboarding,
  configByClient,
  activityByClient,
  activityHours,
  emptyConfig,
  emptyActivity,
  followupByClient = null,
  pendingTasks = null,
  meetingsByClient = null,
  now = Date.now(),
}: {
  clients: AureliaClient[]
  onboarding: AureliaOnboardingData
  configByClient: Record<string, ClientConfig> | null
  activityByClient: Record<string, ClientActivity> | null
  activityHours: number | null
  emptyConfig: () => ClientConfig
  emptyActivity: () => ClientActivity
  followupByClient?: Map<string, OnboardingFollowup> | null
  pendingTasks?: Map<string, number> | null
  meetingsByClient?: Map<string, UpcomingMeeting[]> | null
  now?: number
}): DirectoryRow[] {
  const visible = clients.filter((client) => !isInternalAccount(client))
  const stages = onboarding.available ? [...onboarding.stages].sort((a, b) => a.position - b.position) : []
  const matches = onboarding.available ? matchOnboarding(visible, onboarding).matches : new Map<string, OnboardingMatch>()
  return visible.map((client) => {
    const config = configByClient?.[client.id] ?? emptyConfig()
    const activity = activityByClient ? (activityByClient[client.id] ?? emptyActivity()) : null
    const alerts = configByClient ? evaluateClient(config, activity, activityHours, now) : []
    const followup = followupByClient?.get(client.id)
    const computedHealth = healthOf(alerts)
    const manualHealth = followup?.estadoManual ?? null
    return {
      client,
      config,
      activity,
      alerts,
      health: manualHealth ?? computedHealth,
      computedHealth,
      manualHealth,
      signals: signalsFor(config, alerts),
      onboarding: onboardingFor(matches.get(client.id) ?? null, stages, now),
      nps: latestSurvey(followup),
      process: followup?.procesoOnboarding ?? null,
      rubro: followup?.rubro ?? null,
      onboardingStart: followup?.primeraReunion ?? null,
      onboardingDuration: onboardingDuration(followup?.primeraReunion, followup?.cierreOnboarding),
      onboardingStatus: onboardingStatusOf(followup),
      subscription: { state: followup?.estadoSuscripcion ?? derivedSubscriptionState(client.status), manual: Boolean(followup?.estadoSuscripcion) },
      cancelAt: followup?.estadoSuscripcion === 'solicita_cancelacion' ? followup.fechaCancelacion : null,
      pendingTasks: pendingTasks ? pendingTasks.get(client.id) ?? 0 : null,
      nextMeeting: meetingsByClient?.get(client.id)?.[0] ?? null,
    }
  })
}

export type QuickView = 'all' | 'alerts' | 'onboarding'
export const QUICK_VIEWS: { id: QuickView; label: string; test: (row: DirectoryRow) => boolean }[] = [
  { id: 'all', label: 'Todos', test: () => true },
  { id: 'alerts', label: 'Con alertas', test: (row) => row.health !== 'ok' },
  { id: 'onboarding', label: 'En onboarding', test: (row) => row.onboarding.state === 'in_progress' && !isClosedLost(row.onboarding.match?.status ?? null) },
]
export const hasAlerts = QUICK_VIEWS.find((view) => view.id === 'alerts')!.test

export const REQUEST_STATES = ['solicita_cancelacion', 'solicita_bajar_plan', 'solicita_subir_plan'] as const satisfies readonly SubscriptionState[]
export type RequestState = (typeof REQUEST_STATES)[number]

export type DirectorySummary = Record<OnboardingStatus, number> & {
  total: number
  unset: number
  alerts: number
  /** Clientes en cada estado de solicitud y el valor mensual de sus planes. */
  requests: Record<RequestState, { count: number; mrr: number }>
}

const isRequestState = (state: SubscriptionState): state is RequestState => (REQUEST_STATES as readonly string[]).includes(state)

/** Totales de las tarjetas de arriba sobre las filas ya filtradas. */
export function directorySummary(rows: DirectoryRow[]): DirectorySummary {
  const summary: DirectorySummary = {
    total: rows.length,
    in_onboarding: 0,
    finished: 0,
    no_onboarding: 0,
    unset: 0,
    alerts: 0,
    requests: { solicita_cancelacion: { count: 0, mrr: 0 }, solicita_bajar_plan: { count: 0, mrr: 0 }, solicita_subir_plan: { count: 0, mrr: 0 } },
  }
  for (const row of rows) {
    if (row.onboardingStatus) summary[row.onboardingStatus] += 1
    else summary.unset += 1
    if (hasAlerts(row)) summary.alerts += 1
    const state = row.subscription.state
    if (isRequestState(state)) {
      summary.requests[state].count += 1
      summary.requests[state].mrr += row.client.planMonthlyPrice ?? row.client.mrr
    }
  }
  return summary
}

/** `count` y `mrr` incluyen las solicitudes de cancelación; `requested*` es esa parte. */
export type ChurnBucket = { count: number; mrr: number; requested: number; requestedMrr: number }
export type ChurnSummary = { withOnboarding: ChurnBucket; withoutOnboarding: ChurnBucket; unset: ChurnBucket }

/** Fecha en que cuenta como baja: la real o, si "Solicita cancelación", la fecha de cancelación cargada. */
function churnMoment(row: DirectoryRow, now: Date): { at: number; requested: boolean } | null {
  const { client } = row
  // La solicitud manda sobre la baja de Aurelia: se usa la fecha de cancelación cargada por el equipo.
  if (row.subscription.state === 'solicita_cancelacion') {
    if (row.cancelAt) return { at: new Date(`${row.cancelAt.slice(0, 10)}T12:00:00-03:00`).getTime(), requested: true }
    if (client.status !== 'churned') return { at: now.getTime(), requested: true }
  }
  if (client.status === 'churned') return client.churnedAt ? { at: new Date(client.churnedAt).getTime(), requested: false } : null
  return null
}

/**
 * Bajas del período (con fecha de baja dentro del rango) más los clientes en "Solicita cancelación".
 * Con onboarding = NPO; sin onboarding = VPO.
 * El MRR perdido es el valor mensual del plan (el `mrr` de un dado de baja ya es 0).
 */
export function churnSummary(rows: DirectoryRow[], range: { start: Date; end: Date }, now = new Date()): ChurnSummary {
  const empty = (): ChurnBucket => ({ count: 0, mrr: 0, requested: 0, requestedMrr: 0 })
  const summary: ChurnSummary = { withOnboarding: empty(), withoutOnboarding: empty(), unset: empty() }
  for (const row of rows) {
    const moment = churnMoment(row, now)
    if (!moment || !(moment.at >= range.start.getTime() && moment.at <= range.end.getTime())) continue
    const bucket = row.process === 'npo' ? summary.withOnboarding : row.process === 'vpo' ? summary.withoutOnboarding : summary.unset
    const amount = row.client.planMonthlyPrice ?? row.client.mrr
    bucket.count += 1
    bucket.mrr += amount
    if (moment.requested) {
      bucket.requested += 1
      bucket.requestedMrr += amount
    }
  }
  return summary
}

export const isQuickView = (value: unknown): value is QuickView => QUICK_VIEWS.some((view) => view.id === value)

export type StatusFilter = 'active' | 'churned' | 'all'
export type OnboardingFilter = 'all' | 'in' | 'out' | 'completed' | 'none' | 'vpo' | 'npo' | 'no_process'
export type OnboardingStatusFilter = 'all' | OnboardingStatus | 'unset'
export type ProcessFilter = 'all' | OnboardingProcess | 'none'
export type NpsFilter = 'all' | NpsCategory | 'none'

export type DirectoryFilters = {
  search: string
  status: StatusFilter
  /** Estado de la suscripción elegido por el equipo (o derivado de Aurelia). */
  /** Estados de suscripción elegidos; vacío = todos. */
  subscriptions: SubscriptionState[]
  /** Estado del cliente (el fijado a mano o el calculado por las alertas). */
  health: ClientHealth | 'all'
  /** En onboarding / finalizado / sin onboarding, según VPO / NPO y la fecha de cierre. */
  onboardingStatus: OnboardingStatusFilter
  process: ProcessFilter
  nps: NpsFilter
  onboarding: OnboardingFilter
  excludeTrial: boolean
  minAmount: string
  maxAmount: string
  createdFrom: string
  createdTo: string
  activatedFrom: string
  activatedTo: string
  churnedFrom: string
  churnedTo: string
  /** Etapas de onboarding elegidas; vacío = todas. */
  stageIds: string[]
  /** Responsables elegidos (nombre, o `UNASSIGNED` para sin asignar); vacío = todos. */
  assignees: string[]
}

export const UNASSIGNED = '__sin_asignar__'
/** Responsable de la oportunidad de onboarding; si el nombre no se resolvió, el id del usuario. */
export const assigneeOf = (row: Pick<DirectoryRow, 'onboarding'>) => {
  const assignee = row.onboarding.match?.assignee
  return assignee ? assignee.name ?? `Usuario ${assignee.id.slice(0, 6)}` : null
}
/** Responsables presentes en las filas, ordenados, para las opciones del filtro. */
export const assigneeOptions = (rows: DirectoryRow[]) => {
  const names = [...new Set(rows.map(assigneeOf).filter((name): name is string => Boolean(name)))].sort((a, b) => a.localeCompare(b, 'es'))
  return [...names.map((name) => ({ id: name, label: name })), { id: UNASSIGNED, label: 'Sin asignar' }]
}

export const DEFAULT_FILTERS: DirectoryFilters = {
  search: '',
  status: 'active',
  subscriptions: [],
  health: 'all',
  onboardingStatus: 'all',
  process: 'all',
  nps: 'all',
  onboarding: 'all',
  excludeTrial: true,
  minAmount: '',
  maxAmount: '',
  createdFrom: '',
  createdTo: '',
  activatedFrom: '',
  activatedTo: '',
  churnedFrom: '',
  churnedTo: '',
  stageIds: [],
  assignees: [],
}

/** Filtros de "Más filtros": los que se muestran como etiquetas removibles. */
export const ADVANCED_FILTER_KEYS = [
  'health',
  'onboardingStatus',
  'subscriptions',
  'nps',
  'onboarding',
  'process',
  'assignees',
  'stageIds',
  'minAmount',
  'maxAmount',
  'createdFrom',
  'createdTo',
  'activatedFrom',
  'activatedTo',
  'churnedFrom',
  'churnedTo',
] as const
export type AdvancedFilterKey = (typeof ADVANCED_FILTER_KEYS)[number]
export const isFilterApplied = (filters: DirectoryFilters, key: AdvancedFilterKey) => {
  const value = filters[key]
  return Array.isArray(value) ? value.length > 0 : value !== DEFAULT_FILTERS[key]
}

const day = (value: string | null) => (value ? value.slice(0, 10) : null)
const inRange = (value: string | null, from: string, to: string) => {
  if (!from && !to) return true
  const date = day(value)
  return Boolean(date && (!from || date >= from) && (!to || date <= to))
}
const toAmount = (value: string) => (value.trim() === '' ? null : Number(value))

export function matchesFilters(row: DirectoryRow, filters: DirectoryFilters): boolean {
  const { client, onboarding } = row
  if (filters.search) {
    const query = normalizeName(filters.search)
    if (query && !normalizeName(`${client.name} ${client.email ?? ''}`).includes(query)) return false
  }
  if (filters.status === 'active' && client.status === 'churned') return false
  if (filters.status === 'churned' && client.status !== 'churned') return false
  if (filters.excludeTrial && client.status === 'trial') return false
  if (filters.subscriptions.length > 0 && !filters.subscriptions.includes(row.subscription.state)) return false
  if (filters.health !== 'all' && row.health !== filters.health) return false
  if (filters.process !== 'all' && row.process !== (filters.process === 'none' ? null : filters.process)) return false
  if (filters.nps !== 'all') {
    const category = row.nps?.nota == null ? 'none' : npsCategory(row.nps.nota)
    if (category !== filters.nps) return false
  }

  if (filters.onboarding === 'in' && onboarding.state !== 'in_progress') return false
  if (filters.onboarding === 'out' && onboarding.state === 'in_progress') return false
  if (filters.onboarding === 'completed' && onboarding.state !== 'completed') return false
  if (filters.onboardingStatus !== 'all' && row.onboardingStatus !== (filters.onboardingStatus === 'unset' ? null : filters.onboardingStatus)) return false
  if (filters.onboarding === 'none' && onboarding.state !== 'none') return false
  if (filters.onboarding === 'vpo' && row.process !== 'vpo') return false
  if (filters.onboarding === 'npo' && row.process !== 'npo') return false
  if (filters.onboarding === 'no_process' && row.process !== null) return false
  if (filters.stageIds.length > 0 && !filters.stageIds.includes(onboarding.match?.stage?.id ?? '')) return false
  if (filters.assignees.length > 0 && !filters.assignees.includes(assigneeOf(row) ?? UNASSIGNED)) return false

  const min = toAmount(filters.minAmount)
  const max = toAmount(filters.maxAmount)
  if (min !== null || max !== null) {
    const amount = client.planMonthlyPrice
    if (amount === null) return false
    if (min !== null && Number.isFinite(min) && amount < min) return false
    if (max !== null && Number.isFinite(max) && amount > max) return false
  }

  return (
    inRange(client.startedAt, filters.createdFrom, filters.createdTo) &&
    inRange(client.activatedAt, filters.activatedFrom, filters.activatedTo) &&
    inRange(client.churnedAt, filters.churnedFrom, filters.churnedTo)
  )
}

const HEALTH_RANK: Record<ClientHealth, number> = { critical: 0, warning: 1, setup: 2, ok: 3 }

export const SORT_KEYS = [
  { id: 'default', label: 'Prioridad (estado y alertas)' },
  { id: 'name', label: 'Cliente' },
  { id: 'health', label: 'Estado del cliente' },
  { id: 'subscription', label: 'Estado de suscripción' },
  { id: 'process', label: 'VPO / NPO' },
  { id: 'nps', label: 'Último NPS' },
] as const
export type SortKey = (typeof SORT_KEYS)[number]['id']
export type SortState = { key: SortKey; dir: 'asc' | 'desc' }
export const DEFAULT_SORT: SortState = { key: 'default', dir: 'asc' }

const SUBSCRIPTION_RANK = new Map(SUBSCRIPTION_STATES.map((state, index) => [state.id, index]))
const PROCESS_RANK: Record<OnboardingProcess, number> = { vpo: 0, npo: 1 }

/** Valor de orden de cada columna; null = sin dato, va siempre al final. */
function sortValue(row: DirectoryRow, key: Exclude<SortKey, 'default' | 'name'>): number | null {
  switch (key) {
    case 'health':
      return HEALTH_RANK[row.health]
    case 'subscription':
      return SUBSCRIPTION_RANK.get(row.subscription.state) ?? null
    case 'process':
      return row.process ? PROCESS_RANK[row.process] : null
    case 'nps':
      return row.nps?.nota ?? null
  }
}

const byName = (a: DirectoryRow, b: DirectoryRow) => a.client.name.localeCompare(b.client.name, 'es')
const byPriority = (a: DirectoryRow, b: DirectoryRow) => HEALTH_RANK[a.health] - HEALTH_RANK[b.health] || b.signals.length - a.signals.length || byName(a, b)

export function sortRows(rows: DirectoryRow[], sort: SortState = DEFAULT_SORT) {
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...rows].sort((a, b) => {
    if (sort.key === 'default') return byPriority(a, b)
    if (sort.key === 'name') return sign * byName(a, b)
    const left = sortValue(a, sort.key)
    const right = sortValue(b, sort.key)
    if (left === null || right === null) return left === right ? byName(a, b) : left === null ? 1 : -1
    return sign * (left - right) || byName(a, b)
  })
}

export type StageColumn = { stage: OnboardingStage | null; rows: DirectoryRow[]; mrr: number }

/** Etapas del CRM que no se muestran como columna en la vista por etapa (SOPORTE TRABADO, ONBOARDING TRABADO). */
export const isHiddenBoardStage = (stage: Pick<OnboardingStage, 'name'>) => /trabad/i.test(normalizeName(stage.name))

export const rowStageId = (row: DirectoryRow) => row.onboarding.match?.stage?.id ?? row.onboarding.match?.stageId ?? null

/**
 * Columnas de la vista por etapa: una por etapa del pipeline de onboarding (en su orden) y, al final,
 * "Sin etapa" para quienes no tienen oportunidad o están en una etapa que ya no existe. Mantiene el orden de `rows`.
 */
export function groupByStage(rows: DirectoryRow[], stages: OnboardingStage[]): StageColumn[] {
  const columns: StageColumn[] = stages.map((stage) => ({ stage, rows: [], mrr: 0 }))
  const byId = new Map(columns.map((column) => [column.stage?.id, column]))
  const unstaged: StageColumn = { stage: null, rows: [], mrr: 0 }
  for (const row of rows) {
    const column = byId.get(rowStageId(row) ?? undefined) ?? unstaged
    column.rows.push(row)
    column.mrr += row.client.mrr
  }
  return [...columns, unstaged]
}
