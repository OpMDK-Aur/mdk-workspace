'use client'

import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { REQUEST_STATES, buildDirectoryRows, churnSummary, directorySummary, hasAlerts, type ChurnBucket, type DirectoryRow } from '@/lib/aurelia/client-directory'
import { onboardingDurationSummary } from '@/lib/aurelia/onboarding-duration'
import { OnboardingDurationSection } from './clients/onboarding-duration'
import { AureliaClientListSheet, type ClientList } from './aurelia-client-list-sheet'
import { subscriptionStateLabel } from '@/lib/aurelia/followup-shared'
import { emptyClientActivity, emptyClientConfig, type ControllerConfigData } from '@/lib/aurelia/controller-shared'
import { formatMoney, type AureliaClient, type DateRange } from '@/lib/aurelia/metrics'
import type { AureliaOnboardingData } from '@/lib/aurelia/onboarding-shared'
import { useAureliaFollowup } from './use-aurelia-followup'

export type ConfigResult = ControllerConfigData | { available: false; message: string }

const NO_ONBOARDING_DATA: AureliaOnboardingData = { available: false, message: 'No se usa en el tablero.' }
const CLIENTS_HREF = '/dashboard/aurelia/clientes'

function MetricCard({ label, value, hint, loading, onOpen }: { label: string; value: number | null; hint: string; loading: boolean; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={loading || value === null}
      className="group h-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
      aria-label={`${label}: ${value ?? 'sin datos'}. Ver el listado de clientes`}
    >
      <div className="flex h-full flex-col gap-1 rounded-xl border bg-card p-4 transition-colors group-enabled:group-hover:border-primary/50 group-enabled:group-hover:bg-muted/40">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
        </div>
        {loading ? <Skeleton className="h-8 w-12" /> : <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{value === null ? '—' : value.toLocaleString('es-AR')}</span>}
        <span className="truncate text-xs text-muted-foreground" title={hint}>{hint}</span>
      </div>
    </button>
  )
}

function ChurnCard({ label, hint, bucket, currency, loading }: { label: string; hint: string; bucket: ChurnBucket; currency: string; loading: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      {loading ? (
        <Skeleton className="h-8 w-32" />
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{bucket.count.toLocaleString('es-AR')}</span>
          <span className="text-sm tabular-nums text-destructive">{`−${formatMoney(bucket.mrr, currency)} MRR`}</span>
        </div>
      )}
      {!loading && (
        <span className="text-xs text-foreground">
          {bucket.requested > 0
            ? `Incluye ${bucket.requested} en "Solicita cancelación" (−${formatMoney(bucket.requestedMrr, currency)} MRR)`
            : 'Sin clientes en "Solicita cancelación" en el período'}
        </span>
      )}
      <span className="text-xs text-muted-foreground">{hint}</span>
    </div>
  )
}

/**
 * Clientes y onboarding (estado actual) más las bajas del período del tablero.
 * Mismo cálculo que el directorio de Clientes: en onboarding = NPO sin cierre, finalizado = NPO con cierre, sin onboarding = VPO.
 */
