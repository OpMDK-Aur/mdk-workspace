import { describe, expect, it } from 'vitest'
import { resolveCalendarPeriod, type AureliaClient } from './metrics'
import { emptyClientActivity, emptyClientConfig, type ControllerAlert } from './controller-shared'
import { DEFAULT_FILTERS, UNASSIGNED, assigneeOf, assigneeOptions, buildDirectoryRows, churnSummary, directorySummary, groupByStage, isHiddenBoardStage, matchesFilters, onboardingFor, signalsFor, sortRows, type DirectoryRow } from './client-directory'
import type { OnboardingMatch, OnboardingStage } from './onboarding-shared'

const NOW = new Date('2026-12-01T12:00:00Z').getTime()
const STAGES: OnboardingStage[] = [
  { id: 's1', name: 'Kickoff', position: 1 },
  { id: 's2', name: 'Configuración', position: 2 },
  { id: 's3', name: 'Completado', position: 3 },
]

const client = (overrides: Partial<AureliaClient> = {}): AureliaClient => ({
  id: 'c1',
  name: 'Che Roga Turismo',
  email: 'hola@cheroga.com',
  phone: null,
  status: 'active',
  rawStatus: 'active',
  planSlug: 'pro',
  planName: 'Pro',
  startedAt: '2026-03-10T00:00:00Z',
  currentPeriodStart: null,
  endedAt: null,
  trialEndAt: null,
  churnedAt: null,
  activatedAt: '2026-03-15T00:00:00Z',
  history: [],
  planMonthlyPrice: 149,
  mrr: 149,
  ...overrides,
})

const match = (stageId: string, stageAt: string): OnboardingMatch => ({
  id: 'o1',
  title: 'Che Roga',
  stageId,
  stageAt,
  createdAt: null,
  updatedAt: null,
  status: null,
  contact: { id: null, name: null, email: null, phone: null },
  assignee: null,
  stage: STAGES.find((stage) => stage.id === stageId) ?? null,
  matchedBy: 'name',
})

const alert = (code: ControllerAlert['code']): ControllerAlert => ({ code, severity: 'warning', title: code, detail: '' })

const row = (overrides: Partial<AureliaClient> = {}, onboarding = onboardingFor(null, STAGES, NOW)): DirectoryRow => ({
  client: client(overrides),
  config: emptyClientConfig(),
  activity: null,
  alerts: [],
  health: 'ok',
  computedHealth: 'ok',
  manualHealth: null,
  signals: [],
  onboarding,
  nps: null,
  process: null,
  onboardingStatus: null,
  subscription: { state: 'activo', manual: false },
  cancelAt: null,
  rubro: null,
  onboardingStart: null,
  onboardingDuration: null,
  pendingTasks: null,
  nextMeeting: null,
})

describe('signalsFor', () => {
  it('cuenta los agentes caídos: Sofías sin activar más Lucas', () => {
    const config = emptyClientConfig()
    config.sofia = { total: 3, active: 0, archived: 1, lastConfigAt: null }
    const signals = signalsFor(config, [alert('whatsapp_desconectado'), alert('sofia_desactivada'), alert('lucas_sin_ejecucion'), alert('whatsapp_web_externo')])
    expect(signals).toEqual([
      { key: 'channel', count: null },
      { key: 'agents', count: 3 },
      { key: 'waweb', count: null },
    ])
  })

  it('no muestra íconos para alertas informativas como "Sin Sofía"', () => {
    expect(signalsFor(emptyClientConfig(), [alert('sin_sofia'), alert('sin_mensajes')])).toEqual([])
  })
})

describe('onboardingFor', () => {
  it('distingue en curso, trabado, completado y sin oportunidad', () => {
    expect(onboardingFor(match('s2', '2026-11-28T12:00:00Z'), STAGES, NOW)).toMatchObject({ state: 'in_progress', stageIndex: 1, daysInStage: 3, stalled: false })
    expect(onboardingFor(match('s1', '2026-10-01T12:00:00Z'), STAGES, NOW)).toMatchObject({ state: 'in_progress', stalled: true })
    expect(onboardingFor(match('s3', '2026-01-01T12:00:00Z'), STAGES, NOW)).toMatchObject({ state: 'completed', stalled: false })
    expect(onboardingFor(null, STAGES, NOW).state).toBe('none')
  })
})

