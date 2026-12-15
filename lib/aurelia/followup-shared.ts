export const SURVEY_COUNT = 4

export type Survey = { fecha: string | null; nota: number | null }

export type OnboardingFollowup = {
  clientId: string
  clientName: string | null
  primeraReunion: string | null
  cierreOnboarding: string | null
  encuestas: Survey[]
  /** Estado elegido a mano; null = se usa el calculado por las alertas. */
  estadoManual: ManualHealth | null
  estadoManualAt: string | null
  /** Estado de la suscripción elegido por el equipo; null = se deriva de Aurelia. */
  estadoSuscripcion: SubscriptionState | null
  /** Fecha en que se cancela la suscripción (cuando el cliente la solicitó). */
  fechaCancelacion: string | null
  /** VPO (viejo proceso) o NPO (nuevo proceso de onboarding); null = sin definir. */
  procesoOnboarding: OnboardingProcess | null
  /** Rubro del negocio del cliente (uno de `RUBROS`, o uno viejo que ya no está en la lista); null = sin cargar. */
  rubro: string | null
  updatedAt: string | null
}

/** Rubros para elegir. Se guardan como texto: sacar uno de acá no borra lo que ya tienen los clientes. */
export const RUBROS = [
  'Agencia de marketing',
  'Automotor / Concesionaria',
  'Broker de salud',
  'Broker de seguros',
  'Construcción',
  'Educación',
  'E-commerce',
  'Energía solar y renovable',
  'Estética y belleza',
  'Fitness / Gimnasio',
  'Gastronomía',
  'Inmobiliaria',
  'Odontología',
  'Retail / Comercio',
  'Salud / Clínica',
  'Seguros',
  'Servicios financieros',
  'Servicios profesionales',
  'Tecnología / Software',
  'Telecomunicaciones',
  'Turismo',
  'Otro',
] as const
export const isRubro = (value: unknown): value is (typeof RUBROS)[number] => (RUBROS as readonly unknown[]).includes(value)
export const RUBRO_MIGRATION_MESSAGE = 'Para cargar el rubro falta correr scripts/aurelia-rubro.sql.'
export const NEW_RUBROS_MIGRATION_MESSAGE = 'Para crear rubros falta correr scripts/aurelia-rubros-nuevos.sql.'
export const MAX_RUBRO_CHARS = 60

const rubroKey = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')
/** Mismo rubro sin importar tildes, mayúsculas ni espacios ("energia  solar" = "Energía solar"). */
export const sameRubro = (a: string, b: string) => rubroKey(a) === rubroKey(b)

/** "  energía   solar " → "Energía solar". Null si queda vacío o es demasiado largo. */
export function cleanRubroName(value: string) {
  const text = value.replace(/\s+/g, ' ').trim()
  if (!text || text.length > MAX_RUBRO_CHARS) return null
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1)
}

/** Lista fija más los rubros que creó el equipo, sin repetidos, ordenada y con "Otro" al final. */
export function allRubros(custom: string[] = []) {
  const list: string[] = RUBROS.filter((item) => item !== 'Otro')
  for (const item of custom) if (!list.some((existing) => sameRubro(existing, item))) list.push(item)
  return [...list.sort((a, b) => a.localeCompare(b, 'es')), 'Otro']
}

export const ONBOARDING_PROCESSES = [
  { id: 'vpo', label: 'VPO', description: 'Viejo proceso de onboarding' },
  { id: 'npo', label: 'NPO', description: 'Nuevo proceso de onboarding' },
] as const
export type OnboardingProcess = (typeof ONBOARDING_PROCESSES)[number]['id']
export const isOnboardingProcess = (value: unknown): value is OnboardingProcess => value === 'vpo' || value === 'npo'
export const onboardingProcessInfo = (process: OnboardingProcess) => ONBOARDING_PROCESSES.find((item) => item.id === process) ?? ONBOARDING_PROCESSES[0]
export const ONBOARDING_STATUSES = [
  { id: 'in_onboarding', label: 'En onboarding', description: 'NPO sin fecha de cierre' },
  { id: 'finished', label: 'Onboarding finalizado', description: 'NPO con fecha de cierre' },
  { id: 'no_onboarding', label: 'Sin onboarding', description: 'VPO' },
] as const
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number]['id']
export const onboardingStatusLabel = (status: OnboardingStatus) => ONBOARDING_STATUSES.find((item) => item.id === status)?.label ?? status

type ProcessAndClose = Pick<OnboardingFollowup, 'procesoOnboarding' | 'cierreOnboarding'> | null | undefined