export function AureliaClientMetrics({
  clients,
  config,
  configLoading,
  churnRange,
  periodLabel,
  currency,
  onOpenClient,
}: {
  clients: AureliaClient[]
  config: ConfigResult
  configLoading: boolean
  /** Período del tablero con Hoy / Este mes / Año en curso completos, para incluir cancelaciones agendadas. */
  churnRange: DateRange
  periodLabel: string
  currency: string
  onOpenClient: (client: AureliaClient) => void
}) {
  const [list, setList] = useState<ClientList | null>(null)
  const followup = useAureliaFollowup()
  const followupReady = followup.data?.available ? followup.data : null
  const followupLoading = followup.isLoading && !followup.data
  const configReady = 'byClient' in config ? config : null

  const rows = useMemo(
    () =>
      buildDirectoryRows({
        clients,
        onboarding: NO_ONBOARDING_DATA,
        configByClient: configReady?.byClient ?? null,
        activityByClient: null,
        activityHours: null,
        emptyConfig: emptyClientConfig,
        emptyActivity: emptyClientActivity,
        followupByClient: new Map((followupReady?.followups ?? []).map((item) => [item.clientId, item])),
        pendingTasks: null,
        meetingsByClient: null,
      }),
    [clients, configReady, followupReady],
  )
  const activeRows = useMemo(() => rows.filter((row) => row.client.status !== 'churned'), [rows])
  const summary = useMemo(() => directorySummary(activeRows), [activeRows])
  const churn = useMemo(() => churnSummary(rows, churnRange), [rows, churnRange])
  // Los onboardings ya cerrados cuentan aunque el cliente se haya dado de baja después.
  const duration = useMemo(() => onboardingDurationSummary(rows), [rows])
  const open = (key: string, title: string, description: string, test: (row: DirectoryRow) => boolean, href = CLIENTS_HREF) =>
    setList({ key, title, description, clients: activeRows.filter(test).map((row) => row.client), href })
  const followupMessage = followup.data && !followup.data.available ? followup.data.message : null
  const alertsHint = configLoading ? 'cargando estado de los agentes...' : configReady ? 'estado crítico, atención o configuración' : 'message' in config ? config.message : 'sin estado de los agentes'

  return (
    <section aria-labelledby="aurelia-client-metrics-title" className="flex flex-col gap-3">
      <h2 id="aurelia-client-metrics-title" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Clientes y onboarding</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard label="Clientes" value={summary.total} hint={summary.unset > 0 && !followupLoading ? `activos · ${summary.unset} sin VPO / NPO` : 'activos'} loading={false} onOpen={() => open('total', 'Clientes activos', 'Todos los clientes que no se dieron de baja.', () => true)} />
        <MetricCard label="En onboarding" value={followupMessage ? null : summary.in_onboarding} hint={followupMessage ?? 'NPO sin fecha de cierre'} loading={followupLoading} onOpen={() => open('in_onboarding', 'En onboarding', 'NPO sin fecha de cierre.', (row) => row.onboardingStatus === 'in_onboarding')} />
        <MetricCard label="Onboarding finalizado" value={followupMessage ? null : summary.finished} hint={followupMessage ?? 'NPO con fecha de cierre'} loading={followupLoading} onOpen={() => open('finished', 'Onboarding finalizado', 'NPO con fecha de cierre.', (row) => row.onboardingStatus === 'finished')} />
        <MetricCard label="Sin onboarding" value={followupMessage ? null : summary.no_onboarding} hint={followupMessage ?? 'VPO'} loading={followupLoading} onOpen={() => open('no_onboarding', 'Sin onboarding', 'VPO.', (row) => row.onboardingStatus === 'no_onboarding')} />
        <MetricCard label="Con alertas" value={configReady ? summary.alerts : null} hint={alertsHint} loading={configLoading} onOpen={() => open('alerts', 'Con alertas', 'Estado crítico, atención o configuración.', hasAlerts, `${CLIENTS_HREF}?vista=alerts`)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {REQUEST_STATES.map((state) => (
          <MetricCard
            key={state}
            label={subscriptionStateLabel(state)}
            value={followupMessage ? null : summary.requests[state].count}
            hint={followupMessage ?? `${formatMoney(summary.requests[state].mrr, currency)} / mes en planes`}
            loading={followupLoading}
            onOpen={() => open(state, subscriptionStateLabel(state), `Clientes en "${subscriptionStateLabel(state)}".`, (row) => row.subscription.state === state)}
          />
        ))}
      </div>

      <div className="flex flex-col gap-0.5 pt-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{`Bajas · ${periodLabel}`}</h3>
        <p className="text-xs text-muted-foreground">Bajas con fecha en el período más los clientes en &quot;Solicita cancelación&quot;, según su fecha de cancelación (aunque sea más adelante en el mes); sin fecha cargada, cuentan si el período incluye hoy.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ChurnCard label="Bajas con onboarding" hint="NPO · MRR = plan mensual" bucket={churn.withOnboarding} currency={currency} loading={followupLoading} />
        <ChurnCard label="Bajas sin onboarding" hint="VPO · MRR = plan mensual" bucket={churn.withoutOnboarding} currency={currency} loading={followupLoading} />
      </div>
      {!followupLoading && churn.unset.count > 0 && (
        <p className="text-xs text-muted-foreground">
          {`Además, ${churn.unset.count} ${churn.unset.count === 1 ? 'baja no tiene' : 'bajas no tienen'} VPO / NPO marcado (−${formatMoney(churn.unset.mrr, currency)} MRR).`}
        </p>
      )}

      <div className="pt-2">
        <OnboardingDurationSection summary={duration} loading={followupLoading} />
      </div>

      <AureliaClientListSheet list={list} currency={currency} onClose={() => setList(null)} onOpenClient={(client) => { setList(null); onOpenClient(client) }} />
    </section>
  )
}
