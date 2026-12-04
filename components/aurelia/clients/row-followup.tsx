import { CalendarClock, ListTodo } from 'lucide-react'
import type { DirectoryRow } from '@/lib/aurelia/client-directory'
import { formatDay, subscriptionStateLabel } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'
import { SUBSCRIPTION_TONE } from './subscription-state'

export function SubscriptionBadge({ subscription, className }: { subscription: DirectoryRow['subscription']; className?: string }) {
  return (
    <span
      title={subscription.manual ? 'Estado de suscripción elegido por el equipo' : 'Según Aurelia'}
      className={cn('inline-flex w-fit items-center rounded-md border px-1.5 py-0.5 text-xs font-medium', SUBSCRIPTION_TONE[subscription.state] || 'bg-background text-foreground', className)}
    >
      {subscriptionStateLabel(subscription.state)}
    </span>
  )
}

export function PendingTasks({ count }: { count: number | null }) {
  if (count === null) return <span className="text-xs text-muted-foreground">Tareas: —</span>
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-xs', count > 0 ? 'font-medium text-foreground' : 'text-muted-foreground')}>
      <ListTodo className="size-3.5 shrink-0" aria-hidden="true" />
      {count === 0 ? 'Sin tareas pendientes' : count === 1 ? '1 tarea pendiente' : `${count} tareas pendientes`}
    </span>
  )
}

/** Punto verde que late: la reunión está pasando ahora. */
export function LiveDot() {
  return (
    <span className="relative flex size-2 shrink-0" aria-hidden="true">
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-status-verde opacity-75 motion-reduce:animate-none" />
      <span className="relative inline-flex size-2 rounded-full bg-status-verde" />
    </span>
  )
}

export function NextMeeting({ meeting }: { meeting: DirectoryRow['nextMeeting'] }) {
  if (meeting?.inProgress) {
    return (
      <span
        title={`En curso: ${meeting.label}`}
        className="inline-flex w-fit min-w-0 max-w-64 items-center gap-1.5 whitespace-nowrap rounded-md border border-status-verde/40 bg-status-verde/10 px-1.5 py-0.5 text-xs font-medium text-status-verde"
      >
        <LiveDot />
        <span className="shrink-0 tabular-nums">{`En curso${meeting.time ? ` · ${meeting.time}${meeting.endTime ? `–${meeting.endTime}` : ''}` : ''}`}</span>
        <span className="truncate">{meeting.label}</span>
      </span>
    )
  }
  return (
    <span
      title={meeting ? meeting.label : 'Sin reuniones en tu Google Calendar ni fechas de onboarding por venir'}
      className={cn('inline-flex min-w-0 max-w-64 items-center gap-1.5 whitespace-nowrap text-xs', meeting ? 'font-medium text-foreground' : 'text-muted-foreground')}
    >
      <CalendarClock className="size-3.5 shrink-0" aria-hidden="true" />
      {meeting ? (
        <>
          <span className="shrink-0 tabular-nums">{`${formatDay(meeting.day, { day: '2-digit', month: 'short' })}${meeting.time ? ` ${meeting.time}` : ''}`}</span>
          <span className="truncate text-muted-foreground">{meeting.label}</span>
        </>
      ) : (
        'Sin reuniones programadas'
      )}
    </span>
  )
}

/** Tareas pendientes y próxima reunión, una debajo de la otra. */
export function RowFollowup({ row }: { row: DirectoryRow }) {
  return (
    <div className="flex flex-col gap-1">
      <PendingTasks count={row.pendingTasks} />
      <NextMeeting meeting={row.nextMeeting} />
    </div>
  )
}
