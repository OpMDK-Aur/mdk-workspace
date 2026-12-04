'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { AureliaClient } from '@/lib/aurelia/metrics'
import { CALENDAR_EVENT_TYPES, argentinaDay, buildCalendarEvents, monthGrid, type CalendarEvent, type CalendarEventType } from '@/lib/aurelia/calendar'
import type { AureliaCalendarMeeting } from '@/lib/aurelia/calendar-meetings'
import type { OnboardingFollowup } from '@/lib/aurelia/followup-shared'
import { useAureliaCalendar } from '../use-aurelia-calendar'
import { useAureliaFollowup } from '../use-aurelia-followup'
import { CalendarSyncStatus } from './calendar-sync-status'
import { clientHref } from './client-directory-table'

const EMPTY_FOLLOWUPS: OnboardingFollowup[] = []
const EMPTY_MEETINGS: AureliaCalendarMeeting[] = []
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MAX_PER_DAY = 3
const DOT: Record<CalendarEventType, string> = Object.fromEntries(CALENDAR_EVENT_TYPES.map((type) => [type.id, type.dot])) as Record<CalendarEventType, string>
const LABEL: Record<CalendarEventType, string> = Object.fromEntries(CALENDAR_EVENT_TYPES.map((type) => [type.id, type.label])) as Record<CalendarEventType, string>

const monthTitle = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 15)).toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayTitle = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

function EventRow({ event, onOpen }: { event: CalendarEvent; onOpen: (id: string) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(event.clientId)}
      className="flex w-full min-w-0 items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      title={`${LABEL[event.type]}${event.time ? ` ${event.time}` : ''}${event.detail ? ` (${event.detail})` : ''}: ${event.clientName}`}
    >
      <span className={cn('size-2 shrink-0 rounded-full', DOT[event.type])} aria-hidden="true" />
      {event.time && <span className="shrink-0 tabular-nums text-muted-foreground">{event.time}</span>}
      <span className="truncate text-foreground">{event.clientName}</span>
      <span className="sr-only">{`${LABEL[event.type]}${event.detail ? `, ${event.detail}` : ''}`}</span>
    </button>
  )
}

