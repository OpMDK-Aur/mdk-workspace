import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight, ChevronRight, Info, Minus } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { formatMoney, type KpiKey, type PeriodMetrics, type SnapshotMetrics } from '@/lib/aurelia/metrics'

type Trend = { delta: number; goodWhenUp: boolean; format: (value: number) => string }

const KPI_INFO: Record<KpiKey, string> = {
  nuevos: 'Cuentas que empezaron a pagar en el período, sean altas o activaciones.',
  mrr: 'Ingreso mensual recurrente de hoy: suma lo que pagan por mes las suscripciones activas y las que tienen un pago pendiente.',
  mrr_periodo: 'MRR de las cuentas que pagaron en algún momento del período elegido: ya pagaban antes de que termine y no se habían dado de baja cuando empezó. Incluye las que se fueron durante el período. Se calcula con el valor mensual de su plan actual.',
  mrr_nuevo: 'MRR que entró en el período y sigue: suma el valor mensual del plan de las cuentas que empezaron a pagar en el período (altas y activaciones) y no se dieron de baja antes de que termine. A diferencia del MRR del período, no incluye a las cuentas que ya pagaban antes, y a diferencia del MRR ganado, no cuenta a las que pagaron y se fueron en el mismo período.',
  altas: 'Cuentas creadas en el período que además empezaron a pagar en el período. Una cuenta nueva que sigue en prueba todavía no es alta: lo será cuando pague (si paga en un período posterior, cuenta como activación). No incluye las cuentas internas de Aurelia y MDK.',
  activaciones: 'Cuentas que ya existían antes del período y empezaron a pagar en el período, por ejemplo una prueba que se convierte. Si el plan tuvo prueba, cuenta el día en que terminó; si no, el día en que se creó. Ejemplo: entra el 28 con 7 días de prueba y paga el 4 del mes siguiente: en ese mes es activación. La fecha es estimada porque el CRM no guarda el cambio de estado.',
  bajas: 'Todos los clientes cuya suscripción finalizó en el período, incluidas las pruebas que no se convirtieron.',
  bajas_pagas: 'Bajas del período de clientes que llegaron a pagar al menos una vez. Deja afuera las pruebas y las suscripciones con estado incompleto que terminaron sin pagar, así ves cuántos clientes que ya pagaban se fueron. No incluye las cuentas internas de Aurelia y MDK.',
  netas: 'Cuentas que empezaron a pagar (altas + activaciones) menos las bajas de cuentas que pagaban. Si es negativo, se fueron más cuentas pagas de las que entraron.',
  activos: 'Clientes con la suscripción activa y al día. Los que tienen un pago pendiente se cuentan aparte.',
  past_due: 'Suscripciones vigentes con un cobro sin acreditar. Siguen sumando al MRR mientras no se den de baja.',
  trial: 'Clientes con una prueba vigente. Todavía no pagan, así que no suman MRR.',
  churn: 'Todas las bajas del período divididas por los clientes activos que había al inicio del período.',
  activos_inicio: 'Clientes que estaban activos el primer día del período: ya tenían su cuenta y no se habían dado de baja. No cuenta las pruebas que nunca pagaron. Es la base sobre la que se calculan el churn y la retención.',
  activos_periodo: 'Clientes que estuvieron activos en algún momento del período: los activos al inicio más los que entraron durante el período, incluidos los que se dieron de baja antes de que termine. No cuenta las pruebas que nunca pagaron.',
  retencion: 'Clientes activos al inicio del período que siguen al final, divididos por los activos al inicio. No suma a los clientes nuevos del período, así que nunca pasa del 100%. Ejemplo: 120 activos al inicio y 6 bajas de esos clientes dan 95%.',
  retencion_mrr: 'MRR de las cuentas que pagaban al inicio del período y siguen pagando al final, dividido por el MRR al inicio. Mide cuánta plata de la base se mantuvo, sin contar el MRR nuevo. Se calcula con el valor mensual del plan actual de cada cuenta y sin cuentas internas.',
  churn_pago: 'Bajas pagas del período divididas por los clientes activos que había al inicio. Es el churn real de clientes que pagaban: no lo inflan las pruebas que se van sin convertir.',
  arpa: 'ARPA (Average Revenue Per Account) es el ingreso promedio por cuenta de hoy: el MRR dividido por las cuentas que pagan. Abajo, cómo se movió el MRR en el período elegido, en una cuenta que cierra: MRR al inicio, más el MRR de altas, más el MRR de activaciones, menos el perdido (bajas de clientes que pagaban), da el MRR al final. Altas y activaciones forman el MRR ganado, que incluye a quienes pagaron y se fueron dentro del período. Todo se calcula con el valor mensual del plan de cada cuenta y sin cuentas internas.',
}

