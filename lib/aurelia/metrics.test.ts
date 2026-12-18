import { describe, expect, it } from 'vitest'
import { computeMonthlySeries, computePeriodMetrics, computePlanBreakdown, computeSnapshot, isInternalAccount, newPayingClients, previousRange, resolveCustomRange, resolvePeriod, selectKpiClients, type AureliaClient } from './metrics'

const base: Omit<AureliaClient, 'id' | 'status' | 'startedAt' | 'churnedAt' | 'mrr'> = {
  name: 'Cliente', email: null, phone: null, rawStatus: null, planSlug: 'pro', planName: 'Pro',
  currentPeriodStart: null, endedAt: null, trialEndAt: null, planMonthlyPrice: 100,
}
const client = (overrides: Partial<AureliaClient> & Pick<AureliaClient, 'id' | 'status' | 'startedAt'>): AureliaClient => ({ ...base, churnedAt: null, activatedAt: null, history: [], mrr: 0, ...overrides })

const clients: AureliaClient[] = [
  client({ id: 'a', status: 'active', startedAt: '2026-01-10T00:00:00Z', mrr: 100 }),
  client({ id: 'b', status: 'active', startedAt: '2026-11-05T00:00:00Z', mrr: 100 }),
  client({ id: 'c', status: 'churned', startedAt: '2026-02-01T00:00:00Z', churnedAt: '2026-11-03T00:00:00Z' }),
  client({ id: 'd', status: 'trial', startedAt: '2026-11-10T00:00:00Z' }),
  client({ id: 'e', status: 'past_due', startedAt: '2026-03-01T00:00:00Z', mrr: 50, planName: 'Basic', planMonthlyPrice: 50 }),
]