describe('matchesFilters', () => {
  it('por defecto muestra solo activos y excluye trial', () => {
    expect(matchesFilters(row(), DEFAULT_FILTERS)).toBe(true)
    expect(matchesFilters(row({ status: 'trial' }), DEFAULT_FILTERS)).toBe(false)
    expect(matchesFilters(row({ status: 'churned' }), DEFAULT_FILTERS)).toBe(false)
    expect(matchesFilters(row({ status: 'churned' }), { ...DEFAULT_FILTERS, status: 'churned' })).toBe(true)
  })

  it('filtra por el estado de la suscripción, incluidos los elegidos por el equipo', () => {
    const configuring: DirectoryRow = { ...row(), subscription: { state: 'en_configuracion', manual: true } }
    const filters = { ...DEFAULT_FILTERS, status: 'all' as const, excludeTrial: false }
    expect(matchesFilters(configuring, { ...filters, subscriptions: ['en_configuracion'] })).toBe(true)
    expect(matchesFilters(configuring, { ...filters, subscriptions: ['activo', 'en_configuracion'] })).toBe(true)
    expect(matchesFilters(configuring, { ...filters, subscriptions: ['activo'] })).toBe(false)
    expect(matchesFilters(configuring, { ...filters, subscriptions: [] })).toBe(true)
  })

  it('filtra por estado del cliente, VPO / NPO y categoría de NPS', () => {
    const base = row()
    const promoter: DirectoryRow = { ...base, health: 'critical', process: 'npo', nps: { fecha: null, nota: 5, index: 0 } }
    const unmarked: DirectoryRow = { ...base, process: null, nps: null }
    expect(matchesFilters(promoter, { ...DEFAULT_FILTERS, health: 'critical' })).toBe(true)
    expect(matchesFilters(promoter, { ...DEFAULT_FILTERS, health: 'ok' })).toBe(false)
    expect(matchesFilters(promoter, { ...DEFAULT_FILTERS, process: 'npo' })).toBe(true)
    expect(matchesFilters(promoter, { ...DEFAULT_FILTERS, process: 'vpo' })).toBe(false)
    expect(matchesFilters(unmarked, { ...DEFAULT_FILTERS, process: 'none' })).toBe(true)
    expect(matchesFilters(promoter, { ...DEFAULT_FILTERS, nps: 'promotor' })).toBe(true)
    expect(matchesFilters(promoter, { ...DEFAULT_FILTERS, nps: 'detractor' })).toBe(false)
    expect(matchesFilters(unmarked, { ...DEFAULT_FILTERS, nps: 'none' })).toBe(true)
  })
})

describe('matchesFilters: etapas y onboarding no completado', () => {
  const inStage = (stageId: string) => row({}, onboardingFor(match(stageId, '2026-11-28T12:00:00Z'), STAGES, NOW))

  it('acepta varias etapas, por ejemplo todas menos una', () => {
    const filters = { ...DEFAULT_FILTERS, stageIds: ['s1', 's2'] }
    expect(matchesFilters(inStage('s1'), filters)).toBe(true)
    expect(matchesFilters(inStage('s2'), filters)).toBe(true)
    expect(matchesFilters(inStage('s3'), filters)).toBe(false)
    expect(matchesFilters(row(), filters)).toBe(false)
    expect(matchesFilters(inStage('s3'), DEFAULT_FILTERS)).toBe(true)
  })

  it('filtra por estado de onboarding (VPO / NPO y cierre), sin importar la etapa del CRM', () => {
    const finished: DirectoryRow = { ...inStage('s2'), onboardingStatus: 'finished' }
    const inProgress: DirectoryRow = { ...inStage('s3'), onboardingStatus: 'in_onboarding' }
    const unset: DirectoryRow = { ...row(), onboardingStatus: null }
    const by = (onboardingStatus: typeof DEFAULT_FILTERS.onboardingStatus) => [finished, inProgress, unset].map((item) => matchesFilters(item, { ...DEFAULT_FILTERS, onboardingStatus }))
    expect(by('all')).toEqual([true, true, true])
    expect(by('finished')).toEqual([true, false, false])
    expect(by('in_onboarding')).toEqual([false, true, false])
    expect(by('no_onboarding')).toEqual([false, false, false])
    expect(by('unset')).toEqual([false, false, true])
  })
})

