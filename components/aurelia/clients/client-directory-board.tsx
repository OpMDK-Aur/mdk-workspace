'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { formatMoney } from '@/lib/aurelia/metrics'
import type { OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import { groupByStage, isHiddenBoardStage, rowStageId, type DirectoryRow } from '@/lib/aurelia/client-directory'
import { cn } from '@/lib/utils'
import { OnboardingProcessBadge } from './onboarding-process'
import { NextMeeting, SubscriptionBadge } from './row-followup'
import { ClientHealthControl } from './client-health-control'
import type { ClientHealth } from '@/lib/aurelia/controller-shared'
import { clientHref } from './client-directory-table'
import { Assignee } from './assignee'
import { RubroSelect } from './rubro-select'

const HEALTH_EDGE = { critical: 'border-l-status-rojo', warning: 'border-l-status-amarillo', setup: 'border-l-chart-3', ok: 'border-l-status-verde' } as const

function daysLabel(days: number | null) {
  if (days === null) return null
  if (days === 0) return 'Entró hoy'
  return days === 1 ? '1 día en la etapa' : `${days} días en la etapa`
}

type HealthChange = (row: DirectoryRow, health: ClientHealth | null) => void

function BoardCard({ row, currency, configLoaded, onHealthChange }: { row: DirectoryRow; currency: string; configLoaded: boolean; onHealthChange: HealthChange }) {
  const { client, onboarding } = row
  const known = row.manualHealth !== null || configLoaded
  const days = daysLabel(onboarding.daysInStage)
  return (
    <li className={cn('relative flex flex-col gap-1.5 rounded-lg border border-l-2 bg-card p-3 transition-colors hover:bg-muted/40', known ? HEALTH_EDGE[row.health] : 'border-l-border')}>
      <div className="flex items-center gap-2">
        <Link
          href={clientHref(client.id)}
          className="truncate text-sm font-medium text-foreground after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {client.name}
        </Link>
      </div>
      <span className="truncate text-xs text-muted-foreground">
        {client.planName ?? 'Sin plan'}
        {client.planMonthlyPrice ? ` · ${formatMoney(client.planMonthlyPrice, currency)} / mes` : ''}
      </span>
      <Assignee row={row} />
      <div className="flex flex-wrap items-center gap-1.5">
        <OnboardingProcessBadge process={row.process} />
        <SubscriptionBadge subscription={row.subscription} />
      </div>
      {days && (
        <span className={cn('text-xs', onboarding.stalled ? 'font-medium text-status-amarillo' : 'text-muted-foreground')}>
          {onboarding.stalled ? `Trabado · ${days}` : days}
        </span>
      )}
      <div className="relative z-10 flex min-w-0 flex-col gap-1.5 border-t pt-1.5">
        {row.nextMeeting ? <NextMeeting meeting={row.nextMeeting} /> : <span className="text-xs text-muted-foreground">Sin reunión agendada</span>}
        <div className="flex min-w-0 items-center justify-between gap-2">
          <ClientHealthControl row={row} configLoaded={configLoaded} onChange={onHealthChange} />
          <RubroSelect client={client} rubro={row.rubro} size="sm" className="max-w-36" />
        </div>
      </div>
    </li>
  )
}

/** Clientes que pasan los filtros, en columnas por etapa del pipeline de onboarding del CRM. */
export function ClientDirectoryBoard({ rows, stages, currency, configLoaded, onHealthChange }: { rows: DirectoryRow[]; stages: OnboardingStage[]; currency: string; configLoaded: boolean; onHealthChange: HealthChange }) {
  const { columns, hidden } = useMemo(() => {
    const hiddenStages = stages.filter(isHiddenBoardStage)
    const hiddenIds = new Set(hiddenStages.map((stage) => stage.id))
    const shown = rows.filter((row) => !hiddenIds.has(rowStageId(row) ?? ''))
    return {
      columns: groupByStage(shown, stages.filter((stage) => !hiddenIds.has(stage.id))),
      hidden: { count: rows.length - shown.length, names: hiddenStages.map((stage) => stage.name) },
    }
  }, [rows, stages])
  if (rows.length === 0) {
    return <p className="rounded-lg border py-10 text-center text-sm text-muted-foreground">Ningún cliente coincide con los filtros.</p>
  }
  return (
    <div className="flex flex-col gap-2">
      {hidden.count > 0 && (
        <p className="text-xs text-muted-foreground">
          {`${hidden.count} ${hidden.count === 1 ? 'cliente está' : 'clientes están'} en ${hidden.names.join(' o ')} y no ${hidden.count === 1 ? 'se muestra' : 'se muestran'} en esta vista. Están en la vista de lista.`}
        </p>
      )}
      <div className="-mx-1 overflow-x-auto px-1 pb-2">
        <ol className="flex min-w-max items-start gap-3" aria-label="Clientes por etapa de onboarding">
          {columns.map((column) => {
            const name = column.stage?.name ?? 'Sin etapa'
            const headingId = `stage-column-${column.stage?.id ?? 'none'}`
            return (
              <li key={column.stage?.id ?? 'none'} className="flex w-64 shrink-0 flex-col gap-2 rounded-xl border bg-muted/30 p-2" aria-labelledby={headingId}>
                <div className="flex flex-col gap-0.5 px-1 pt-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 id={headingId} className="truncate text-xs font-semibold uppercase tracking-wide text-foreground" title={name}>{name}</h3>
                    <span className="text-sm font-semibold tabular-nums text-foreground">{column.rows.length}</span>
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {column.stage ? `${formatMoney(column.mrr, currency)} MRR` : 'Sin oportunidad o etapa desconocida'}
                  </span>
                </div>
                {column.rows.length === 0 ? (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">Sin clientes</p>
                ) : (
                  <ul className="flex max-h-[32rem] flex-col gap-2 overflow-y-auto">
                    {column.rows.map((row) => <BoardCard key={row.client.id} row={row} currency={currency} configLoaded={configLoaded} onHealthChange={onHealthChange} />)}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      </div>
    </div>
  )
}
