'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ListPlus, MessageSquarePlus, Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatDate, formatMoney } from '@/lib/aurelia/metrics'
import type { OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import type { DirectoryRow, SortState } from '@/lib/aurelia/client-directory'
import { SortableHead } from './directory-sort'
import type { ClientHealth } from '@/lib/aurelia/controller-shared'
import { ClientHealthControl, LatestNps } from './client-health-control'
import { OnboardingProcessBadge } from './onboarding-process'
import { RowFollowup, SubscriptionBadge } from './row-followup'
import { SignalList } from './client-signals'
import { OnboardingProgress } from './onboarding-progress'
import { Assignee } from './assignee'

export const clientHref = (id: string) => `/dashboard/aurelia/clientes/${encodeURIComponent(id)}`

export type RowActions = {
  runningClientId: string | null
  timerPending: boolean
  onToggleTimer: (row: DirectoryRow) => void
  onNewTask: ((row: DirectoryRow) => void) | null
  onComment: ((row: DirectoryRow) => void) | null
  onHealthChange: (row: DirectoryRow, health: ClientHealth | null) => void
}

export function QuickAction({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon" className="size-8" onClick={onClick} disabled={disabled} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

type TableProps = { rows: DirectoryRow[]; stages: OnboardingStage[]; currency: string; actions: RowActions; configLoaded: boolean; sort: SortState; onSort: (sort: SortState) => void }

export function ClientDirectoryTable({ rows, stages, currency, actions, configLoaded, sort, onSort }: TableProps) {
  const router = useRouter()

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <SortableHead label="Cliente" sortKey="name" sort={sort} onSort={onSort} />
            <SortableHead label="Estado" sortKey="health" sort={sort} onSort={onSort} />
            <SortableHead label="Onboarding" sortKey="process" sort={sort} onSort={onSort} />
            <SortableHead label="Último NPS" sortKey="nps" sort={sort} onSort={onSort} />
            <TableHead>Tareas y reuniones</TableHead>
            <TableHead>Plan</TableHead>
            <TableHead>Registro · Activación · Baja</TableHead>
            <TableHead><span className="sr-only">Acciones rápidas</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="py-10 text-center text-sm text-muted-foreground">Ningún cliente coincide con los filtros.</TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const { client } = row
              const timing = actions.runningClientId === client.id
              return (
                <TableRow key={client.id} className="group cursor-pointer" onClick={() => router.push(clientHref(client.id))}>
                  <TableCell>
                    <Link href={clientHref(client.id)} onClick={(event) => event.stopPropagation()} className="flex flex-col rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="font-medium text-foreground">{client.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{client.email ?? 'Sin email'}</span>
                    </Link>
                    <Assignee row={row} className="mt-1 flex" />
                    <SubscriptionBadge subscription={row.subscription} className="mt-1" />
                  </TableCell>
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <div className="flex items-center gap-3">
                      <ClientHealthControl row={row} configLoaded={configLoaded} onChange={actions.onHealthChange} />
                      <SignalList signals={row.signals} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-start gap-2">
                      <OnboardingProcessBadge process={row.process} className="mt-px" />
                      <OnboardingProgress onboarding={row.onboarding} stages={stages} />
                    </div>
                  </TableCell>
                  <TableCell>
                    <LatestNps nps={row.nps} />
                  </TableCell>
                  <TableCell>
                    <RowFollowup row={row} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span className="flex flex-col">
                      <span className="text-sm">{client.planName ?? '—'}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{client.planMonthlyPrice ? `${formatMoney(client.planMonthlyPrice, currency)} / mes` : 'Sin monto'}</span>
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs leading-relaxed text-muted-foreground tabular-nums">
                    <span className="block">Registro <span className="text-foreground">{formatDate(client.startedAt)}</span></span>
                    <span className="block">
                      Activ. <span className="text-foreground">{formatDate(client.activatedAt)}</span>
                      {client.churnedAt && <> · Baja <span className="text-foreground">{formatDate(client.churnedAt)}</span></>}
                    </span>
                  </TableCell>
                  <TableCell onClick={(event) => event.stopPropagation()}>
                    <div className="flex items-center justify-end gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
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
                  </TableCell>
                </TableRow>
              )
            })
          )}
        </TableBody>
      </Table>
    </div>
  )
}
