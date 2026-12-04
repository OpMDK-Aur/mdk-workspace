'use client'

import { Check, ChevronDown, Hand, RotateCcw } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { DirectoryRow } from '@/lib/aurelia/client-directory'
import type { ClientHealth } from '@/lib/aurelia/controller-shared'
import { formatDay } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'
import { HEALTH_LABEL } from '../controller/controller-ui'
import { NpsScoreBadge } from '../nps-score-badge'

const OPTIONS: ClientHealth[] = ['critical', 'warning', 'setup', 'ok']
const DOT: Record<ClientHealth, string> = { critical: 'bg-status-rojo', warning: 'bg-status-amarillo', setup: 'bg-chart-3', ok: 'bg-status-verde' }

/**
 * Estado del cliente con opción de fijarlo a mano. Si está fijado se marca con
 * una manito y se puede volver al estado calculado por las alertas.
 */
export function ClientHealthControl({ row, configLoaded, onChange }: { row: DirectoryRow; configLoaded: boolean; onChange: (row: DirectoryRow, health: ClientHealth | null) => void }) {
  const known = row.manualHealth !== null || configLoaded
  const computed = configLoaded ? HEALTH_LABEL[row.computedHealth] : 'sin calcular'
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        onClick={(event) => event.stopPropagation()}
        className="-mx-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted"
        aria-label={`Estado: ${known ? HEALTH_LABEL[row.health] : 'sin calcular'}${row.manualHealth ? ' (fijado a mano)' : ''}. Cambiar estado`}
      >
        {known ? (
          <>
            <span className={cn('size-2 rounded-full', DOT[row.health])} aria-hidden="true" />
            {HEALTH_LABEL[row.health]}
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
        {row.manualHealth && <Hand className="size-3.5 text-muted-foreground" aria-hidden="true" />}
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56" onClick={(event) => event.stopPropagation()}>
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Estado de {row.client.name}</DropdownMenuLabel>
        {OPTIONS.map((option) => (
          <DropdownMenuItem key={option} onSelect={() => onChange(row, option)} className="gap-2">
            <span className={cn('size-2 rounded-full', DOT[option])} aria-hidden="true" />
            {HEALTH_LABEL[option]}
            {row.manualHealth === option && <Check className="ml-auto size-4" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => onChange(row, null)} disabled={row.manualHealth === null} className="gap-2">
          <RotateCcw className="size-4" aria-hidden="true" />
          <span className="flex flex-col">
            Automático
            <span className="text-xs text-muted-foreground">Según alertas: {computed}</span>
          </span>
          {row.manualHealth === null && <Check className="ml-auto size-4" aria-hidden="true" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Última nota NPS del cliente con la encuesta y la fecha. */
export function LatestNps({ nps, compact = false }: { nps: DirectoryRow['nps']; compact?: boolean }) {
  if (!nps) {
    return <span className="text-xs text-muted-foreground">Sin respuesta</span>
  }
  const detail = `Encuesta ${nps.index + 1}${nps.fecha ? ` · ${formatDay(nps.fecha)}` : ''}`
  return (
    <span className="inline-flex items-center gap-2">
      <NpsScoreBadge nota={nps.nota} title={detail} />
      {!compact && <span className="whitespace-nowrap text-xs text-muted-foreground">{detail}</span>}
    </span>
  )
}
