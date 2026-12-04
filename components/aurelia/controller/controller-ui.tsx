import { cn } from '@/lib/utils'
import type { AlertSeverity, ClientHealth } from '@/lib/aurelia/controller-shared'

export const SEVERITY_CLASS: Record<AlertSeverity, string> = {
  critical: 'border-status-rojo/25 bg-status-rojo/10 text-status-rojo',
  warning: 'border-status-amarillo/25 bg-status-amarillo/10 text-status-amarillo',
  info: 'border-border bg-muted text-muted-foreground',
}

export const HEALTH_LABEL: Record<ClientHealth, string> = { critical: 'Crítico', warning: 'Atención', setup: 'En configuración', ok: 'OK' }

const HEALTH_DOT: Record<ClientHealth, string> = { critical: 'bg-status-rojo', warning: 'bg-status-amarillo', setup: 'bg-chart-3', ok: 'bg-status-verde' }

export function HealthBadge({ health }: { health: ClientHealth }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <span className={cn('size-2 rounded-full', HEALTH_DOT[health])} aria-hidden="true" />
      {HEALTH_LABEL[health]}
    </span>
  )
}

export function AlertPill({ severity, children }: { severity: AlertSeverity; children: React.ReactNode }) {
  return <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-medium', SEVERITY_CLASS[severity])}>{children}</span>
}

export function formatRelative(value: string | null, now = Date.now()) {
  if (!value) return '—'
  const diff = now - new Date(value).getTime()
  if (Number.isNaN(diff)) return '—'
  const minutes = Math.round(diff / 60_000)
  if (minutes < 1) return 'recién'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `hace ${hours} h`
  return `hace ${Math.round(hours / 24)} días`
}

export function formatDateTime(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' })
}

export const windowLabel = (hours: number) => (hours < 48 ? `${hours} h` : `${hours / 24} días`)