/** Cuentas nuevas y bajas del período que no movieron MRR porque esas cuentas nunca pagaron. */
function UnpaidMovement({ registros, bajas }: { registros: number; bajas: number }) {
  const parts = [
    registros > 0 && `${registros} ${registros === 1 ? 'cuenta nueva que todavía no paga' : 'cuentas nuevas que todavía no pagan'}`,
    bajas > 0 && `${bajas} ${bajas === 1 ? 'baja que no pagaba' : 'bajas que no pagaban'}`,
  ].filter(Boolean)
  if (parts.length === 0) return null
  return <p className="text-xs text-muted-foreground">{`${parts.join(' y ')}: no mueven el MRR.`}</p>
}

function MrrMovement({ current, previous, money }: { current: PeriodMetrics; previous: PeriodMetrics; money: (value: number) => string }) {
  const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${money(Math.abs(value))}`
  const ratio = current.mrrRatio === null ? (current.mrrGanado > 0 ? 'sin pérdidas' : '—') : `${current.mrrRatio.toLocaleString('es-AR', { maximumFractionDigits: 1 })}x`
  const netDelta = current.mrrNeto - previous.mrrNeto
  const rows = [
    { label: 'MRR al inicio', value: money(current.mrrInicio), tone: 'text-foreground' },
    { label: '+ MRR de altas', value: money(current.mrrAltas), tone: 'text-chart-2' },
    { label: '+ MRR de activaciones', value: money(current.mrrActivaciones), tone: 'text-chart-2' },
    { label: '− Perdido', value: money(current.mrrPerdido), tone: current.mrrPerdido > 0 ? 'text-destructive' : 'text-foreground' },
  ]
  return (
    <div className="mt-1 flex flex-col gap-2 border-t pt-3">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-xs sm:grid-cols-3 lg:grid-cols-5">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-0.5">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className={cn('text-sm font-semibold tabular-nums', row.tone)}>{row.value}</dd>
          </div>
        ))}
        <div className="flex flex-col gap-0.5 lg:border-l lg:pl-6">
          <dt className="font-medium text-foreground">= MRR al final</dt>
          <dd className="text-sm font-semibold tabular-nums text-foreground">{money(current.mrrFinal)}</dd>
        </div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Ganado {money(current.mrrGanado)} · neto <span className={cn('font-semibold tabular-nums', current.mrrNeto > 0 ? 'text-chart-2' : current.mrrNeto < 0 ? 'text-destructive' : 'text-foreground')}>{signed(current.mrrNeto)}</span>
        <span className="tabular-nums"> ({signed(netDelta)} vs. anterior)</span> · ganado / perdido {ratio}
      </p>
      <UnpaidMovement registros={current.registrosSinPago} bajas={current.bajas - current.bajasPagas} />
    </div>
  )
}

function KpiCard({ kpi, label, value, hint, note, trend, emphasis, className, children, onSelect }: { kpi: KpiKey; label: string; value: string; hint: string; note?: string; trend?: Trend; emphasis?: boolean; className?: string; children?: ReactNode; onSelect: () => void }) {
  const direction = trend ? Math.sign(trend.delta) : 0
  const positive = trend ? (direction > 0) === trend.goodWhenUp : false
  const TrendIcon = direction > 0 ? ArrowUpRight : direction < 0 ? ArrowDownRight : Minus
  return (
    <div className={cn('relative', className)}>
    <button type="button" onClick={onSelect} className="group h-full w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${label}: ${value}. Ver clientes`}>
      <Card className={cn('h-full gap-0 py-0 transition-colors group-hover:border-primary/50 group-hover:bg-muted/40', emphasis && 'border-primary/40 bg-primary/5')}>
        <CardContent className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="pr-6 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
          </div>
          <p className={cn('text-2xl font-semibold tabular-nums tracking-tight', emphasis && 'text-primary')}>{value}</p>
          {note && <span className="w-fit rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-medium text-primary">{note}</span>}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {trend && (
              <span className={cn('inline-flex items-center gap-0.5 font-medium tabular-nums', direction === 0 ? 'text-muted-foreground' : positive ? 'text-chart-2' : 'text-destructive')}>
                <TrendIcon className="size-3.5" aria-hidden="true" />
                {trend.format(Math.abs(trend.delta))}
              </span>
            )}
            <span className="truncate">{hint}</span>
          </div>
          {children}
        </CardContent>
      </Card>
    </button>
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Qué significa ${label}`} className="absolute right-9 top-3.5 flex size-5 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Info className="size-3.5" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 text-sm leading-relaxed">
        <p className="font-semibold text-foreground">{label}</p>
        <p className="mt-1 text-pretty text-muted-foreground">{KPI_INFO[kpi]}</p>
      </PopoverContent>
    </Popover>
    </div>
  )
}

const count = (value: number) => value.toLocaleString('es-AR')
const percent = (value: number | null) => (value === null ? '—' : `${(value * 100).toLocaleString('es-AR', { maximumFractionDigits: 1 })}%`)

export function AureliaKpiGrid({ current, previous, snapshot, currency, periodLabel, onSelect }: { current: PeriodMetrics; previous: PeriodMetrics; snapshot: SnapshotMetrics; currency: string; periodLabel: string; onSelect: (key: KpiKey) => void }) {
  const money = (value: number) => formatMoney(value, currency)
  const vsPrevious = 'vs. período anterior'
  return (
    <section aria-label="Indicadores" className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-6">
      <KpiCard kpi="mrr" emphasis label="MRR actual" value={money(snapshot.mrr)} hint={`${count(snapshot.pagando)} cuentas pagando`} onSelect={() => onSelect('mrr')} />
      <KpiCard kpi="mrr_nuevo" label={`MRR nuevo · ${periodLabel}`} value={money(current.mrrNuevo)} hint={`${count(current.nuevosVigentes)} ${current.nuevosVigentes === 1 ? 'cuenta nueva sigue' : 'cuentas nuevas siguen'} pagando`} trend={{ delta: current.mrrNuevo - previous.mrrNuevo, goodWhenUp: true, format: money }} onSelect={() => onSelect('mrr_nuevo')} />
      <KpiCard kpi="altas" label={`Altas · ${periodLabel}`} value={count(current.altas)} note="Crearon su cuenta en el período" hint={vsPrevious} trend={{ delta: current.altas - previous.altas, goodWhenUp: true, format: count }} onSelect={() => onSelect('altas')} />
      <KpiCard kpi="activaciones" label={`Activaciones · ${periodLabel}`} value={count(current.activaciones)} note="Crearon su cuenta en un período anterior" hint={vsPrevious} trend={{ delta: current.activaciones - previous.activaciones, goodWhenUp: true, format: count }} onSelect={() => onSelect('activaciones')} />
      <KpiCard kpi="bajas" label={`Bajas · ${periodLabel}`} value={count(current.bajas)} hint={vsPrevious} trend={{ delta: current.bajas - previous.bajas, goodWhenUp: false, format: count }} onSelect={() => onSelect('bajas')} />
      <KpiCard kpi="netas" label="Neto de cuentas pagas" value={`${current.netas > 0 ? '+' : ''}${count(current.netas)}`} hint={vsPrevious} trend={{ delta: current.netas - previous.netas, goodWhenUp: true, format: count }} onSelect={() => onSelect('netas')} />
      <KpiCard kpi="activos" label="Clientes activos" value={count(snapshot.activos)} note="Hoy, al día: no cambia con el período" hint="suscripción al día" onSelect={() => onSelect('activos')} />
      <KpiCard kpi="past_due" label="Pago pendiente" value={count(snapshot.pagoPendiente)} hint="siguen sumando MRR" onSelect={() => onSelect('past_due')} />
      <KpiCard kpi="trial" label="En prueba" value={count(snapshot.enPrueba)} hint="trial vigente, aún sin MRR" onSelect={() => onSelect('trial')} />
      <KpiCard kpi="churn" label={`Churn · ${periodLabel}`} value={percent(current.churnRate)} hint={`sobre ${count(current.activosInicio)} activos al inicio`} trend={current.churnRate !== null && previous.churnRate !== null ? { delta: current.churnRate - previous.churnRate, goodWhenUp: false, format: (value) => percent(value) } : undefined} onSelect={() => onSelect('churn')} />
      <KpiCard kpi="churn_pago" label={`Churn pago · ${periodLabel}`} value={percent(current.churnPagoRate)} hint={`${count(current.bajasPagas)} bajas pagas sobre ${count(current.activosInicio)} activos`} trend={current.churnPagoRate !== null && previous.churnPagoRate !== null ? { delta: current.churnPagoRate - previous.churnPagoRate, goodWhenUp: false, format: (value) => percent(value) } : undefined} onSelect={() => onSelect('churn_pago')} />
      <KpiCard kpi="activos_inicio" label={`Activos al inicio · ${periodLabel}`} value={count(current.activosInicio)} note="El primer día del período" hint={vsPrevious} trend={{ delta: current.activosInicio - previous.activosInicio, goodWhenUp: true, format: count }} onSelect={() => onSelect('activos_inicio')} />
      <KpiCard kpi="activos_periodo" label={`Activos en el período · ${periodLabel}`} value={count(current.activosPeriodo)} note="En algún momento del período, con bajas y pago pendiente" hint={vsPrevious} trend={{ delta: current.activosPeriodo - previous.activosPeriodo, goodWhenUp: true, format: count }} onSelect={() => onSelect('activos_periodo')} />
      <KpiCard kpi="retencion" label={`Retención · ${periodLabel}`} value={percent(current.retencionRate)} hint={`${count(current.retenidos)} de ${count(current.activosInicio)} activos siguen`} trend={current.retencionRate !== null && previous.retencionRate !== null ? { delta: current.retencionRate - previous.retencionRate, goodWhenUp: true, format: (value) => percent(value) } : undefined} onSelect={() => onSelect('retencion')} />
      <KpiCard kpi="retencion_mrr" label={`Retención de MRR · ${periodLabel}`} value={percent(current.retencionMrrRate)} hint={`${money(current.mrrRetenido)} de ${money(current.mrrInicio)} al inicio`} trend={current.retencionMrrRate !== null && previous.retencionMrrRate !== null ? { delta: current.retencionMrrRate - previous.retencionMrrRate, goodWhenUp: true, format: (value) => percent(value) } : undefined} onSelect={() => onSelect('retencion_mrr')} />
      <KpiCard kpi="arpa" className="col-span-full" label={`ARPA · MRR ${periodLabel}`} value={snapshot.arpa === null ? '—' : money(snapshot.arpa)} note="ARPA = Average Revenue Per Account: lo que paga en promedio cada cuenta por mes" hint={`por cuenta, sobre ${count(snapshot.pagando)} que pagan hoy`} onSelect={() => onSelect('arpa')}>
        <MrrMovement current={current} previous={previous} money={money} />
      </KpiCard>
    </section>
  )
}
