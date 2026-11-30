'use client'

import { cn } from '@/lib/utils'
import { ALERT_LABELS, ALERT_ORDER, type AlertCode } from '@/lib/aurelia/controller-shared'
import type { ControllerRow } from './controller-table'

const SEVERITY_BAR = { critical: 'bg-status-rojo', warning: 'bg-status-amarillo', info: 'bg-muted-foreground/40' } as const

export function ControllerAlertSummary({
  rows,
  activityLoaded,
  selected,
  onSelect,
}: {
  rows: ControllerRow[]
  activityLoaded: boolean
  selected: AlertCode | null
  onSelect: (code: AlertCode | null) => void
}) {
  const counts = new Map<AlertCode, number>()
  for (const row of rows) for (const item of new Set(row.alerts.map((alert) => alert.code))) counts.set(item, (counts.get(item) ?? 0) + 1)

  return (
    <section aria-labelledby="controller-alerts-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="controller-alerts-title" className="text-lg font-semibold">
          Alertas
        </h2>
        {selected ? (
          <button type="button" onClick={() => onSelect(null)} className="text-sm text-primary underline-offset-4 hover:underline">
            Quitar filtro
          </button>
        ) : null}
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {ALERT_ORDER.map((code) => {
          const meta = ALERT_LABELS[code]
          const pending = meta.needsActivity && !activityLoaded
          const count = counts.get(code) ?? 0
          const isSelected = selected === code
          return (
            <li key={code}>
              <button
                type="button"
                disabled={pending}
                aria-pressed={isSelected}
                onClick={() => onSelect(isSelected ? null : code)}
                className={cn(
                  'flex h-full w-full flex-col gap-1 overflow-hidden rounded-lg border bg-card p-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60',
                  isSelected && 'border-primary ring-1 ring-primary',
                )}
              >
                <span className="flex items-center gap-2">
                  <span className={cn('h-3 w-1 rounded-full', SEVERITY_BAR[meta.severity])} aria-hidden="true" />
                  <span className="text-xs font-medium text-muted-foreground">{meta.title}</span>
                </span>
                <span className={cn('text-2xl font-semibold tabular-nums', count === 0 && 'text-muted-foreground')}>{pending ? '—' : count}</span>
                {pending ? <span className="text-xs text-muted-foreground">Requiere analizar mensajes</span> : null}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
