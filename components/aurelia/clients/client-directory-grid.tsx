'use client'

import Link from 'next/link'
import { ListPlus, MessageSquarePlus, Play, Square } from 'lucide-react'
import { formatMoney } from '@/lib/aurelia/metrics'
import type { OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import type { DirectoryRow } from '@/lib/aurelia/client-directory'
import { cn } from '@/lib/utils'
import { ClientHealthControl, LatestNps } from './client-health-control'
import { OnboardingProcessBadge } from './onboarding-process'
import { RowFollowup, SubscriptionBadge } from './row-followup'
import { QuickAction, clientHref, type RowActions } from './client-directory-table'
import { SignalList } from './client-signals'
import { OnboardingProgress } from './onboarding-progress'
import { Assignee } from './assignee'
import { RubroSelect } from './rubro-select'

const EDGE = { critical: 'border-t-status-rojo', warning: 'border-t-status-amarillo', setup: 'border-t-chart-3', ok: 'border-t-status-verde' } as const

export function ClientDirectoryGrid({ rows, stages, currency, actions, configLoaded }: { rows: DirectoryRow[]; stages: OnboardingStage[]; currency: string; actions: RowActions; configLoaded: boolean }) {
  if (rows.length === 0) {
    return <p className="rounded-lg border py-10 text-center text-sm text-muted-foreground">Ningún cliente coincide con los filtros.</p>
  }
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((row) => {
        const { client } = row
        const timing = actions.runningClientId === client.id
        const known = row.manualHealth !== null || configLoaded
        return (
          <li key={client.id} className={cn('group relative flex flex-col gap-3 rounded-lg border border-t-2 bg-card p-4 transition-colors hover:bg-muted/40', known ? EDGE[row.health] : 'border-t-border')}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col">
                <Link
                  href={clientHref(client.id)}
                  className="truncate font-medium text-foreground after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
                >
                  {client.name}
                </Link>
                <span className="truncate text-xs text-muted-foreground">
                  {client.planName ?? 'Sin plan'}
                  {client.planMonthlyPrice ? ` · ${formatMoney(client.planMonthlyPrice, currency)} / mes` : ''}
                </span>
                <Assignee row={row} className="mt-1" />
                <div className="relative z-10 mt-1.5 w-fit max-w-full">
                  <RubroSelect client={client} rubro={row.rubro} size="sm" className="max-w-48" />
                </div>
                <SubscriptionBadge subscription={row.subscription} className="mt-1.5" />
              </div>
              <div className="relative z-10 shrink-0">
                <LatestNps nps={row.nps} compact />
              </div>
            </div>

            <div className="flex items-start gap-2">
              <OnboardingProcessBadge process={row.process} className="mt-px" />
              <div className="min-w-0 flex-1">
                <OnboardingProgress onboarding={row.onboarding} stages={stages} />
              </div>
            </div>

            <RowFollowup row={row} />

            <div className="relative z-10 mt-auto flex items-center justify-between gap-2 border-t pt-2">
              <div className="flex min-w-0 items-center gap-2">
                <ClientHealthControl row={row} configLoaded={configLoaded} onChange={actions.onHealthChange} />
                <SignalList signals={row.signals} />
              </div>
              <div className="flex items-center gap-0.5">
                <QuickAction label={timing ? 'Detener timer' : 'Iniciar timer'} onClick={() => actions.onToggleTimer(row)} disabled={actions.timerPending}>
                  {timing ? <Square className="size-4 fill-current text-primary" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
                </QuickAction>
                <QuickAction label="Nueva tarea" onClick={() => actions.onNewTask?.(row)} disabled={!actions.onNewTask}>
                  <ListPlus className="size-4" aria-hidden="true" />
                </QuickAction>
                <QuickAction label="Comentar" onClick={() => actions.onComment?.(row)} disabled={!actions.onComment}>
                  <MessageSquarePlus className="size-4" aria-hidden="true" />
                </QuickAction>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
