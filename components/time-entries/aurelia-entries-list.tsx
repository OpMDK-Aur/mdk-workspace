'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Pencil, Play, Trash2 } from 'lucide-react'
import { AureliaEntryEditor } from './aurelia-entry-editor'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useAureliaTime, useNow } from '@/components/aurelia/use-aurelia-time'
import { entrySeconds, formatDuration, todayInArgentina, type AureliaTimeEntry } from '@/lib/aurelia/time-shared'

type Period = 'week' | 'month' | 'last30' | 'all'
const PERIODS: { id: Period; label: string }[] = [
  { id: 'week', label: 'Esta semana' },
  { id: 'month', label: 'Este mes' },
  { id: 'last30', label: 'Últimos 30 días' },
  { id: 'all', label: 'Todo' },
]

function periodStart(period: Period): string | null {
  const today = todayInArgentina()
  const date = new Date(`${today}T12:00:00`)
  if (period === 'week') date.setDate(date.getDate() - ((date.getDay() + 6) % 7))
  else if (period === 'month') date.setDate(1)
  else if (period === 'last30') date.setDate(date.getDate() - 29)
  else return null
  return todayInArgentina(date)
}

const timeOf = (value: string) => new Date(value).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' })
const dayLabel = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })

/**
 * Horas cargadas en Aurelia (entradas_de_tiempo_aurelia). Cada usuario ve las
 * suyas; los administradores ven las de todos y pueden filtrar por usuario.
 */
export function AureliaEntriesList({ isAdmin, currentUserId }: { isAdmin: boolean; currentUserId?: string }) {
  const time = useAureliaTime()
  const [period, setPeriod] = useState<Period>('month')
  const [person, setPerson] = useState<string>('all')
  const [editing, setEditing] = useState<AureliaTimeEntry | null>(null)
  const data = time.data?.available ? time.data : null
  const running = data?.running ?? null
  const now = useNow(Boolean(running))
  const me = data?.userId ?? currentUserId

  const people = useMemo(() => {
    const names = new Map<string, string>()
    for (const entry of data?.entries ?? []) names.set(entry.colaboradorId, entry.colaboradorName)
    return [...names].sort((a, b) => a[1].localeCompare(b[1], 'es'))
  }, [data])

  const visible = useMemo(() => {
    const from = periodStart(period)
    return (data?.entries ?? []).filter((entry) => {
      if (!isAdmin && entry.colaboradorId !== me) return false
      if (isAdmin && person !== 'all' && entry.colaboradorId !== person) return false
      return !from || entry.fecha >= from
    })
  }, [data, period, person, isAdmin, me])

  const days = useMemo(() => {
    const groups = new Map<string, AureliaTimeEntry[]>()
    for (const entry of visible) groups.set(entry.fecha, [...(groups.get(entry.fecha) ?? []), entry])
    return [...groups].sort((a, b) => b[0].localeCompare(a[0]))
  }, [visible])

  const total = visible.reduce((sum, entry) => sum + entrySeconds(entry, now), 0)

  if (time.isLoading) return <p className="text-sm text-muted-foreground">Cargando horas de Aurelia...</p>
  if (time.data && !time.data.available) return <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">{time.data.message}</p>

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={period} onValueChange={(value) => setPeriod(value as Period)}>
            <SelectTrigger className="h-9 w-40" aria-label="Período">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODS.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {isAdmin && (
            <Select value={person} onValueChange={setPerson}>
              <SelectTrigger className="h-9 w-52" aria-label="Usuario">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los usuarios</SelectItem>
                {people.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold tabular-nums text-foreground">{formatDuration(total)}</span> en {visible.length} {visible.length === 1 ? 'entrada' : 'entradas'}
        </p>
      </div>

      {days.length === 0 ? (
        <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
          No hay horas de Aurelia en este período. Se cargan con el timer de la ficha de cada cliente.
        </p>
      ) : (
        <div className="flex flex-col gap-5">
          {days.map(([day, entries]) => (
            <section key={day} aria-labelledby={`aurelia-day-${day}`} className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id={`aurelia-day-${day}`} className="text-sm font-medium capitalize">{dayLabel(day)}</h2>
                <span className="text-xs tabular-nums text-muted-foreground">{formatDuration(entries.reduce((sum, entry) => sum + entrySeconds(entry, now), 0))}</span>
              </div>
              <ul className="flex flex-col divide-y rounded-lg border bg-card">
                {entries.map((entry) => {
                  const live = !entry.finalizadoEn
                  return (
                    <li key={entry.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <Link href={`/dashboard/aurelia/clientes/${encodeURIComponent(entry.clientId)}`} className="truncate text-sm font-medium hover:underline">
                          {entry.clientName ?? 'Cliente sin nombre'}
                        </Link>
                        <span className="truncate text-xs text-muted-foreground">
                          {[entry.tipoTarea, entry.descripcion, isAdmin ? entry.colaboradorName : null].filter(Boolean).join(' · ') || 'Sin descripción'}
                        </span>
                      </div>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {timeOf(entry.iniciadoEn)} – {live ? 'en curso' : timeOf(entry.finalizadoEn as string)}
                      </span>
                      <span className={live ? 'w-24 text-right text-sm font-semibold tabular-nums text-primary' : 'w-24 text-right text-sm font-medium tabular-nums'}>
                        {formatDuration(entrySeconds(entry, now))}
                      </span>
                      {entry.colaboradorId === me && !live ? (
                        <div className="flex items-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-muted-foreground hover:text-primary"
                          aria-label={`Reanudar ${entry.clientName ?? 'cliente'}`}
                          title="Reanudar: arranca el timer con el mismo cliente, tarea y descripción"
                          disabled={time.pending}
                          onClick={() => void time.start(entry.clientId, entry.clientName ?? 'Cliente', entry.descripcion ?? undefined, entry.tipoTarea)}
                        >
                          <Play className="size-4" aria-hidden="true" />
                        </Button>
                        <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label={`Editar entrada de ${entry.clientName ?? 'cliente'}`} title="Editar" disabled={time.pending} onClick={() => setEditing(entry)}>
                          <Pencil className="size-4" aria-hidden="true" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label={`Eliminar entrada de ${entry.clientName ?? 'cliente'}`} disabled={time.pending}>
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>¿Eliminar esta entrada?</AlertDialogTitle>
                              <AlertDialogDescription>
                                {formatDuration(entrySeconds(entry, now))} en {entry.clientName ?? 'el cliente'} el {dayLabel(entry.fecha)}. No se puede deshacer.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancelar</AlertDialogCancel>
                              <AlertDialogAction onClick={() => void time.remove(entry.id)}>Eliminar</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        </div>
                      ) : (
                        <span className="w-24" aria-hidden="true" />
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      {editing && <AureliaEntryEditor key={editing.id} entry={editing} pending={time.pending} onClose={() => setEditing(null)} onSave={(input) => time.update(editing.id, input)} />}
    </div>
  )
}
