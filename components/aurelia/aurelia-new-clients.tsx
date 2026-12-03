'use client'

import { ArrowDownRight, ArrowUpRight, ChevronRight, Minus, UserPlus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { formatMoney, type AureliaClient, type NewPayingClient } from '@/lib/aurelia/metrics'

const MAX_CHIPS = 8

type Props = {
  rows: NewPayingClient[]
  previousCount: number
  periodLabel: string
  currency: string
  onOpenClient: (client: AureliaClient) => void
  onShowAll: () => void
}

/** Cuentas que empezaron a pagar en el período, sean altas o activaciones. */
export function AureliaNewClients({ rows, previousCount, periodLabel, currency, onOpenClient, onShowAll }: Props) {
  const mrr = rows.reduce((sum, row) => sum + (row.client.planMonthlyPrice ?? 0), 0)
  const altas = rows.filter((row) => row.kind === 'alta').length
  const activaciones = rows.length - altas
  const delta = rows.length - previousCount
  const TrendIcon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus
  const hidden = rows.length - MAX_CHIPS

  return (
    <Card className="gap-0 border-primary/40 bg-primary/5 py-0">
      <CardContent className="flex flex-col gap-4 p-4 md:flex-row md:items-center md:gap-6">
        <div className="flex shrink-0 items-center gap-4">
          <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden="true">
            <UserPlus className="size-5" />
          </span>
          <div className="flex flex-col">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{`Clientes nuevos · ${periodLabel}`}</p>
            <div className="flex items-baseline gap-3">
              <p className="text-3xl font-semibold tabular-nums text-foreground">{rows.length.toLocaleString('es-AR')}</p>
              <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium tabular-nums', delta > 0 ? 'text-chart-2' : delta < 0 ? 'text-destructive' : 'text-muted-foreground')}>
                <TrendIcon className="size-3.5" aria-hidden="true" />
                {`${delta > 0 ? '+' : ''}${delta.toLocaleString('es-AR')} vs. período anterior`}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              {rows.length > 0
                ? `${altas} ${altas === 1 ? 'alta' : 'altas'} · ${activaciones} ${activaciones === 1 ? 'activación' : 'activaciones'} · +${formatMoney(mrr, currency)} de MRR`
                : 'Ninguna cuenta empezó a pagar en el período'}
            </p>
          </div>
        </div>
        {rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 md:border-l md:pl-6">
            <ul className="contents" aria-label="Clientes nuevos del período">
              {rows.slice(0, MAX_CHIPS).map((row) => (
                <li key={row.client.id}>
                  <button
                    type="button"
                    onClick={() => onOpenClient(row.client)}
                    className="flex items-center gap-2 rounded-md border bg-card px-2.5 py-1.5 text-left text-sm transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="font-medium text-foreground">{row.client.name}</span>
                    <Badge variant={row.kind === 'alta' ? 'default' : 'secondary'}>{row.kind === 'alta' ? 'Alta' : 'Activación'}</Badge>
                    <span className="text-xs tabular-nums text-muted-foreground">{formatMoney(row.client.planMonthlyPrice ?? 0, currency)}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" onClick={onShowAll} className="inline-flex items-center gap-0.5 rounded-md px-2 py-1.5 text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {hidden > 0 ? `Ver ${hidden} más` : 'Ver detalle'}
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
