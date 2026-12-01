import type { TimeEntry } from './timer-store'

export type EntryFilters = {
  /** Texto libre: todas las palabras tienen que aparecer en la descripción. */
  description: string
  clientId: string
  taskTypeId: string
  /** Fechas locales YYYY-MM-DD; vacías = sin límite. */
  from: string
  to: string
}

export const ALL = 'all'
export const NO_VALUE = 'none'

export const EMPTY_ENTRY_FILTERS: EntryFilters = { description: '', clientId: ALL, taskTypeId: ALL, from: '', to: '' }

const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

export const searchWords = (query: string) => normalize(query).split(/\s+/).filter(Boolean)

/** Día local (YYYY-MM-DD) en que empezó la entrada. */
export function localDay(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const matchesId = (value: string | null, filter: string) => filter === ALL || (filter === NO_VALUE ? !value : value === filter)

export function filterEntries(entries: TimeEntry[], filters: EntryFilters): TimeEntry[] {
  const words = searchWords(filters.description)
  return entries.filter((entry) => {
    if (!matchesId(entry.cliente_id, filters.clientId)) return false
    if (!matchesId(entry.tipo_tarea_id, filters.taskTypeId)) return false
    if (filters.from || filters.to) {
      const day = localDay(entry.iniciado_en)
      if (!day || (filters.from && day < filters.from) || (filters.to && day > filters.to)) return false
    }
    if (words.length) {
      const text = normalize(entry.descripcion ?? '')
      if (!words.every((word) => text.includes(word))) return false
    }
    return true
  })
}

export const hasActiveFilters = (filters: EntryFilters) =>
  Boolean(filters.description.trim() || filters.from || filters.to) || filters.clientId !== ALL || filters.taskTypeId !== ALL
