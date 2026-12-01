'use client'

import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Cliente, TipoDeTarea } from '@/lib/types'
import { ALL, NO_VALUE, type EntryFilters } from '@/lib/time-tracking/entry-filters'

export type DateMode = 'all' | 'month' | 'custom'

type Props = {
  filters: EntryFilters
  onFiltersChange: (filters: EntryFilters) => void
  dateMode: DateMode
  onDateModeChange: (mode: DateMode) => void
  allowAllDates: boolean
  monthLabel: string
  onNavigateMonth: (direction: 'prev' | 'next') => void
  customStart: string
  customEnd: string
  onCustomStartChange: (value: string) => void
  onCustomEndChange: (value: string) => void
  clientes: Cliente[]
  tiposTarea: TipoDeTarea[]
  /** Filtros extra (p. ej. colaboradores para administradores). */
  extra?: ReactNode
  activeCount: number
  onClear: () => void
  summary: ReactNode
}

export function EntriesFilterBar({
  filters,
  onFiltersChange,
  dateMode,
  onDateModeChange,
  allowAllDates,
  monthLabel,
  onNavigateMonth,
  customStart,
  customEnd,
  onCustomStartChange,
  onCustomEndChange,
  clientes,
  tiposTarea,
  extra,
  activeCount,
  onClear,
  summary,
}: Props) {
  const set = <K extends keyof EntryFilters>(key: K, value: EntryFilters[K]) => onFiltersChange({ ...filters, [key]: value })

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={filters.description}
            onChange={(event) => set('description', event.target.value)}
            placeholder="Buscar por descripción"
            aria-label="Buscar por descripción"
            className="h-8 pl-8 text-sm"
          />
        </div>

        <Select value={dateMode} onValueChange={(value) => onDateModeChange(value as DateMode)}>
          <SelectTrigger className="h-8 w-44 text-xs" aria-label="Rango de fechas">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {allowAllDates && <SelectItem value="all">Todas las fechas</SelectItem>}
            <SelectItem value="month">Por mes</SelectItem>
            <SelectItem value="custom">Fecha personalizada</SelectItem>
          </SelectContent>
        </Select>

        {dateMode === 'month' && (
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="size-8" onClick={() => onNavigateMonth('prev')} aria-label="Mes anterior">
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <span className="min-w-36 text-center text-sm font-medium capitalize" aria-live="polite">{monthLabel}</span>
            <Button variant="outline" size="icon" className="size-8" onClick={() => onNavigateMonth('next')} aria-label="Mes siguiente">
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        )}

        {dateMode === 'custom' && (
          <div className="flex items-center gap-2">
            <Label htmlFor="entries-from" className="sr-only">Desde</Label>
            <Input id="entries-from" type="date" value={customStart} max={customEnd || undefined} onChange={(event) => onCustomStartChange(event.target.value)} className="h-8 w-36 text-xs" />
            <span className="text-xs text-muted-foreground">a</span>
            <Label htmlFor="entries-to" className="sr-only">Hasta</Label>
            <Input id="entries-to" type="date" value={customEnd} min={customStart || undefined} onChange={(event) => onCustomEndChange(event.target.value)} className="h-8 w-36 text-xs" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {extra}

        <Select value={filters.clientId} onValueChange={(value) => set('clientId', value)}>
          <SelectTrigger className="h-8 w-48 text-xs" aria-label="Cliente">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los clientes</SelectItem>
            <SelectItem value={NO_VALUE}>Sin cliente</SelectItem>
            <SelectSeparator />
            {clientes.map((cliente) => (
              <SelectItem key={cliente.id} value={cliente.id}>{cliente.nombre_del_negocio}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.taskTypeId} onValueChange={(value) => set('taskTypeId', value)}>
          <SelectTrigger className="h-8 w-48 text-xs" aria-label="Tipo de tarea">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los tipos de tarea</SelectItem>
            <SelectItem value={NO_VALUE}>Sin tipo de tarea</SelectItem>
            <SelectSeparator />
            {tiposTarea.map((tipo) => (
              <SelectItem key={tipo.id} value={tipo.id}>{tipo.nombre}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {activeCount > 0 && (
          <Button variant="ghost" size="sm" className="h-8 gap-1" onClick={onClear}>
            <X className="size-3.5" aria-hidden="true" />
            Limpiar filtros
          </Button>
        )}

        <div className="ml-auto flex items-center gap-4 text-sm text-muted-foreground">{summary}</div>
      </div>
    </div>
  )
}
