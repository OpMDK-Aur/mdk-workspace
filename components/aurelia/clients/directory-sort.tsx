'use client'

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { TableHead } from '@/components/ui/table'
import { DEFAULT_SORT, SORT_KEYS, type SortKey, type SortState } from '@/lib/aurelia/client-directory'
import { cn } from '@/lib/utils'

/** Misma columna: invierte el sentido. Otra columna: arranca ascendente. */
export const toggleSort = (current: SortState, key: SortKey): SortState =>
  current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }

export function SortSelect({ sort, onChange }: { sort: SortState; onChange: (sort: SortState) => void }) {
  const isDefault = sort.key === 'default'
  const Icon = sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <div className="flex items-center gap-1">
      <Select value={sort.key} onValueChange={(value) => onChange(value === 'default' ? DEFAULT_SORT : { key: value as SortKey, dir: 'asc' })}>
        <SelectTrigger size="sm" className="h-8 w-52 text-xs" aria-label="Ordenar por">
          <span className="text-muted-foreground">Ordenar:</span>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SORT_KEYS.map((item) => (
            <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="outline"
        size="icon"
        className="size-8"
        disabled={isDefault}
        onClick={() => onChange({ ...sort, dir: sort.dir === 'asc' ? 'desc' : 'asc' })}
        aria-label={sort.dir === 'asc' ? 'Orden ascendente. Cambiar a descendente' : 'Orden descendente. Cambiar a ascendente'}
        title={sort.dir === 'asc' ? 'Ascendente' : 'Descendente'}
      >
        <Icon className="size-4" aria-hidden="true" />
      </Button>
    </div>
  )
}

export function SortableHead({ label, sortKey, sort, onSort }: { label: string; sortKey: SortKey; sort: SortState; onSort: (sort: SortState) => void }) {
  const active = sort.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
  return (
    <TableHead aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(toggleSort(sort, sortKey))}
        className={cn(
          '-mx-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          active && 'text-foreground',
        )}
      >
        {label}
        <Icon className={cn('size-3.5', !active && 'text-muted-foreground/60')} aria-hidden="true" />
      </button>
    </TableHead>
  )
}
