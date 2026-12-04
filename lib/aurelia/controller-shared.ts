/** Lógica pura del Controller de actividad de Aurelia (sin acceso a la base). */

export const ACTIVITY_WINDOWS = [24, 72, 168] as const
export type ActivityWindowHours = (typeof ACTIVITY_WINDOWS)[number]

export const isActivityWindow = (value: number): value is ActivityWindowHours => (ACTIVITY_WINDOWS as readonly number[]).includes(value)

/** Estados de `messages.status` que cuentan como error de envío. */
export const ERROR_STATUSES = ['failed', 'error', 'undelivered', 'rejected']
/** Claves de `messages.metadata` que indican que el mensaje salió desde WhatsApp Web y no desde Aurelia. */
export const EXTERNAL_METADATA_KEYS = ['chat_id', 'chat_lid', 'from', 'from_lid'] as const
/** Días sin ejecución de Lucas a partir de los cuales se alerta. */
export const LUCAS_STALE_DAYS = 3

export type SourceStatus = { ok: boolean; error: string | null; truncated: boolean }

export type SofiaConfig = { total: number; active: number; archived: number; lastConfigAt: string | null }
export type LucasConfig = {
  configured: boolean
  active: boolean
  tags: boolean
  opportunitiesMove: boolean
  qualify: boolean
  autoOpportunities: boolean
  tagsAt: string | null
  opportunitiesAt: string | null
  qualifyAt: string | null
}
export type DevicesConfig = { total: number; open: number; states: Record<string, number> }

export type ClientConfig = { sofia: SofiaConfig; lucas: LucasConfig; devices: DevicesConfig }

export type ControllerConfigData = {
  byClient: Record<string, ClientConfig>
  sources: Record<'sofia' | 'lucas' | 'lucasResults' | 'lucasOpportunities' | 'devices', SourceStatus>
  generatedAt: string
}

export type ClientActivity = {
  inbound: number
  sofiaSent: number
  outbound: number
  external: number
  failed: number
  autoOpportunities: number
  lastInboundAt: string | null
  lastSofiaAt: string | null
  lastExternalAt: string | null
  lastFailedAt: string | null
}

export type ControllerActivityData =
  | { available: false; message: string }
  | {
      available: true
      hours: ActivityWindowHours
      since: string
      /** Mensaje más viejo analizado: si hubo corte por volumen, la ventana real empieza acá. */
      coveredFrom: string | null
      scannedMessages: number
      statusCounts: Record<string, number>
      byClient: Record<string, ClientActivity>
      sources: Record<'messages' | 'opportunities', SourceStatus>
      generatedAt: string
    }

export type AlertSeverity = 'critical' | 'warning' | 'info'
export type AlertCode =
  | 'whatsapp_desconectado'
  | 'errores_envio'
  | 'whatsapp_web_externo'
  | 'sofia_desactivada'
  | 'sin_sofia'
  | 'sofia_sin_actividad'
  | 'sin_mensajes'
  | 'lucas_inactivo'
  | 'lucas_sin_ejecucion'

export type ControllerAlert = { code: AlertCode; severity: AlertSeverity; title: string; detail: string }

export const ALERT_LABELS: Record<AlertCode, { title: string; severity: AlertSeverity; needsActivity: boolean }> = {
  whatsapp_desconectado: { title: 'WhatsApp desconectado', severity: 'critical', needsActivity: false },
  errores_envio: { title: 'Errores de envío', severity: 'critical', needsActivity: true },
  whatsapp_web_externo: { title: 'Usa WhatsApp Web', severity: 'warning', needsActivity: true },
  sofia_desactivada: { title: 'Sofía desactivada', severity: 'warning', needsActivity: false },
  sofia_sin_actividad: { title: 'Sofía sin actividad', severity: 'warning', needsActivity: true },
  sin_mensajes: { title: 'Sin mensajes', severity: 'warning', needsActivity: true },
  lucas_sin_ejecucion: { title: 'Lucas sin ejecutarse', severity: 'warning', needsActivity: false },
  sin_sofia: { title: 'Sin Sofía', severity: 'info', needsActivity: false },
  lucas_inactivo: { title: 'Lucas inactivo', severity: 'info', needsActivity: false },
}

export const ALERT_ORDER = Object.keys(ALERT_LABELS) as AlertCode[]
const SEVERITY_RANK: Record<AlertSeverity, number> = { critical: 0, warning: 1, info: 2 }

export const emptyClientConfig = (): ClientConfig => ({
  sofia: { total: 0, active: 0, archived: 0, lastConfigAt: null },
  lucas: { configured: false, active: false, tags: false, opportunitiesMove: false, qualify: false, autoOpportunities: false, tagsAt: null, opportunitiesAt: null, qualifyAt: null },
  devices: { total: 0, open: 0, states: {} },
})

export const emptyClientActivity = (): ClientActivity => ({
  inbound: 0,
  sofiaSent: 0,
  outbound: 0,
  external: 0,
  failed: 0,
  autoOpportunities: 0,
  lastInboundAt: null,
  lastSofiaAt: null,
  lastExternalAt: null,
  lastFailedAt: null,
})