/** NPO sin cierre = en onboarding; NPO con cierre = finalizado; VPO = sin onboarding; sin VPO / NPO = null. */
export function onboardingStatusOf(followup: ProcessAndClose): OnboardingStatus | null {
  if (followup?.procesoOnboarding === 'vpo') return 'no_onboarding'
  if (followup?.procesoOnboarding === 'npo') return followup.cierreOnboarding ? 'finished' : 'in_onboarding'
  return null
}
export const isOnboardingFinished = (followup: ProcessAndClose) => onboardingStatusOf(followup) === 'finished'
export const PROCESS_MIGRATION_MESSAGE = 'Para marcar VPO / NPO falta correr scripts/aurelia-proceso-onboarding.sql.'

export const SUBSCRIPTION_STATES = [
  { id: 'activo', label: 'Activo' },
  { id: 'trial', label: 'Trial' },
  { id: 'en_configuracion', label: 'En configuración' },
  { id: 'inactivo', label: 'Inactivo' },
  { id: 'solicita_cancelacion', label: 'Solicita cancelación' },
  { id: 'solicita_bajar_plan', label: 'Solicita bajar plan' },
  { id: 'solicita_subir_plan', label: 'Solicita subir plan' },
] as const
export type SubscriptionState = (typeof SUBSCRIPTION_STATES)[number]['id']
export const isSubscriptionState = (value: unknown): value is SubscriptionState => SUBSCRIPTION_STATES.some((state) => state.id === value)
export const subscriptionStateLabel = (state: SubscriptionState) => SUBSCRIPTION_STATES.find((item) => item.id === state)?.label ?? state
/** Estado que corresponde según Aurelia cuando el equipo no eligió uno. */
export const derivedSubscriptionState = (status: string): SubscriptionState => (status === 'active' || status === 'past_due' ? 'activo' : status === 'trial' ? 'trial' : 'inactivo')
export const SUBSCRIPTION_MIGRATION_MESSAGE = 'Para cambiar el estado de la suscripción falta correr scripts/aurelia-estado-suscripcion.sql.'
export const SUBSCRIPTION_VALUES_MIGRATION_MESSAGE = 'Para usar el estado "En configuración" falta correr scripts/aurelia-estado-en-configuracion.sql.'

export type ManualHealth = 'critical' | 'warning' | 'setup' | 'ok'
export const isManualHealth = (value: unknown): value is ManualHealth => value === 'critical' || value === 'warning' || value === 'setup' || value === 'ok'
export const HEALTH_VALUES_MIGRATION_MESSAGE = 'Para usar el estado "En configuración" falta correr scripts/aurelia-estado-en-configuracion.sql.'
export const HEALTH_MIGRATION_MESSAGE = 'Para cambiar el estado a mano falta correr scripts/aurelia-estado-manual.sql.'

export type OnboardingObservation = {
  id: string
  clientId: string
  clientName: string | null
  fecha: string
  comentario: string
  autorId: string | null
  autorName: string | null
  createdAt: string
}

export type AureliaFollowupData =
  | { available: false; message: string }
  | { available: true; followups: OnboardingFollowup[]; observations: OnboardingObservation[]; rubros?: string[] }

export const DEV_STAGES = [
  { id: 'backlog', label: 'Backlog', dot: '#8A8A92' },
  { id: 'revision', label: 'Revisión', dot: '#8B5CF6' },
  { id: 'desarrollo', label: 'Desarrollo', dot: '#3B82F6' },
  { id: 'testing', label: 'Testing', dot: '#F59E0B' },
  { id: 'produccion', label: 'Resolución / Producción', dot: '#22C55E' },
] as const

export type DevStage = (typeof DEV_STAGES)[number]['id']

export const DEV_CATEGORIES = [
  { id: 'error', label: 'Error' },
  { id: 'sugerencia', label: 'Sugerencia' },
] as const

export type DevCategory = (typeof DEV_CATEGORIES)[number]['id']

export const isDevStage = (value: unknown): value is DevStage => DEV_STAGES.some((stage) => stage.id === value)
export const isDevCategory = (value: unknown): value is DevCategory => DEV_CATEGORIES.some((category) => category.id === value)

export type DevTask = {
  id: string
  titulo: string
  descripcion: string | null
  etapa: DevStage
  categoria: DevCategory
  fechaPedido: string
  fechaFin: string | null
  asignadoId: string | null
  asignadoName: string | null
  creadoPorId: string | null
  creadoPorName: string | null
  clientId: string | null
  clientName: string | null
  prioridad: boolean
  posicion: number
  updatedAt: string
}

