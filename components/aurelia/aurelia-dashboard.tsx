'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, DatabaseZap } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  PERIOD_OPTIONS,
  computeMonthlySeries,
  computePeriodMetrics,
  computePlanBreakdown,
  computeSnapshot,
  isInternalAccount,
  isTrialOnly,
  newPayingClients,
  previousRange,
  resolveCalendarPeriod,
  resolvePeriod,
  selectKpiClients,
  type AureliaClient,
  type AureliaDataset,
  type KpiKey,
  type PeriodKey,
} from '@/lib/aurelia/metrics'
import { secondsByClient, todayInArgentina } from '@/lib/aurelia/time-shared'
import { AureliaAdsCards } from './aurelia-ads-cards'
import { AureliaKpiSheet } from './aurelia-kpi-sheet'
import { AureliaClientSheet } from './aurelia-client-sheet'
import { AureliaTimeSummary } from './aurelia-time-summary'
import { useAureliaTime } from './use-aurelia-time'
import { AureliaHeading } from './aurelia-heading'
import { AureliaKpiGrid } from './aurelia-kpi-grid'
import { AureliaNewClients } from './aurelia-new-clients'
import { AureliaClientMetrics, type ConfigResult } from './aurelia-client-metrics'
import { useStreamed } from './use-streamed'

const LOADING_CONFIG: ConfigResult = { available: false, message: 'Cargando estado de los agentes...' }
import { AureliaOriginBreakdown } from './aurelia-origin-breakdown'
import { AureliaGrowthChart } from './aurelia-growth-chart'
import { AureliaPlanBreakdown } from './aurelia-plan-breakdown'