describe('Aurelia metrics', () => {
  const november = { start: new Date('2026-11-01T00:00:00Z'), end: new Date('2026-12-01T00:00:00Z') }

  it('counts altas, bajas and churn over clients active at the start', () => {
    const metrics = computePeriodMetrics(clients, november)
    // b se creó y empezó a pagar en noviembre; d se creó pero sigue en prueba.
    expect(metrics.altas).toBe(1)
    expect(metrics.registrosSinPago).toBe(1)
    expect(metrics.bajas).toBe(1)
    expect(metrics.netas).toBe(1)
    expect(metrics.activosInicio).toBe(3)
    expect(metrics.churnRate).toBeCloseTo(1 / 3)
    expect(metrics.mrrPerdido).toBe(0)
  })

  it('cuenta los activos al inicio y los activos en algún momento del período', () => {
    // Al inicio: a, c y e. En el período se suma b (nueva); c cuenta aunque se fue en noviembre; d está en prueba.
    const metrics = computePeriodMetrics(clients, november)
    expect(metrics.activosInicio).toBe(3)
    expect(metrics.activosPeriodo).toBe(4)
    expect(selectKpiClients('activos_periodo', clients, november).map((item) => item.id).sort()).toEqual(['a', 'b', 'c', 'e'])
  })

  it('calcula la retención de clientes y de MRR sin sumar a los nuevos', () => {
    expect(computePeriodMetrics(clients, november)).toMatchObject({ retenidos: 2, mrrRetenido: 150, retencionMrrRate: 1 })
    expect(computePeriodMetrics(clients, november).retencionRate).toBeCloseTo(2 / 3)
    // h pagaba al inicio y se fue en noviembre: pierde cliente y MRR. b es nueva y no suma.
    const rows = [...clients, client({ id: 'h', status: 'churned', startedAt: '2026-04-01T00:00:00Z', activatedAt: '2026-05-01T00:00:00Z', churnedAt: '2026-11-15T00:00:00Z' })]
    const metrics = computePeriodMetrics(rows, november)
    expect(metrics.retencionRate).toBeCloseTo(2 / 4)
    expect(metrics.mrrInicio).toBe(250)
    expect(metrics.retencionMrrRate).toBeCloseTo(150 / 250)
    expect(selectKpiClients('retencion_mrr', rows, november).map((item) => item.id)).toEqual(['a', 'e'])
  })

  it('sums only the new MRR that is still paying at the end of the period', () => {
    const rows = [
      ...clients,
      // Activación en noviembre que sigue pagando.
      client({ id: 'f', status: 'active', startedAt: '2026-10-20T00:00:00Z', activatedAt: '2026-11-08T00:00:00Z', mrr: 80, planMonthlyPrice: 80 }),
      // Alta en noviembre que se fue en noviembre: no suma al MRR nuevo.
      client({ id: 'g', status: 'churned', startedAt: '2026-11-02T00:00:00Z', activatedAt: '2026-11-02T00:00:00Z', churnedAt: '2026-11-20T00:00:00Z' }),
    ]
    const metrics = computePeriodMetrics(rows, november)
    // b (alta) y f (activación); a y e ya pagaban antes, g se fue.
    expect(metrics).toMatchObject({ nuevosVigentes: 2, mrrNuevo: 180 })
    expect(selectKpiClients('mrr_nuevo', rows, november).map((row) => row.id)).toEqual(['b', 'f'])
    expect(metrics.mrrGanado).toBe(280)
  })

  it('sums MRR of the accounts that paid during the period', () => {
    const metrics = computePeriodMetrics(clients, november)
    // a, b y e pagan; c se dio de baja en noviembre pero pagó al inicio; d sigue en prueba.
    expect(metrics.pagandoPeriodo).toBe(3)
    const withPaidChurn = clients.map((row) => (row.id === 'c' ? { ...row, activatedAt: '2026-02-01T00:00:00Z' } : row))
    expect(computePeriodMetrics(withPaidChurn, november)).toMatchObject({ pagandoPeriodo: 4, mrrPeriodo: 350 })
    expect(computePeriodMetrics(withPaidChurn, { start: new Date('2026-12-01T00:00:00Z'), end: new Date('2027-01-01T00:00:00Z') }).pagandoPeriodo).toBe(3)
  })

  it('compares MRR gained against MRR lost in the period', () => {
    const withMovement = [
      ...clients.map((row) => (row.id === 'c' ? { ...row, activatedAt: '2026-02-01T00:00:00Z' } : row.id === 'b' ? { ...row, activatedAt: '2026-11-05T00:00:00Z' } : row)),
      client({ id: 'g', status: 'active', startedAt: '2026-08-01T00:00:00Z', activatedAt: '2026-11-12T00:00:00Z', mrr: 100 }),
    ]
    const metrics = computePeriodMetrics(withMovement, november)
    expect(metrics.mrrAltas).toBe(100)
    expect(metrics.mrrGanado).toBe(200)
    expect(metrics.mrrPerdido).toBe(100)
    expect(metrics.mrrNeto).toBe(100)
    expect(metrics.mrrRatio).toBe(2)
    expect(selectKpiClients('arpa', withMovement, november).map((row) => row.id)).toEqual(['b', 'g', 'c'])
  })

  it('sums the plan MRR of every account that started paying in the period', () => {
    const withMovement = [
      // b: alta de noviembre que paga pero sin activación estimada; antes quedaba fuera del ganado.
      ...clients,
      // h: alta de noviembre que pagó y se fue en el mismo mes; antes sumaba 0 al nuevo.
      client({ id: 'h', status: 'churned', startedAt: '2026-11-02T00:00:00Z', activatedAt: '2026-11-02T00:00:00Z', churnedAt: '2026-11-20T00:00:00Z', planMonthlyPrice: 80 }),
      // g: cliente anterior que se convirtió en noviembre.
      client({ id: 'g', status: 'active', startedAt: '2026-08-01T00:00:00Z', activatedAt: '2026-11-12T00:00:00Z', mrr: 100 }),
    ]
    const metrics = computePeriodMetrics(withMovement, november)
    expect(metrics.mrrAltas).toBe(180)
    expect(metrics.mrrGanado).toBe(280)
    expect(metrics.mrrAltas).toBeLessThanOrEqual(metrics.mrrGanado)
    // Altas: b y h (creadas y pagando en noviembre). Activación: g (creada en agosto).
    expect(metrics.altas).toBe(2)
    expect(metrics.activaciones).toBe(1)
    expect(metrics.mrrActivaciones).toBe(100)
    expect(metrics.mrrAltas + metrics.mrrActivaciones).toBe(metrics.mrrGanado)
    expect(metrics.registrosSinPago).toBe(1)
    // Inicio: a y e (c se fue sin haber pagado). Final: a, b, e, g.
    expect(metrics.mrrInicio).toBe(150)
    expect(metrics.mrrFinal).toBe(350)
  })

  it('lists new clients as altas and activaciones together', () => {
    const withMovement = [
      ...clients,
      client({ id: 'g', status: 'active', startedAt: '2026-08-01T00:00:00Z', activatedAt: '2026-11-12T00:00:00Z', mrr: 100 }),
    ]
    expect(newPayingClients(withMovement, november).map((row) => [row.client.id, row.kind])).toEqual([['g', 'activacion'], ['b', 'alta']])
    expect(selectKpiClients('nuevos', withMovement, november).map((row) => row.id)).toEqual(['g', 'b'])
  })

  it('closes start + gained − lost = end MRR', () => {
    const withChurn = [
      ...clients.map((row) => (row.id === 'c' ? { ...row, activatedAt: '2026-02-01T00:00:00Z' } : row)),
      client({ id: 'h', status: 'churned', startedAt: '2026-11-02T00:00:00Z', activatedAt: '2026-11-02T00:00:00Z', churnedAt: '2026-11-20T00:00:00Z', planMonthlyPrice: 80 }),
      client({ id: 'i', name: 'Aurelia interna', status: 'active', startedAt: '2026-11-03T00:00:00Z', mrr: 100 }),
    ]
    const metrics = computePeriodMetrics(withChurn, november)
    expect(metrics.mrrPerdido).toBe(180)
    expect(metrics.mrrInicio + metrics.mrrGanado - metrics.mrrPerdido).toBe(metrics.mrrFinal)
  })

  it('separates bajas of clients that paid at least once and their churn', () => {
    const withTrialChurn = [
      ...clients.map((row) => (row.id === 'c' ? { ...row, activatedAt: '2026-02-01T00:00:00Z' } : row)),
      client({ id: 'f', status: 'churned', startedAt: '2026-10-25T00:00:00Z', churnedAt: '2026-11-08T00:00:00Z' }),
    ]
    const metrics = computePeriodMetrics(withTrialChurn, november)
    expect(metrics.bajas).toBe(2)
    expect(metrics.bajasPagas).toBe(1)
    expect(metrics.churnPagoRate).toBeCloseTo(1 / metrics.activosInicio)
    expect(selectKpiClients('bajas_pagas', withTrialChurn, november).map((row) => row.id)).toEqual(['c'])
  })

  it('sums MRR only for paying subscriptions', () => {
    const snapshot = computeSnapshot(clients)
    expect(snapshot.mrr).toBe(250)
    expect(snapshot.pagando).toBe(3)
    expect(snapshot.enPrueba).toBe(1)
    expect(snapshot.arpa).toBeCloseTo(250 / 3)
  })

  it('groups paying MRR by plan', () => {
    expect(computePlanBreakdown(clients)).toEqual([
      { plan: 'Pro', clientes: 2, mrr: 200 },
      { plan: 'Basic', clientes: 1, mrr: 50 },
    ])
  })

  it('lists the clients behind each KPI', () => {
    const ids = (key: Parameters<typeof selectKpiClients>[0]) => selectKpiClients(key, clients, november).map((row) => row.id)
    expect(ids('altas')).toEqual(['b'])
    expect(ids('bajas')).toEqual(['c'])
    // c se fue sin haber pagado: no resta en el neto de cuentas pagas.
    expect(ids('netas')).toEqual(['b'])
    expect(ids('mrr')).toEqual(['a', 'b', 'e'])
    expect(ids('activos')).toEqual(['a', 'b'])
    expect(ids('trial')).toEqual(['d'])
  })

  it('excludes Aurelia and MDK internal accounts from altas', () => {
    const withInternal = [
      ...clients,
      client({ id: 'i1', status: 'active', startedAt: '2026-11-06T00:00:00Z', name: 'Aurelia Demo', mrr: 100 }),
      client({ id: 'i2', status: 'trial', startedAt: '2026-11-07T00:00:00Z', name: 'Prueba', email: 'ops@madketing.io' }),
      client({ id: 'i3', status: 'active', startedAt: '2026-11-08T00:00:00Z', name: 'Equipo MDK', mrr: 100 }),
    ]
    expect(computePeriodMetrics(withInternal, november).altas).toBe(1)
    expect(selectKpiClients('altas', withInternal, november).map((row) => row.id)).toEqual(['b'])
    expect(computeMonthlySeries(withInternal, 1, new Date('2026-11-19T12:00:00Z'))[0].altas).toBe(1)
  })

  it('detects internal accounts by name or email only on whole words', () => {
    expect(isInternalAccount({ name: 'Soy Aurelia', email: null })).toBe(true)
    expect(isInternalAccount({ name: 'Cliente', email: 'hola@soyaurelia.com' })).toBe(true)
    expect(isInternalAccount({ name: 'Cliente', email: 'admin@mdk.com.ar' })).toBe(true)
    expect(isInternalAccount({ name: 'Ferretería Admdker', email: 'ventas@ferre.com' })).toBe(false)
  })

  it('resolves today, last 7 and last 14 days from Argentina midnight', () => {
    const now = new Date('2026-11-19T15:30:00-03:00')
    expect(resolvePeriod('today', now)).toEqual({ start: new Date('2026-11-19T00:00:00-03:00'), end: now })
    expect(resolvePeriod('last_7', now).start).toEqual(new Date('2026-11-13T00:00:00-03:00'))
    expect(resolvePeriod('last_14', now).start).toEqual(new Date('2026-11-06T00:00:00-03:00'))
    expect(previousRange(resolvePeriod('today', now))).toEqual({ start: new Date('2026-11-18T00:00:00-03:00'), end: new Date('2026-11-18T15:30:00-03:00') })
    const week = resolvePeriod('last_7', now)
    expect(previousRange(week)).toEqual({ start: new Date(week.start.getTime() - (now.getTime() - week.start.getTime())), end: week.start })
  })

  it('cuts months in Argentina time, not in the runtime time zone', () => {
    // 1 de diciembre 01:00 UTC todavía es 30 de noviembre en Argentina.
    const now = new Date('2026-12-01T01:00:00Z')
    expect(resolvePeriod('this_month', now).start).toEqual(new Date('2026-11-01T00:00:00-03:00'))
    expect(resolvePeriod('last_month', now)).toEqual({ start: new Date('2026-10-01T00:00:00-03:00'), end: new Date('2026-11-01T00:00:00-03:00') })
    expect(computeMonthlySeries([], 1, now)[0].key).toBe('2026-11')
  })

  it('resolves custom ranges including both days', () => {
    expect(resolveCustomRange('2026-11-01', '2026-11-15')).toEqual({ start: new Date('2026-11-01T00:00:00-03:00'), end: new Date('2026-11-16T00:00:00-03:00') })
    expect(resolveCustomRange('2026-11-15', '2026-11-01')).toBeNull()
    const now = new Date('2026-11-19T10:00:00-03:00')
    expect(resolvePeriod('custom', now, { from: 'x', to: 'y' })).toEqual(resolvePeriod('this_month', now))
  })

  it('counts activations by activation date, not by alta', () => {
    const withActivation = [
      ...clients,
      client({ id: 'mirs', name: 'Turismo Mirs', status: 'active', startedAt: '2026-04-23T00:00:00Z', activatedAt: '2026-11-19T12:00:00Z', mrr: 100 }),
    ]
    const metrics = computePeriodMetrics(withActivation, november)
    // b se creó y pagó en noviembre (alta); mirs se creó en abril y pagó en noviembre (activación).
    expect(metrics.altas).toBe(1)
    expect(metrics.activaciones).toBe(1)
    expect(selectKpiClients('activaciones', withActivation, november).map((row) => row.id)).toEqual(['mirs'])
    expect(selectKpiClients('altas', withActivation, november).map((row) => row.id)).toEqual(['b'])
  })

  it('builds a monthly series ending in the current month', () => {
    const series = computeMonthlySeries(clients, 3, new Date('2026-11-19T12:00:00Z'))
    expect(series).toHaveLength(3)
    expect(series[2]).toMatchObject({ key: '2026-11', altas: 1, bajas: 1, activos: 3 })
  })
})
