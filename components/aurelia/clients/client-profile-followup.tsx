'use client'

import { useMemo, useState } from 'react'
import { CalendarDays, ClipboardList, ListPlus, Pencil, SquareKanban } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { addOnboardingObservation, updateOnboardingObservation } from '@/app/actions/aurelia-followup'
import { formatDate } from '@/lib/aurelia/metrics'
import { DEV_STAGES, type DevTask, type OnboardingFollowup, type OnboardingObservation, type TeamMember } from '@/lib/aurelia/followup-shared'
import { CommentBody } from '@/components/aurelia/comments/comment-body'
import { CommentEditor } from '@/components/aurelia/comments/comment-editor'
import type { ClientActions } from './use-client-actions'

const EMPTY_TEAM: TeamMember[] = []

type Item =
  | { kind: 'observation'; date: string; observation: OnboardingObservation }
  | { kind: 'task'; date: string; task: DevTask }

const stageLabel = (etapa: DevTask['etapa']) => DEV_STAGES.find((stage) => stage.id === etapa)?.label ?? etapa

function FollowupFacts({ followup, onEdit }: { followup: OnboardingFollowup | undefined; onEdit: (() => void) | null }) {
  return (
    <div className="flex items-end justify-between gap-3 rounded-lg border p-3">
      <dl className="flex flex-wrap gap-x-6 gap-y-2">
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">Primera reunión</dt>
          <dd className="text-sm font-medium tabular-nums">{formatDate(followup?.primeraReunion ?? null)}</dd>
        </div>
        <div className="flex flex-col gap-0.5">
          <dt className="text-xs text-muted-foreground">Cierre de onboarding</dt>
          <dd className="text-sm font-medium tabular-nums">{formatDate(followup?.cierreOnboarding ?? null)}</dd>
        </div>
      </dl>
      <Button variant="ghost" size="sm" onClick={() => onEdit?.()} disabled={!onEdit}>
        <CalendarDays className="size-4" aria-hidden="true" />
        Editar fechas
      </Button>
    </div>
  )
}

function ObservationItem({ observation, date, people, canEdit, folder, onSaved }: { observation: OnboardingObservation; date: string; people: TeamMember[]; canEdit: boolean; folder: string; onSaved: () => Promise<unknown> }) {
  const [editing, setEditing] = useState(false)

  if (editing) {
    return (
      <li>
        <CommentEditor
          initial={observation.comentario}
          people={people}
          folder={folder}
          submitLabel="Guardar"
          autoFocus
          onCancel={() => setEditing(false)}
          onSubmit={async (text) => {
            const result = await updateOnboardingObservation(observation.id, text)
            if (result.error) {
              toast.error(result.error)
              return false
            }
            await onSaved()
            setEditing(false)
            return true
          }}
        />
      </li>
    )
  }

  return (
    <li className="group flex gap-3 rounded-lg border bg-card p-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <ClipboardList className="size-4" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <CommentBody text={observation.comentario} people={people} />
        <p className="text-xs text-muted-foreground">
          Comentario · {observation.autorName ?? 'Sin autor'} · {formatDate(date)}
        </p>
      </div>
      {canEdit && (
        <Button
          variant="ghost"
          size="icon"
          className="size-7 shrink-0 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100"
          onClick={() => setEditing(true)}
          aria-label="Editar comentario"
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </Button>
      )}
    </li>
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

  const people = devReady?.team ?? EMPTY_TEAM
  const viewerId = devReady?.viewerId ?? null
  const folder = client.id.replace(/[^a-zA-Z0-9_-]/g, '_')

  const loading = !followup.data || !dev.data
  const unavailable = [followup.data, dev.data].filter((data): data is { available: false; message: string } => Boolean(data && !data.available))

  return (
    <section className="flex flex-col gap-4" aria-labelledby={`seguimiento-${client.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`seguimiento-${client.id}`} className="text-base font-semibold">Comentarios y tareas</h2>
        <Button variant="outline" size="sm" onClick={() => actions.newTask?.(client)} disabled={!actions.newTask}>
          <ListPlus className="size-4" aria-hidden="true" />
          Nueva tarea
        </Button>
      </div>

      <CommentEditor
        people={people}
        folder={folder}
        placeholder="Escribí un comentario sobre el cliente... (usá @ para mencionar)"
        disabled={!followupReady}
        onSubmit={async (text) => {
          const result = await addOnboardingObservation({ clientId: client.id, clientName: client.name, fecha: null, comentario: text })
          if (result.error) {
            toast.error(result.error)
            return false
          }
          await followup.mutate()
          return true
        }}
      />

      {unavailable.map((data) => (
        <p key={data.message} className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{data.message}</p>
      ))}

      {followupReady && <FollowupFacts followup={actions.followupByClient.get(client.id)} onEdit={actions.openFollowup ? () => actions.openFollowup?.(client) : null} />}

      {loading ? (
        <p className="text-sm text-muted-foreground">Cargando seguimiento…</p>
      ) : items.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">Todavía no hay comentarios ni tareas para este cliente.</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {items.map((item) =>
            item.kind === 'observation' ? (
              <ObservationItem
                key={`o-${item.observation.id}`}
                observation={item.observation}
                date={item.date}
                people={people}
                folder={folder}
                canEdit={Boolean(viewerId) && item.observation.autorId === viewerId}
                onSaved={() => followup.mutate()}
              />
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
    </section>
  )
}