export type DevComment = {
  id: string
  tareaId: string
  autorId: string | null
  autorName: string
  autorAvatar: string | null
  contenido: string
  editado: boolean
  createdAt: string
}

export type DevCommentsData =
  | { available: false; message: string }
  | { available: true; comments: DevComment[]; viewerId: string }

export const COMMENTS_MIGRATION_MESSAGE = 'Todavía no se creó la tabla de comentarios (falta correr scripts/aurelia-tareas-prioridad-comentarios.sql).'

/** Error de PostgREST cuando se escribe una columna que todavía no existe (p. ej. `prioridad`). */
/** El valor no está permitido por un CHECK de la base (falta la migración que lo agrega). */
export const isCheckViolation = (error: { code?: string; message: string }) => error.code === '23514' || /violates check constraint/i.test(error.message)

export const isMissingColumn = (error: { code?: string; message: string }) =>
  error.code === 'PGRST204' || error.code === '42703' || /could not find the '.+' column/i.test(error.message)

export type TeamMember = { id: string; name: string }

export type AureliaDevData =
  | { available: false; message: string }
  | { available: true; tasks: DevTask[]; team: TeamMember[]; viewerId: string }

export const emptyFollowup = (clientId: string, clientName: string | null = null): OnboardingFollowup => ({
  clientId,
  clientName,
  primeraReunion: null,
  cierreOnboarding: null,
  encuestas: Array.from({ length: SURVEY_COUNT }, () => ({ fecha: null, nota: null })),
  estadoManual: null,
  estadoManualAt: null,
  estadoSuscripcion: null,
  fechaCancelacion: null,
  procesoOnboarding: null,
  rubro: null,
  updatedAt: null,
})

/** Última encuesta con nota cargada (la de número más alto). */
export function latestSurvey(followup: OnboardingFollowup | undefined): (Survey & { index: number }) | null {
  if (!followup) return null
  for (let index = followup.encuestas.length - 1; index >= 0; index -= 1) {
    const survey = followup.encuestas[index]
    if (survey.nota !== null) return { ...survey, index }
  }
  return null
}

export type NpsCategory = 'promotor' | 'pasivo' | 'detractor'

/** Las encuestas de Aurelia se califican de 1 a 5. */
export const NPS_MIN = 1
export const NPS_MAX = 5

export const npsCategory = (nota: number): NpsCategory => (nota >= 5 ? 'promotor' : nota >= 4 ? 'pasivo' : 'detractor')

/** NPS clásico (% promotores − % detractores) sobre la última nota de cada cliente. */
export function computeNps(followups: OnboardingFollowup[]) {
  const notes = followups.map((followup) => latestSurvey(followup)?.nota).filter((nota): nota is number => nota !== null && nota !== undefined)
  const promotores = notes.filter((nota) => npsCategory(nota) === 'promotor').length
  const detractores = notes.filter((nota) => npsCategory(nota) === 'detractor').length
  return {
    respuestas: notes.length,
    promotores,
    pasivos: notes.length - promotores - detractores,
    detractores,
    score: notes.length ? Math.round(((promotores - detractores) / notes.length) * 100) : null,
  }
}

export const isMissingTable = (error: { code?: string; message: string }) =>
  error.code === '42P01' || error.code === 'PGRST205' || /does not exist|could not find the table/i.test(error.message)

export const MIGRATION_MESSAGE = 'Todavía no se crearon las tablas de seguimiento (falta correr scripts/aurelia-onboarding-desarrollo.sql).'

/** Formatea una fecha sin hora (YYYY-MM-DD) sin correrla de día por la zona horaria. */
export function formatDay(value: string | null, options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!value) return '—'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('es-AR', options)
}

/** Fecha YYYY-MM-DD válida o null. */
export function parseDateOnly(value: unknown): string | null {
  const text = String(value ?? '').trim()
  if (!text) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error('Fecha inválida.')
  const date = new Date(`${text}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) throw new Error('Fecha inválida.')
  return text
}

/** Nota NPS entera de 1 a 5 o null. */
export function parseScore(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const score = Number(value)
  if (!Number.isInteger(score) || score < NPS_MIN || score > NPS_MAX) throw new Error(`La nota tiene que ser un número entero de ${NPS_MIN} a ${NPS_MAX}.`)
  return score
}

/** Tasks without a creator came from the initial import, which Ayelén Suárez loaded. */
export const IMPORTED_CREATOR_LABEL = 'Ayelén Suárez (importado)'
