'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Search, Video } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatDay } from '@/lib/aurelia/followup-shared'
import { normalizeText } from '@/lib/aurelia/transcripts-match'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import type { AureliaClient } from '@/lib/aurelia/metrics'
import { argentinaDay, buildCalendarEvents, monthGrid, type CalendarEvent } from '@/lib/aurelia/calendar'
import { meetingTime, type AureliaCalendarMeeting, type UnlinkedCalendarMeeting } from '@/lib/aurelia/calendar-meetings'
import { useAureliaCalendar } from '../use-aurelia-calendar'
import { CalendarSyncStatus } from './calendar-sync-status'
import { clientHref } from './client-directory-table'

const EMPTY_MEETINGS: AureliaCalendarMeeting[] = []
const EMPTY_UNLINKED: UnlinkedCalendarMeeting[] = []
const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const MAX_PER_DAY = 3

const monthTitle = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 15)).toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayTitle = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

const meetingKey = (event: CalendarEvent, index: number) => `${event.clientId}-${event.time}-${index}`

/** Reunión dentro de la celda del día: un clic abre la videollamada (o el evento) en otra pestaña. */
function MeetingChip({ event }: { event: CalendarEvent }) {
  const linked = Boolean(event.clientId)
  const content = (
    <>
      <span className="shrink-0 tabular-nums text-muted-foreground">{event.time}</span>
      <span className={cn('truncate', linked ? 'text-foreground' : 'text-muted-foreground')}>{event.clientName}</span>
    </>
  )
  const className = cn(
    'flex w-full min-w-0 items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    linked ? 'bg-primary/10 hover:bg-primary/20' : 'bg-muted hover:bg-muted/70',
  )
  const title = linked ? `${event.time} · ${event.detail ?? 'Reunión'} · ${event.clientName}` : `${event.time} · ${event.detail ?? 'Reunión'} · sin cliente vinculado`
  if (!event.url) {
    if (!linked) return <span className={className} title={title}>{content}</span>
    return (
      <Link href={clientHref(event.clientId)} className={className} title={title}>
        {content}
      </Link>
    )
  }
  return (
    <a href={event.url} target="_blank" rel="noopener noreferrer" className={className} title={`Entrar: ${title}`}>
      {content}
      <span className="sr-only">{`, ${event.detail ?? 'reunión'}. Entrar (se abre en otra pestaña)`}</span>
    </a>
  )
}

