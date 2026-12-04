'use client'

import { useMemo, useState } from 'react'
import { CalendarClock, ChevronDown, RefreshCw, Video } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { argentinaDay } from '@/lib/aurelia/calendar'
import { meetingTime, type AureliaCalendarMeeting } from '@/lib/aurelia/calendar-meetings'
import { formatDay } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'
import { useAureliaCalendar } from '../use-aurelia-calendar'
import { useMinuteNow } from '../use-minute-now'
import { CalendarSyncStatus } from './calendar-sync-status'
import { LiveDot } from './row-followup'

const MAX_UPCOMING = 5

function MeetingItem({ meeting, past, live }: { meeting: AureliaCalendarMeeting; past?: boolean; live?: boolean }) {
  const day = argentinaDay(meeting.start) ?? meeting.start.slice(0, 10)
  const url = meeting.meetUrl ?? meeting.calendarUrl
  return (
    <li className={cn('flex items-center gap-3 p-3', live && 'bg-status-verde/10')}>
      <span
        className={cn(
          'flex size-8 shrink-0 items-center justify-center rounded-md',
          live ? 'bg-status-verde/15 text-status-verde' : past ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary',
        )}
        aria-hidden="true"
      >
        <CalendarClock className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-sm font-medium" title={meeting.title}>{meeting.title}</span>
        {live ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-status-verde tabular-nums">
            <LiveDot />
            {`En curso · ${meetingTime(meeting.start)}–${meetingTime(meeting.end)}`}
          </span>
        ) : (
          <span className="text-xs capitalize text-muted-foreground tabular-nums">
            {`${formatDay(day, { weekday: 'short', day: '2-digit', month: 'short' })} · ${meetingTime(meeting.start)}`}
          </span>
        )}
      </div>
      {url && !past && (
        <Button asChild size="sm" className={cn('h-8 shrink-0 gap-1.5', live && 'bg-status-verde text-background hover:bg-status-verde/90')}>
          <a href={url} target="_blank" rel="noopener noreferrer">
            <Video className="size-4" aria-hidden="true" />
            Entrar
            <span className="sr-only">{`a ${meeting.title} (se abre en otra pestaña)`}</span>
          </a>
        </Button>
      )}
    </li>
  )
}

/** Reuniones del Google Calendar conectado vinculadas a este cliente. */
export function ClientMeetings({ client }: { client: { id: string; name: string } }) {
  const calendar = useAureliaCalendar()
  const [showPast, setShowPast] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const nowIso = useMinuteNow()
  const { upcoming, past } = useMemo(() => {
    const now = Date.parse(nowIso)
    const mine = calendar.data?.available ? calendar.data.meetings.filter((meeting) => meeting.clientId === client.id) : []
    return {
      upcoming: mine.filter((meeting) => Date.parse(meeting.end) > now),
      past: mine.filter((meeting) => Date.parse(meeting.end) <= now).reverse(),
    }
  }, [calendar.data, client.id, nowIso])
  const isLive = (meeting: AureliaCalendarMeeting) => Date.parse(meeting.start) <= Date.parse(nowIso)

  const visibleUpcoming = showAll ? upcoming : upcoming.slice(0, MAX_UPCOMING)
  const ready = calendar.data?.available

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`reuniones-${client.id}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={`reuniones-${client.id}`} className="flex items-center gap-2 text-base font-semibold">
          Reuniones
          {upcoming.length > 0 && <span className="text-sm font-normal text-muted-foreground tabular-nums">{upcoming.length}</span>}
        </h2>
        {ready ? (
          <Button variant="ghost" size="sm" onClick={() => calendar.mutate()} disabled={calendar.isValidating} aria-label="Volver a leer el calendario">
            <RefreshCw className={cn('size-4', calendar.isValidating && 'animate-spin')} aria-hidden="true" />
          </Button>
        ) : (
          <CalendarSyncStatus data={calendar.data} loading={calendar.isLoading} validating={calendar.isValidating} onRefresh={() => calendar.mutate()} />
        )}
      </div>

      {ready && upcoming.length === 0 && (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          {`No hay reuniones próximas con ${client.name} en tu Google Calendar.`}
        </p>
      )}

      {visibleUpcoming.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border bg-card">
          {visibleUpcoming.map((meeting) => <MeetingItem key={meeting.eventId} meeting={meeting} live={isLive(meeting)} />)}
        </ul>
      )}
      {upcoming.length > MAX_UPCOMING && (
        <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAll((value) => !value)}>
          {showAll ? 'Ver menos' : `Ver las ${upcoming.length}`}
        </Button>
      )}

      {past.length > 0 && (
        <div className="rounded-lg border border-dashed">
          <button
            type="button"
            onClick={() => setShowPast((value) => !value)}
            aria-expanded={showPast}
            className="flex w-full items-center justify-between gap-2 rounded-lg p-3 text-left text-sm text-muted-foreground hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {`${past.length} ${past.length === 1 ? 'reunión' : 'reuniones'} en los últimos 30 días`}
            <ChevronDown className={cn('size-4 shrink-0 transition-transform', showPast && 'rotate-180')} aria-hidden="true" />
          </button>
          {showPast && (
            <ul className="flex flex-col divide-y border-t">
              {past.map((meeting) => <MeetingItem key={meeting.eventId} meeting={meeting} past />)}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