describe('directorySummary y churnSummary', () => {
  it('cuenta por estado de onboarding y alertas', () => {
    const rows: DirectoryRow[] = [
      { ...row(), onboardingStatus: 'in_onboarding' },
      { ...row(), onboardingStatus: 'finished', health: 'critical' },
      { ...row(), onboardingStatus: 'no_onboarding' },
      { ...row(), onboardingStatus: null, health: 'warning' },
    ]
    expect(directorySummary(rows)).toMatchObject({ total: 4, in_onboarding: 1, finished: 1, no_onboarding: 1, unset: 1, alerts: 2 })
  })

  it('cuenta las solicitudes de cancelación, bajar y subir plan con el valor del plan', () => {
    const requesting = (state: DirectoryRow['subscription']['state'], planMonthlyPrice: number): DirectoryRow => ({ ...row({ planMonthlyPrice }), subscription: { state, manual: true } })
    const { requests } = directorySummary([requesting('solicita_cancelacion', 100), requesting('solicita_cancelacion', 50), requesting('solicita_bajar_plan', 80), requesting('activo', 999)])
    expect(requests).toEqual({
      solicita_cancelacion: { count: 2, mrr: 150 },
      solicita_bajar_plan: { count: 1, mrr: 80 },
      solicita_subir_plan: { count: 0, mrr: 0 },
    })
  })

  it('separa las bajas del período por NPO / VPO y suma el plan mensual', () => {
    const range = { start: new Date('2026-11-01T03:00:00Z'), end: new Date('2026-12-01T02:59:59Z') }
    const churned = (churnedAt: string, process: DirectoryRow['process'], planMonthlyPrice = 100): DirectoryRow => ({ ...row({ status: 'churned', churnedAt, planMonthlyPrice, mrr: 0 }), process })
    const summary = churnSummary(
      [
        churned('2026-11-10T12:00:00Z', 'npo', 150),
        churned('2026-11-20T12:00:00Z', 'npo', 50),
        churned('2026-11-15T12:00:00Z', 'vpo'),
        churned('2026-11-16T12:00:00Z', null),
        churned('2026-10-15T12:00:00Z', 'vpo'),
        { ...row(), process: 'npo' },
      ],
      range,
    )
    expect(summary).toEqual({
      withOnboarding: { count: 2, mrr: 200, requested: 0, requestedMrr: 0 },
      withoutOnboarding: { count: 1, mrr: 100, requested: 0, requestedMrr: 0 },
      unset: { count: 1, mrr: 100, requested: 0, requestedMrr: 0 },
    })
  })

  it('suma "Solicita cancelación" por su fecha de cancelación, o hoy si no tiene', () => {
    const range = { start: new Date('2026-11-01T03:00:00Z'), end: new Date('2026-12-01T02:59:59Z') }
    const requesting = (cancelAt: string | null, process: DirectoryRow['process']): DirectoryRow => ({
      ...row({ status: 'active', planMonthlyPrice: 80, mrr: 80 }),
      process,
      subscription: { state: 'solicita_cancelacion', manual: true },
      cancelAt,
    })
    const inside = churnSummary([requesting('2026-11-25', 'npo'), requesting('2026-12-10', 'npo'), requesting(null, 'vpo')], range, new Date('2026-11-20T12:00:00Z'))
    expect(inside.withOnboarding).toEqual({ count: 1, mrr: 80, requested: 1, requestedMrr: 80 })
    expect(inside.withoutOnboarding).toEqual({ count: 1, mrr: 80, requested: 1, requestedMrr: 80 })
    const later = churnSummary([requesting(null, 'vpo')], range, new Date('2026-12-07T12:00:00Z'))
    expect(later.withoutOnboarding.count).toBe(0)
  })

  it('"Este mes" incluye cancelaciones pedidas para más adelante en el mes, y la fecha de cancelación manda sobre la baja de Aurelia', () => {
    const now = new Date('2026-12-07T15:00:00Z')
    const range = resolveCalendarPeriod('this_month', now)
    const requesting = (cancelAt: string, status: AureliaClient['status'] = 'active', churnedAt: string | null = null): DirectoryRow => ({
      ...row({ status, churnedAt, planMonthlyPrice: 80, mrr: 0 }),
      process: 'npo',
      subscription: { state: 'solicita_cancelacion', manual: true },
      cancelAt,
    })
    const summary = churnSummary([requesting('2026-12-28'), requesting('2026-12-15', 'churned', '2026-11-20T12:00:00Z'), requesting('2027-01-05')], range, now)
    expect(summary.withOnboarding).toEqual({ count: 2, mrr: 160, requested: 2, requestedMrr: 160 })
  })
})