function DayEventList({ events, onOpen }: { events: CalendarEvent[]; onOpen: (id: string) => void }) {
  return (
    <ul className="flex flex-col gap-1">
      {events.map((event, index) => (
        <li key={`${event.type}-${event.clientId}-${index}`} className="flex items-center gap-2 text-sm">
          <span className={cn('size-2 shrink-0 rounded-full', DOT[event.type])} aria-hidden="true" />
          {event.time && <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{event.time}</span>}
          <button type="button" onClick={() => onOpen(event.clientId)} className="min-w-0 truncate text-left font-medium text-foreground hover:underline">
            {event.clientName}
          </button>
          {event.url ? (
            <a href={event.url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex min-w-0 max-w-40 items-center gap-1 text-xs text-primary hover:underline" title={`Abrir: ${event.detail ?? 'reunión'}`}>
              <span className="truncate">{event.detail ?? LABEL[event.type]}</span>
              <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          ) : (
            <span className="ml-auto min-w-0 max-w-40 truncate text-xs text-muted-foreground">{event.detail ?? LABEL[event.type]}</span>
          )}
        </li>
      ))}
    </ul>
  )
}

export function ClientCalendar({ clients }: { clients: AureliaClient[] }) {
  const router = useRouter()
  const followup = useAureliaFollowup()
  const today = argentinaDay(new Date().toISOString()) ?? ''
  const [cursor, setCursor] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }))
  const [hidden, setHidden] = useState<Set<CalendarEventType>>(() => new Set(['registro']))

  const calendar = useAureliaCalendar()
  const followups = followup.data?.available ? followup.data.followups : EMPTY_FOLLOWUPS
  const meetings = calendar.data?.available ? calendar.data.meetings : EMPTY_MEETINGS
  const events = useMemo(() => buildCalendarEvents(clients, followups, meetings), [clients, followups, meetings])

  const monthKey = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`
  const weeks = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])
  const visibleStart = weeks[0][0].day
  const visibleEnd = weeks[weeks.length - 1][6].day

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const event of events) {
      if (hidden.has(event.type) || event.day < visibleStart || event.day > visibleEnd) continue
      map.set(event.day, [...(map.get(event.day) ?? []), event])
    }
    return map
  }, [events, hidden, visibleStart, visibleEnd])

  const monthCounts = useMemo(() => {
    const counts = new Map<CalendarEventType, number>()
    for (const event of events) if (event.day.startsWith(monthKey)) counts.set(event.type, (counts.get(event.type) ?? 0) + 1)
    return counts
  }, [events, monthKey])

  const monthDays = [...byDay.keys()].filter((day) => day.startsWith(monthKey)).sort()
  const shift = (delta: number) => setCursor(({ year, month }) => {
    const date = new Date(Date.UTC(year, month + delta, 1))
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() }
  })
  const toggle = (type: CalendarEventType) => setHidden((current) => {
    const next = new Set(current)
    if (next.has(type)) next.delete(type)
    else next.add(type)
    return next
  })
  const openClient = (id: string) => router.push(clientHref(id))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" className="size-8" onClick={() => shift(-1)} aria-label="Mes anterior">
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <h2 className="min-w-40 text-center text-base font-semibold capitalize text-foreground" aria-live="polite">{monthTitle(cursor.year, cursor.month)}</h2>
          <Button variant="outline" size="icon" className="size-8" onClick={() => shift(1)} aria-label="Mes siguiente">
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCursor({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 })}>
            Hoy
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {followup.isLoading && <p className="text-xs text-muted-foreground" role="status">Cargando fechas de onboarding...</p>}
          {followup.data && !followup.data.available && <p className="text-xs text-muted-foreground">{`Sin fechas de onboarding: ${followup.data.message}`}</p>}
          <CalendarSyncStatus data={calendar.data} loading={calendar.isLoading} validating={calendar.isValidating} onRefresh={() => calendar.mutate()} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Tipos de evento">
        {CALENDAR_EVENT_TYPES.map((type) => {
          const active = !hidden.has(type.id)
          return (
            <button
              key={type.id}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(type.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'bg-card text-foreground' : 'bg-transparent text-muted-foreground opacity-60',
              )}
            >
              <span className={cn('size-2 rounded-full', type.dot)} aria-hidden="true" />
              {type.label}
              <span className="tabular-nums text-muted-foreground">{monthCounts.get(type.id) ?? 0}</span>
            </button>
          )
        })}
      </div>

      <Card className="hidden gap-0 overflow-hidden py-0 md:flex">
        <CardContent className="p-0">
          <div className="grid grid-cols-7 border-b bg-muted/40">
            {WEEKDAYS.map((weekday) => (
              <div key={weekday} className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{weekday}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {weeks.flat().map(({ day, inMonth }) => {
              const dayEvents = byDay.get(day) ?? []
              const extra = dayEvents.length - MAX_PER_DAY
              return (
                <div key={day} className={cn('flex min-h-28 min-w-0 flex-col gap-0.5 border-b border-r p-1.5 [&:nth-child(7n)]:border-r-0', !inMonth && 'bg-muted/30')}>
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                      day === today ? 'bg-primary font-semibold text-primary-foreground' : inMonth ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  {dayEvents.slice(0, MAX_PER_DAY).map((event, index) => <EventRow key={`${event.type}-${event.clientId}-${index}`} event={event} onOpen={openClient} />)}
                  {extra > 0 && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button type="button" className="rounded px-1 text-left text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {`+${extra} más`}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-72" align="start">
                        <p className="mb-2 text-sm font-semibold capitalize text-foreground">{dayTitle(day)}</p>
                        <DayEventList events={dayEvents} onOpen={openClient} />
                      </PopoverContent>
                    </Popover>
                  )}
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-3 md:hidden">
        {monthDays.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin eventos este mes.</p>
        ) : (
          monthDays.map((day) => (
            <Card key={day} className="gap-0 py-0">
              <CardContent className="flex flex-col gap-2 p-3">
                <p className={cn('text-sm font-semibold capitalize', day === today ? 'text-primary' : 'text-foreground')}>{dayTitle(day)}</p>
                <DayEventList events={byDay.get(day) ?? []} onOpen={openClient} />
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