export function AureliaDashboard({ dataset, config: configPromise }: { dataset: AureliaDataset; config: Promise<ConfigResult> }) {
  const [period, setPeriod] = useState<PeriodKey>('this_month')
  const [customRange, setCustomRange] = useState(() => ({ from: todayInArgentina().slice(0, 8) + '01', to: todayInArgentina() }))
  const { value: config, loading: configLoading } = useStreamed(configPromise, LOADING_CONFIG)
  const churnRange = useMemo(() => resolveCalendarPeriod(period, new Date(), customRange), [period, customRange])
  const [selectedKpi, setSelectedKpi] = useState<KpiKey | null>(null)
  const [selectedClient, setSelectedClient] = useState<AureliaClient | null>(null)
  const [excludeTrial, setExcludeTrial] = useState(false)
  const [hideInternal, setHideInternal] = useState(false)
  const time = useAureliaTime()

  const clients = useMemo(() => {
    if (!dataset.available) return []
    return dataset.clients.filter((client) => (!excludeTrial || !isTrialOnly(client)) && (!hideInternal || !isInternalAccount(client)))
  }, [dataset, excludeTrial, hideInternal])

  const computed = useMemo(() => {
    if (!dataset.available) return null
    const range = resolvePeriod(period, new Date(), customRange)
    return {
      range,
      current: computePeriodMetrics(clients, range),
      previous: computePeriodMetrics(clients, previousRange(range)),
      newClients: newPayingClients(clients, range),
      previousNewCount: newPayingClients(clients, previousRange(range)).length,
      snapshot: computeSnapshot(clients),
      series: computeMonthlySeries(clients),
      plans: computePlanBreakdown(clients),
    }
  }, [dataset, clients, period, customRange])

  const timeData = time.data
  const periodSeconds = useMemo(() => {
    if (!computed || timeData?.available !== true) return new Map<string, number>()
    const toDate = todayInArgentina(new Date(computed.range.end.getTime() - 1))
    return secondsByClient(timeData.entries, todayInArgentina(computed.range.start), toDate)
  }, [computed, timeData])

  if (!dataset.available || !computed) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <AureliaHeading subtitle="Clientes y suscripciones del CRM de Aurelia" />
        <Alert variant="destructive">
          <DatabaseZap className="size-4" aria-hidden="true" />
          <AlertTitle>No se pudo cargar el CRM</AlertTitle>
          <AlertDescription>{dataset.available ? 'Sin datos.' : dataset.message}</AlertDescription>
        </Alert>
      </div>
    )
  }

  const shortDate = (date: Date) => date.toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })
  const periodLabel = period === 'custom'
    ? `${shortDate(computed.range.start)} – ${shortDate(new Date(computed.range.end.getTime() - 1))}`
    : PERIOD_OPTIONS.find((option) => option.value === period)?.label ?? ''
  const updatedAt = new Date(dataset.generatedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' })
  const openClient = (client: AureliaClient) => { setSelectedKpi(null); setSelectedClient(client) }

  return (
    <div className="flex flex-col gap-6 p-6">
      <AureliaHeading
        subtitle={`${clients.length.toLocaleString('es-AR')}${clients.length !== dataset.clients.length ? ` de ${dataset.clients.length.toLocaleString('es-AR')}` : ''} clientes del CRM · actualizado ${updatedAt}`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Switch id="aurelia-exclude-trial" checked={excludeTrial} onCheckedChange={setExcludeTrial} />
              <Label htmlFor="aurelia-exclude-trial" className="text-xs" title="Saca a los clientes en prueba o con estado incompleto, y a los que se dieron de baja sin haber pagado nunca">Excluir trials</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="aurelia-hide-internal" checked={hideInternal} onCheckedChange={setHideInternal} />
              <Label htmlFor="aurelia-hide-internal" className="text-xs" title="Cuentas propias de Aurelia, MDK o Madketing">Ocultar internos</Label>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Período</span>
            <Select value={period} onValueChange={(value) => setPeriod(value as PeriodKey)}>
              <SelectTrigger className="h-9 w-48" aria-label="Período">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {period === 'custom' && (
              <div className="flex items-center gap-1.5">
                <Input type="date" value={customRange.from} max={customRange.to} onChange={(event) => event.target.value && setCustomRange((current) => ({ ...current, from: event.target.value }))} className="h-9 w-36" aria-label="Desde" />
                <span className="text-xs text-muted-foreground">a</span>
                <Input type="date" value={customRange.to} min={customRange.from} onChange={(event) => event.target.value && setCustomRange((current) => ({ ...current, to: event.target.value }))} className="h-9 w-36" aria-label="Hasta" />
              </div>
            )}
          </div>
          </div>
        }
      />

      <AureliaNewClients
        rows={computed.newClients}
        previousCount={computed.previousNewCount}
        periodLabel={periodLabel}
        currency={dataset.currency}
        onOpenClient={openClient}
        onShowAll={() => setSelectedKpi('nuevos')}
      />

      {(dataset.truncated || !dataset.priceAvailable) && (
        <Alert>
          <AlertTriangle className="size-4" aria-hidden="true" />
          <AlertTitle>Datos parciales</AlertTitle>
          <AlertDescription>
            {!dataset.priceAvailable && 'La tabla plans no tiene una columna de precio reconocible, así que el MRR se muestra en 0. '}
            {dataset.truncated && 'Se alcanzó el tope de 20.000 filas por tabla; algunos clientes pueden no figurar.'}
          </AlertDescription>
        </Alert>
      )}

      <AureliaKpiGrid current={computed.current} previous={computed.previous} snapshot={computed.snapshot} currency={dataset.currency} periodLabel={periodLabel} onSelect={setSelectedKpi} />

      <AureliaAdsCards
        since={todayInArgentina(computed.range.start)}
        until={todayInArgentina(new Date(computed.range.end.getTime() - 1))}
        periodLabel={periodLabel}
      />

      <AureliaClientMetrics
        clients={clients}
        config={config}
        configLoading={configLoading}
        churnRange={churnRange}
        periodLabel={periodLabel}
        currency={dataset.currency}
        onOpenClient={openClient}
      />

      <AureliaKpiSheet
        kpi={selectedKpi}
        clients={selectedKpi ? selectKpiClients(selectedKpi, clients, computed.range) : []}
        currency={dataset.currency}
        periodLabel={periodLabel}
        range={computed.range}
        onClose={() => setSelectedKpi(null)}
        onOpenClient={openClient}
      />

      <AureliaClientSheet client={selectedClient} currency={dataset.currency} time={time} onClose={() => setSelectedClient(null)} />

      <div className="grid gap-4 lg:grid-cols-3">
        <AureliaGrowthChart series={computed.series} currency={dataset.currency} className="lg:col-span-2" />
        <div className="flex flex-col gap-4">
          <AureliaPlanBreakdown rows={computed.plans} totalMrr={computed.snapshot.mrr} currency={dataset.currency} />
          <AureliaOriginBreakdown clients={clients} range={computed.range} periodLabel={periodLabel} />
          <AureliaTimeSummary data={timeData} secondsByClient={periodSeconds} clients={clients} periodLabel={periodLabel} onOpenClient={openClient} />
        </div>
      </div>
    </div>
  )
}