/** Lista de reuniones de un día con el botón para entrar y el link a la ficha. */
function DayMeetingList({ events }: { events: CalendarEvent[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {events.map((event, index) => (
        <li key={meetingKey(event, index)} className="flex items-center gap-3">
          <span className="w-11 shrink-0 text-sm font-semibold tabular-nums text-foreground">{event.time}</span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm text-foreground">{event.detail ?? 'Reunión'}</span>
            {event.clientId ? (
              <Link href={clientHref(event.clientId)} className="w-fit truncate text-xs text-muted-foreground hover:text-foreground hover:underline">
                {event.clientName}
              </Link>
            ) : (
              <span className="text-xs italic text-muted-foreground">Sin cliente vinculado</span>
            )}
          </div>
          {event.url && (
            <Button asChild size="sm" className="h-8 shrink-0 gap-1.5">
              <a href={event.url} target="_blank" rel="noopener noreferrer">
                <Video className="size-4" aria-hidden="true" />
                Entrar
                <span className="sr-only">{`a ${event.detail ?? 'la reunión'} (se abre en otra pestaña)`}</span>
              </a>
            </Button>
          )}
        </li>
      ))}
    </ul>
  )
}

const MAX_RESULTS = 12

/** Reuniones que coinciden con la búsqueda en todo el rango leído; un clic lleva al mes. */
function MeetingSearchResults({ events, today, onGoTo }: { events: CalendarEvent[]; today: string; onGoTo: (day: string) => void }) {
  const upcomingFirst = [...events.filter((event) => event.day >= today), ...events.filter((event) => event.day < today).reverse()]
  const shown = upcomingFirst.slice(0, MAX_RESULTS)
  return (
    <Card className="gap-0 py-0">
      <CardContent className="flex flex-col gap-2 p-3">
        <p className="text-xs text-muted-foreground" role="status">
          {events.length === 0
            ? 'Ninguna reunión coincide en los últimos 30 días ni en los próximos 60.'
            : `${events.length === 1 ? '1 reunión coincide' : `${events.length} reuniones coinciden`} en los últimos 30 días y los próximos 60${events.length > MAX_RESULTS ? `; se muestran las ${MAX_RESULTS} más cercanas` : ''}.`}
        </p>
        {shown.length > 0 && (
          <ul className="flex flex-col divide-y">
            {shown.map((event, index) => (
              <li key={meetingKey(event, index)} className="flex items-center gap-3 py-2">
                <button
                  type="button"
                  onClick={() => onGoTo(event.day)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={`Ir a ${dayTitle(event.day)}: ${event.detail ?? 'reunión'}`}
                >
                  <span className={cn('w-28 shrink-0 text-xs capitalize tabular-nums', event.day < today ? 'text-muted-foreground' : 'text-foreground')}>
                    {`${formatDay(event.day, { weekday: 'short', day: '2-digit', month: 'short' })} ${event.time ?? ''}`}
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm text-foreground">{event.detail ?? 'Reunión'}</span>
                    <span className="truncate text-xs text-muted-foreground">{event.clientId ? event.clientName : 'Sin cliente vinculado'}</span>
                  </span>
                </button>
                {event.url && event.day >= today && (
                  <Button asChild size="sm" variant="outline" className="h-8 shrink-0 gap-1.5">
                    <a href={event.url} target="_blank" rel="noopener noreferrer">
                      <Video className="size-4" aria-hidden="true" />
                      Entrar
                      <span className="sr-only">{`a ${event.detail ?? 'la reunión'} (se abre en otra pestaña)`}</span>
                    </a>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}

export function ClientCalendar({ clients }: { clients: AureliaClient[] }) {
  const calendar = useAureliaCalendar()
  const today = argentinaDay(new Date().toISOString()) ?? ''
  const [cursor, setCursor] = useState(() => ({ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) - 1 }))

  const meetings = calendar.data?.available ? calendar.data.meetings : EMPTY_MEETINGS
  const unlinked = calendar.data?.available ? calendar.data.unlinked ?? EMPTY_UNLINKED : EMPTY_UNLINKED
  const events = useMemo(() => {
    const linked = buildCalendarEvents(clients, [], meetings).filter((event) => event.type === 'calendario')
    const loose: CalendarEvent[] = unlinked.flatMap((meeting) => {
      const day = argentinaDay(meeting.start)
      return day ? [{ day, type: 'calendario' as const, clientId: '', clientName: meeting.title, detail: meeting.title, time: meetingTime(meeting.start), url: meeting.meetUrl ?? meeting.calendarUrl }] : []
    })
    return [...linked, ...loose].sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? ''))
  }, [clients, meetings, unlinked])

  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const searchTerm = normalizeText(deferredQuery)
  const shownEvents = useMemo(
    () => (searchTerm ? events.filter((event) => normalizeText(`${event.detail ?? ''} ${event.clientName}`).includes(searchTerm)) : events),
    [events, searchTerm],
  )

  const monthKey = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`
  const weeks = useMemo(() => monthGrid(cursor.year, cursor.month), [cursor])
  const visibleStart = weeks[0][0].day
  const visibleEnd = weeks[weeks.length - 1][6].day

  const byDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>()
    for (const event of shownEvents) {
      if (event.day < visibleStart || event.day > visibleEnd) continue
      map.set(event.day, [...(map.get(event.day) ?? []), event])
    }
    return map
  }, [shownEvents, visibleStart, visibleEnd])
  const goToDay = (day: string) => setCursor({ year: Number(day.slice(0, 4)), month: Number(day.slice(5, 7)) - 1 })

  const monthDays = [...byDay.keys()].filter((day) => day.startsWith(monthKey)).sort()
  const monthCount = monthDays.reduce((sum, day) => sum + (byDay.get(day)?.length ?? 0), 0)
  const shift = (delta: number) => setCursor(({ year, month }) => {
    const date = new Date(Date.UTC(year, month + delta, 1))
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() }
  })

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
          {calendar.data?.available && (
            <span className="text-xs tabular-nums text-muted-foreground">
              {`${monthCount === 1 ? '1 reunión' : `${monthCount} reuniones`} ${searchTerm ? 'que coinciden este mes' : 'este mes'}`}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar reunión por nombre"
              aria-label="Buscar reunión por nombre"
              className="h-8 pl-8"
            />
          </div>
          <CalendarSyncStatus data={calendar.data} loading={calendar.isLoading} validating={calendar.isValidating} onRefresh={() => calendar.mutate()} />
        </div>
      </div>

      {searchTerm && <MeetingSearchResults events={shownEvents} today={today} onGoTo={goToDay} />}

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
                <div key={day} className={cn('flex min-h-28 min-w-0 flex-col gap-1 border-b border-r p-1.5 [&:nth-child(7n)]:border-r-0', !inMonth && 'bg-muted/30')}>
                  <span
                    className={cn(
                      'flex size-6 items-center justify-center rounded-full text-xs tabular-nums',
                      day === today ? 'bg-primary font-semibold text-primary-foreground' : inMonth ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  {dayEvents.slice(0, MAX_PER_DAY).map((event, index) => <MeetingChip key={meetingKey(event, index)} event={event} />)}
                  {dayEvents.length > 0 && (
                    <Popover>
                      <PopoverTrigger asChild>
                        <button type="button" className="rounded px-1 text-left text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          {extra > 0 ? `+${extra} más` : 'Ver detalle'}
                        </button>
                      </PopoverTrigger>
                      <PopoverContent className="w-80" align="start">
                        <p className="mb-3 text-sm font-semibold capitalize text-foreground">{dayTitle(day)}</p>
                        <DayMeetingList events={dayEvents} />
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
          <p className="text-sm text-muted-foreground">Sin reuniones con clientes este mes.</p>
        ) : (
          monthDays.map((day) => (
            <Card key={day} className="gap-0 py-0">
              <CardContent className="flex flex-col gap-3 p-3">
                <p className={cn('text-sm font-semibold capitalize', day === today ? 'text-primary' : 'text-foreground')}>{dayTitle(day)}</p>
                <DayMeetingList events={byDay.get(day) ?? []} />
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