describe('responsable de onboarding', () => {
  const assignedTo = (assignee: { id: string; name: string | null } | null) =>
    row({}, onboardingFor({ ...match('s1', '2026-11-28T12:00:00Z'), assignee }, STAGES, NOW))
  const aye = assignedTo({ id: 'u1', name: 'Aye' })
  const dalmira = assignedTo({ id: 'u2', name: 'Dalmira' })
  const nobody = assignedTo(null)

  it('lista los responsables presentes, ordenados, más "Sin asignar"', () => {
    expect(assigneeOptions([dalmira, aye, nobody, row()]).map((option) => option.label)).toEqual(['Aye', 'Dalmira', 'Sin asignar'])
  })

  it('filtra por uno o varios responsables y por sin asignar', () => {
    const only = (assignees: string[]) => [aye, dalmira, nobody, row()].filter((item) => matchesFilters(item, { ...DEFAULT_FILTERS, assignees }))
    expect(only(['Aye'])).toEqual([aye])
    expect(only(['Aye', 'Dalmira'])).toEqual([aye, dalmira])
    expect(only([UNASSIGNED])).toHaveLength(2)
  })

  it('sin nombre resuelto muestra el id del usuario', () => {
    expect(assigneeOf(assignedTo({ id: 'abcdef123', name: null }))).toBe('Usuario abcdef')
  })
})

describe('responsable de la oportunidad', () => {
  const assigned = (assignee: OnboardingMatch['assignee']) => row({}, onboardingFor({ ...match('s1', '2026-11-28T12:00:00Z'), assignee }, STAGES, NOW))

  it('filtra por responsable o por sin asignar, y arma las opciones', () => {
    const aye = assigned({ id: 'u1', name: 'Aye' })
    const dalmira = assigned({ id: 'u2', name: 'Dalmira' })
    const nobody = assigned(null)
    expect(matchesFilters(aye, { ...DEFAULT_FILTERS, assignees: ['Aye'] })).toBe(true)
    expect(matchesFilters(dalmira, { ...DEFAULT_FILTERS, assignees: ['Aye'] })).toBe(false)
    expect(matchesFilters(nobody, { ...DEFAULT_FILTERS, assignees: [UNASSIGNED] })).toBe(true)
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, assignees: [UNASSIGNED] })).toBe(true)
    expect(assigneeOptions([dalmira, aye, nobody]).map((option) => option.label)).toEqual(['Aye', 'Dalmira', 'Sin asignar'])
  })

  it('si no se resolvió el nombre usa el id del usuario', () => {
    expect(assigneeOf(assigned({ id: 'abcdef123', name: null }))).toBe('Usuario abcdef')
  })
})

describe('isHiddenBoardStage', () => {
  it('oculta las etapas trabadas, sin importar mayúsculas ni acentos', () => {
    expect(isHiddenBoardStage({ name: 'SOPORTE TRABADO' })).toBe(true)
    expect(isHiddenBoardStage({ name: 'Onboarding trabado' })).toBe(true)
    expect(isHiddenBoardStage({ name: 'PRIMER REUNION' })).toBe(false)
  })
})

describe('groupByStage', () => {
  it('arma una columna por etapa en orden, más "Sin etapa", y suma el MRR', () => {
    const inStage = (stageId: string, mrr: number) => row({ mrr }, onboardingFor(match(stageId, '2026-11-28T12:00:00Z'), STAGES, NOW))
    const columns = groupByStage([inStage('s2', 100), inStage('s1', 50), row({ mrr: 30 }), inStage('s2', 20), inStage('borrada', 10)], STAGES)
    expect(columns.map((column) => column.stage?.id ?? null)).toEqual([...STAGES.map((stage) => stage.id), null])
    expect(columns.map((column) => column.rows.length)).toEqual([...STAGES.map((stage) => (stage.id === 's1' ? 1 : stage.id === 's2' ? 2 : 0)), 2])
    expect(columns.find((column) => column.stage?.id === 's2')?.mrr).toBe(120)
    expect(columns.at(-1)?.mrr).toBe(40)
  })
})

