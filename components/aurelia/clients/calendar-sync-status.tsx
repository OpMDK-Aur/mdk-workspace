'use client'

import Link from 'next/link'
import { CalendarCheck, CalendarX, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AureliaCalendarData } from '@/lib/aurelia/calendar-meetings'
import { cn } from '@/lib/utils'

const timeFormatter = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false })

/** Estado del Google Calendar conectado: cuántas reuniones con clientes trajo, o cómo conectarlo. */
export function CalendarSyncStatus({ data, loading, validating, onRefresh }: { data: AureliaCalendarData | undefined; loading: boolean; validating: boolean; onRefresh: () => void }) {
  if (loading && !data) {
    return <span className="text-xs text-muted-foreground">Leyendo tu calendario…</span>
  }
  if (data && !data.available) {
    if (data.needsConnection) {
      return (
        <Button asChild variant="outline" size="sm" className="h-8 gap-1.5">
          <Link href="/dashboard/apps">
            <CalendarX className="size-4" aria-hidden="true" />
            Conectar Google Calendar
          </Link>
        </Button>
      )
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-destructive" title={data.message}>
        <CalendarX className="size-4" aria-hidden="true" />
        Calendario sin leer
        <button type="button" onClick={onRefresh} className="underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Reintentar</button>
      </span>
    )
  }
  if (!data) return null
  const count = data.meetings.length
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CalendarCheck className="size-4 text-chart-2" aria-hidden="true" />
      <span title={`Reuniones con clientes de tu Google Calendar, de los últimos 30 días y los próximos 60. Sincronizado a las ${timeFormatter.format(new Date(data.syncedAt))}.`}>
        {count === 0 ? 'Sin reuniones con clientes' : count === 1 ? '1 reunión con clientes' : `${count} reuniones con clientes`}
      </span>
      <Button type="button" variant="ghost" size="icon" className="size-7" onClick={onRefresh} disabled={validating} aria-label="Volver a leer el calendario" title="Volver a leer el calendario">
        <RefreshCw className={cn('size-3.5', validating && 'animate-spin')} aria-hidden="true" />
      </Button>
    </span>
  )
}