export const latest = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b)

const isFilled = (value: unknown) => value !== null && value !== undefined && String(value).trim() !== ''

export type MessageRow = {
  client_id: string | null
  sender_agent: string | null
  status: string | null
  direction: string | null
  created_at: string | null
} & Partial<Record<`meta_${(typeof EXTERNAL_METADATA_KEYS)[number]}`, string | null>>

export const isExternalMessage = (row: MessageRow) =>
  String(row.direction ?? '').toLowerCase() === 'outbound' && EXTERNAL_METADATA_KEYS.some((key) => isFilled(row[`meta_${key}`]))

export const isFailedMessage = (row: Pick<MessageRow, 'status'>) => ERROR_STATUSES.includes(String(row.status ?? '').toLowerCase().trim())

/** Suma un mensaje a la actividad del cliente. */
export function accumulateMessage(activity: ClientActivity, row: MessageRow) {
  const direction = String(row.direction ?? '').toLowerCase()
  const at = row.created_at
  if (direction === 'inbound') {
    activity.inbound += 1
    activity.lastInboundAt = latest(activity.lastInboundAt, at)
  } else if (direction === 'outbound') {
    activity.outbound += 1
  }
  if (isFilled(row.sender_agent) && String(row.status ?? '').toLowerCase() === 'sent') {
    activity.sofiaSent += 1
    activity.lastSofiaAt = latest(activity.lastSofiaAt, at)
  }
  if (isExternalMessage(row)) {
    activity.external += 1
    activity.lastExternalAt = latest(activity.lastExternalAt, at)
  }
  if (isFailedMessage(row)) {
    activity.failed += 1
    activity.lastFailedAt = latest(activity.lastFailedAt, at)
  }
}

const daysBetween = (from: string, now: number) => Math.floor((now - new Date(from).getTime()) / 86_400_000)

const alert = (code: AlertCode, detail: string): ControllerAlert => ({ code, severity: ALERT_LABELS[code].severity, title: ALERT_LABELS[code].title, detail })

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`

/** Alertas de un cliente. Sin `activity` solo se evalúan las que dependen de la configuración. */
export function evaluateClient(config: ClientConfig, activity: ClientActivity | null, hours: number | null, now = Date.now()): ControllerAlert[] {
  const alerts: ControllerAlert[] = []
  const windowLabel = hours ? (hours < 48 ? `${hours} h` : `${hours / 24} días`) : ''
  const { sofia, lucas, devices } = config

  if (devices.total > 0 && devices.open === 0) {
    const states = Object.entries(devices.states).map(([state, count]) => `${state} (${count})`).join(', ')
    alerts.push(alert('whatsapp_desconectado', `Ningún dispositivo de WhatsApp Web está en estado "open". Estados: ${states}.`))
  }
  if (sofia.total === 0) alerts.push(alert('sin_sofia', 'No tiene ningún agente Sofía creado.'))
  else if (sofia.active === 0) alerts.push(alert('sofia_desactivada', `Tiene ${plural(sofia.total, 'agente', 'agentes')} pero ninguno está activo y sin archivar.`))

  if (lucas.configured && !lucas.active) alerts.push(alert('lucas_inactivo', 'Lucas está configurado pero desactivado.'))
  if (lucas.active) {
    const lastRun = [lucas.tagsAt, lucas.opportunitiesAt, lucas.qualifyAt].reduce<string | null>(latest, null)
    if (!lastRun) alerts.push(alert('lucas_sin_ejecucion', 'Lucas está activo pero no tiene ejecuciones registradas.'))
    else if (daysBetween(lastRun, now) >= LUCAS_STALE_DAYS) alerts.push(alert('lucas_sin_ejecucion', `Lucas no se ejecuta hace ${plural(daysBetween(lastRun, now), 'día', 'días')}.`))
  }

  if (activity) {
    if (activity.failed > 0) alerts.push(alert('errores_envio', `${plural(activity.failed, 'mensaje', 'mensajes')} con error de envío en las últimas ${windowLabel}.`))
    if (activity.external > 0) alerts.push(alert('whatsapp_web_externo', `${plural(activity.external, 'mensaje enviado', 'mensajes enviados')} desde WhatsApp Web (externo) en las últimas ${windowLabel}.`))
    const total = activity.inbound + activity.outbound
    if (total === 0) alerts.push(alert('sin_mensajes', `No recibió ni envió mensajes en las últimas ${windowLabel}.`))
    else if (sofia.active > 0 && activity.sofiaSent === 0) alerts.push(alert('sofia_sin_actividad', `Sofía está activa pero no envió mensajes en las últimas ${windowLabel}.`))
  }

  return alerts.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity])
}

/** `setup` (En configuración) solo se elige a mano: las alertas nunca lo calculan. */
export type ClientHealth = 'critical' | 'warning' | 'setup' | 'ok'
export const healthOf = (alerts: ControllerAlert[]): ClientHealth =>
  alerts.some((item) => item.severity === 'critical') ? 'critical' : alerts.some((item) => item.severity === 'warning') ? 'warning' : 'ok'
