'use client'

import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { PERIOD_OPTIONS, formatMoney, type PeriodKey } from '@/lib/aurelia/metrics'
import { REQUEST_STATES, type ChurnBucket, type ChurnSummary, type DirectorySummary, type OnboardingStatusFilter, type RequestState } from '@/lib/aurelia/client-directory'
import { subscriptionStateLabel, type SubscriptionState } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'

function SummaryCard({ label, value, hint, active, loading, onClick }: { label: string; value: number; hint: string; active?: boolean; loading?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={onClick ? Boolean(active) : undefined}
      className={cn(
        'flex flex-col gap-1 rounded-xl border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active && 'border-primary bg-primary/5',
      )}
    >
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      {loading ? <Skeleton className="h-8 w-12" /> : <span className="text-2xl font-semibold tabular-nums tracking-tight text-foreground">{value.toLocaleString('es-AR')}</span>}
      <span className="truncate text-xs text-muted-foreground" title={hint}>{hint}</span>
    </button>
  )
}

/** Totales sobre los clientes que pasan los filtros. Las de onboarding aplican ese filtro al tocarlas. */
export function DirectorySummaryCards({
  summary,
  onboardingStatus,
  onOnboardingStatus,
  alertsActive,
  onAlerts,
  loadingFollowup,
  subscriptions,
  onSubscriptions,
  currency,
}: {
  summary: DirectorySummary
  onboardingStatus: OnboardingStatusFilter
  onOnboardingStatus: (status: OnboardingStatusFilter) => void
  alertsActive: boolean
  onAlerts: () => void
  loadingFollowup: boolean
  subscriptions: SubscriptionState[]
  onSubscriptions: (subscriptions: SubscriptionState[]) => void
  currency: string
}) {
  const toggle = (status: OnboardingStatusFilter) => onOnboardingStatus(onboardingStatus === status ? 'all' : status)
  const only = (state: RequestState) => subscriptions.length === 1 && subscriptions[0] === state
  return (
    <section aria-label="Resumen de clientes" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <SummaryCard label="Clientes" value={summary.total} hint={summary.unset > 0 ? `${summary.unset} sin VPO / NPO` : 'con los filtros aplicados'} active={onboardingStatus === 'all' && !alertsActive} onClick={() => onOnboardingStatus('all')} />
      <SummaryCard label="En onboarding" value={summary.in_onboarding} hint="NPO sin fecha de cierre" active={onboardingStatus === 'in_onboarding'} loading={loadingFollowup} onClick={() => toggle('in_onboarding')} />
      <SummaryCard label="Onboarding finalizado" value={summary.finished} hint="NPO con fecha de cierre" active={onboardingStatus === 'finished'} loading={loadingFollowup} onClick={() => toggle('finished')} />
      <SummaryCard label="Sin onboarding" value={summary.no_onboarding} hint="VPO" active={onboardingStatus === 'no_onboarding'} loading={loadingFollowup} onClick={() => toggle('no_onboarding')} />
      <SummaryCard label="Con alertas" value={summary.alerts} hint="estado crítico, atención o configuración" active={alertsActive} onClick={onAlerts} />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {REQUEST_STATES.map((state) => (
          <SummaryCard
            key={state}
            label={subscriptionStateLabel(state)}
            value={summary.requests[state].count}
            hint={`${formatMoney(summary.requests[state].mrr, currency)} / mes en planes`}
            active={only(state)}
            loading={loadingFollowup}
            onClick={() => onSubscriptions(only(state) ? [] : [state])}
          />
        ))}
      </div>
    </section>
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

export function ChurnCards({
  churn,
  currency,
  period,
  onPeriod,
  customRange,
  onCustomRange,
  loadingFollowup,
}: {
  churn: ChurnSummary
  currency: string
  period: PeriodKey
  onPeriod: (period: PeriodKey) => void
  customRange: { from: string; to: string }
  onCustomRange: (range: { from: string; to: string }) => void
  loadingFollowup: boolean
}) {
  return (
    <section aria-labelledby="clients-churn-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id="clients-churn-title" className="text-sm font-semibold text-foreground">Bajas del período</h2>
          <p className="text-xs text-muted-foreground">Bajas con fecha en el período más los clientes en &quot;Solicita cancelación&quot;, según su fecha de cancelación (aunque sea más adelante en el mes); sin fecha cargada, cuentan si el período incluye hoy.</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Select value={period} onValueChange={(value) => onPeriod(value as PeriodKey)}>
            <SelectTrigger size="sm" className="h-8 w-44 text-xs" aria-label="Período de las bajas">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {period === 'custom' && (
            <>
              <Input type="date" value={customRange.from} max={customRange.to} onChange={(event) => event.target.value && onCustomRange({ ...customRange, from: event.target.value })} className="h-8 w-36 text-xs" aria-label="Bajas desde" />
              <span className="text-xs text-muted-foreground">a</span>
              <Input type="date" value={customRange.to} min={customRange.from} onChange={(event) => event.target.value && onCustomRange({ ...customRange, to: event.target.value })} className="h-8 w-36 text-xs" aria-label="Bajas hasta" />
            </>
          )}
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <ChurnCard label="Bajas con onboarding" hint="NPO · MRR = plan mensual" bucket={churn.withOnboarding} currency={currency} loading={loadingFollowup} />
        <ChurnCard label="Bajas sin onboarding" hint="VPO · MRR = plan mensual" bucket={churn.withoutOnboarding} currency={currency} loading={loadingFollowup} />
      </div>
      {churn.unset.count > 0 && (
        <p className="text-xs text-muted-foreground">
          {`Además, ${churn.unset.count} ${churn.unset.count === 1 ? 'baja no tiene' : 'bajas no tienen'} VPO / NPO marcado (−${formatMoney(churn.unset.mrr, currency)} MRR).`}
        </p>
      )}
    </section>
  )
}