describe('sortRows', () => {
  const named = (name: string, extra: Partial<DirectoryRow>): DirectoryRow => ({ ...row({ name }), process: null, nps: null, subscription: { state: 'activo', manual: false }, ...extra })
  const names = (rows: DirectoryRow[]) => rows.map((item) => item.client.name)

  it('ordena por NPS en ambos sentidos y deja a los que no tienen al final', () => {
    const rows = [named('B', { nps: { fecha: null, nota: 3, index: 0 } }), named('A', {}), named('C', { nps: { fecha: null, nota: 5, index: 0 } })]
    expect(names(sortRows(rows, { key: 'nps', dir: 'asc' }))).toEqual(['B', 'C', 'A'])
    expect(names(sortRows(rows, { key: 'nps', dir: 'desc' }))).toEqual(['C', 'B', 'A'])
  })

  it('ordena por estado de suscripción, VPO / NPO, estado y nombre', () => {
    const rows = [named('Zeta', { subscription: { state: 'solicita_cancelacion', manual: true }, process: 'npo', health: 'ok' }), named('Alfa', { process: 'vpo', health: 'critical' }), named('Beta', { subscription: { state: 'trial', manual: false } })]
    expect(names(sortRows(rows, { key: 'subscription', dir: 'asc' }))).toEqual(['Alfa', 'Beta', 'Zeta'])
    expect(names(sortRows(rows, { key: 'process', dir: 'asc' }))).toEqual(['Alfa', 'Zeta', 'Beta'])
    expect(names(sortRows(rows, { key: 'health', dir: 'asc' }))).toEqual(['Alfa', 'Beta', 'Zeta'])
    expect(names(sortRows(rows, { key: 'name', dir: 'desc' }))).toEqual(['Zeta', 'Beta', 'Alfa'])
  })

  it('busca por nombre sin importar mayúsculas ni acentos', () => {
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, search: 'roga' })).toBe(true)
    expect(matchesFilters(row({ name: 'Óptica Visión' }), { ...DEFAULT_FILTERS, search: 'optica' })).toBe(true)
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, search: 'laborde' })).toBe(false)
  })

  it('filtra por estado de onboarding', () => {
    const enCurso = row({}, onboardingFor(match('s2', '2026-11-28T12:00:00Z'), STAGES, NOW))
    const completo = row({}, onboardingFor(match('s3', '2026-11-28T12:00:00Z'), STAGES, NOW))
    const sin = row()
    const by = (onboarding: typeof DEFAULT_FILTERS.onboarding) => [enCurso, completo, sin].map((item) => matchesFilters(item, { ...DEFAULT_FILTERS, onboarding }))
    expect(by('in')).toEqual([true, false, false])
    expect(by('out')).toEqual([false, true, true])
    expect(by('completed')).toEqual([false, true, false])
    expect(by('none')).toEqual([false, false, true])
  })

  it('filtra por monto y por fechas de alta, activación y baja', () => {
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, minAmount: '100', maxAmount: '200' })).toBe(true)
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, minAmount: '200' })).toBe(false)
    expect(matchesFilters(row({ planMonthlyPrice: null }), { ...DEFAULT_FILTERS, minAmount: '1' })).toBe(false)
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, createdFrom: '2026-03-01', createdTo: '2026-03-31' })).toBe(true)
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, activatedFrom: '2026-04-01' })).toBe(false)
    expect(matchesFilters(row(), { ...DEFAULT_FILTERS, churnedFrom: '2026-01-01' })).toBe(false)
    expect(matchesFilters(row({ status: 'churned', churnedAt: '2026-10-31T00:00:00Z' }), { ...DEFAULT_FILTERS, status: 'all', churnedFrom: '2026-10-01', churnedTo: '2026-10-31' })).toBe(true)
  })
})

describe('buildDirectoryRows', () => {
  it('sin datos de configuración no inventa alertas', () => {
    const rows = buildDirectoryRows({
      clients: [client()],
      onboarding: { available: false, message: 'x' },
      configByClient: null,
      activityByClient: null,
      activityHours: null,
      emptyConfig: emptyClientConfig,
      emptyActivity: emptyClientActivity,
      now: NOW,
    })
    expect(rows[0]).toMatchObject({ health: 'ok', alerts: [], signals: [], onboarding: { state: 'none' } })
  })
})
