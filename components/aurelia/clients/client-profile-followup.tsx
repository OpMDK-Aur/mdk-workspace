'use client'

import { useMemo } from 'react'
import { ClipboardList, ListPlus, MessageSquareText, SquareKanban } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatDate } from '@/lib/aurelia/metrics'
import { DEV_STAGES, type DevTask, type OnboardingFollowup, type OnboardingObservation } from '@/lib/aurelia/followup-shared'
import type { ClientActions } from './use-client-actions'

type Item =
  | { kind: 'observation'; date: string; observation: OnboardingObservation }
  | { kind: 'task'; date: string; task: DevTask }

const stageLabel = (etapa: DevTask['etapa']) => DEV_STAGES.find((stage) => stage.id === etapa)?.label ?? etapa

function FollowupFacts({ followup }: { followup: OnboardingFollowup | undefined }) {
  const surveys = (followup?.encuestas ?? []).filter((survey) => survey.fecha || survey.nota !== null)
  return (
    <dl className="grid grid-cols-2 gap-4 rounded-lg border p-4 sm:grid-cols-4">
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground">Primera reunión</dt>
        <dd className="text-sm font-medium tabular-nums">{formatDate(followup?.primeraReunion ?? null)}</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground">Cierre de onboarding</dt>
        <dd className="text-sm font-medium tabular-nums">{formatDate(followup?.cierreOnboarding ?? null)}</dd>
      </div>
      <div className="col-span-2 flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground">Encuestas NPS</dt>
        <dd className="text-sm font-medium tabular-nums">
          {surveys.length === 0 ? '—' : surveys.map((survey) => `${survey.nota ?? '—'}/5 (${formatDate(survey.fecha)})`).join(' · ')}
        </dd>
      </div>
    </dl>
  )
}

export function ClientProfileFollowup({ client, actions }: { client: { id: string; name: string }; actions: ClientActions }) {
  const { followupReady, devReady, followup, dev } = actions

  const items = useMemo<Item[]>(() => {
    const observations: Item[] = (followupReady?.observations ?? [])
      .filter((observation) => observation.clientId === client.id)
      .map((observation) => ({ kind: 'observation', date: observation.fecha || observation.createdAt, observation }))
    const tasks: Item[] = (devReady?.tasks ?? []).filter((task) => task.clientId === client.id).map((task) => ({ kind: 'task', date: task.fechaPedido, task }))
    return [...observations, ...tasks].sort((a, b) => b.date.localeCompare(a.date))
  }, [followupReady, devReady, client.id])

  const loading = !followup.data || !dev.data
  const unavailable = [followup.data, dev.data].filter((data): data is { available: false; message: string } => Boolean(data && !data.available))

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Comentarios y tareas del cliente, del más reciente al más viejo.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => actions.openFollowup?.(client)} disabled={!actions.openFollowup}>
            <MessageSquareText className="size-4" aria-hidden="true" />
            Comentar o editar seguimiento
          </Button>
          <Button onClick={() => actions.newTask?.(client)} disabled={!actions.newTask}>
            <ListPlus className="size-4" aria-hidden="true" />
            Nueva tarea
          </Button>
        </div>
      </div>

      {unavailable.map((data) => (
        <p key={data.message} className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{data.message}</p>
      ))}

      {followupReady && <FollowupFacts followup={actions.followupByClient.get(client.id)} />}

      {loading ? (
        <p className="text-sm text-muted-foreground">Cargando seguimiento…</p>
      ) : items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Todavía no hay comentarios ni tareas para este cliente.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {items.map((item) =>
            item.kind === 'observation' ? (
              <li key={`o-${item.observation.id}`} className="flex gap-3 rounded-lg border bg-card p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <ClipboardList className="size-4" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="whitespace-pre-wrap text-pretty text-sm leading-relaxed">{item.observation.comentario}</p>
                  <p className="text-xs text-muted-foreground">
                    Comentario · {item.observation.autorName ?? 'Sin autor'} · {formatDate(item.date)}
                  </p>
                </div>
              </li>
            ) : (
              <li key={`t-${item.task.id}`}>
                <button
                  type="button"
                  onClick={() => actions.openTask?.({ task: item.task })}
                  disabled={!actions.openTask}
                  className="flex w-full gap-3 rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <SquareKanban className="size-4" aria-hidden="true" />
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{item.task.titulo}</span>
                      <Badge variant="outline" className="font-normal">{stageLabel(item.task.etapa)}</Badge>
                      {item.task.prioridad && <Badge variant="outline" className="border-status-rojo/30 font-normal text-status-rojo">Prioridad</Badge>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Tarea · {item.task.asignadoName ?? 'Sin asignar'} · pedida {formatDate(item.task.fechaPedido)}
                      {item.task.fechaFin ? ` · cerrada ${formatDate(item.task.fechaFin)}` : ''}
                    </p>
                  </div>
                </button>
              </li>
            ),
          )}
        </ol>
      )}
    </div>
  )
}
