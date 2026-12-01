import { describe, expect, it } from 'vitest'
import type { TimeEntry } from './timer-store'
import { EMPTY_ENTRY_FILTERS, filterEntries, hasActiveFilters, localDay } from './entry-filters'

const entry = (id: string, overrides: Partial<TimeEntry> = {}): TimeEntry => ({
  id,
  colaborador_id: 'u1',
  cliente_id: 'c1',
  tipo_tarea_id: 't1',
  descripcion: 'Reunión de onboarding',
  iniciado_en: new Date(2026, 10, 15, 10, 0).toISOString(),
  finalizado_en: new Date(2026, 10, 15, 11, 0).toISOString(),
  duracion_seg: 3600,
  facturable: true,
  ...overrides,
})

const ENTRIES = [
  entry('a'),
  entry('b', { descripcion: 'Campaña Meta Ads - optimización', cliente_id: 'c2', tipo_tarea_id: 't2', iniciado_en: new Date(2026, 10, 20, 9, 0).toISOString() }),
  entry('c', { descripcion: 'Reporte mensual Meta', cliente_id: null, tipo_tarea_id: null, iniciado_en: new Date(2026, 9, 31, 23, 30).toISOString() }),
]
const ids = (list: TimeEntry[]) => list.map((item) => item.id)

describe('filterEntries', () => {
  it('sin filtros devuelve todo', () => {
    expect(ids(filterEntries(ENTRIES, EMPTY_ENTRY_FILTERS))).toEqual(['a', 'b', 'c'])
    expect(hasActiveFilters(EMPTY_ENTRY_FILTERS)).toBe(false)
  })

  it('busca por descripción: todas las palabras, sin importar acentos ni mayúsculas', () => {
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, description: 'meta' }))).toEqual(['b', 'c'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, description: 'META campana' }))).toEqual(['b'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, description: 'reunion' }))).toEqual(['a'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, description: 'factura' }))).toEqual([])
  })

  it('filtra por cliente y tipo de tarea, incluyendo "sin cliente" y "sin tipo"', () => {
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, clientId: 'c2' }))).toEqual(['b'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, clientId: 'none' }))).toEqual(['c'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, taskTypeId: 't1' }))).toEqual(['a'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, taskTypeId: 'none' }))).toEqual(['c'])
  })

  it('filtra por rango de fechas con el día local de inicio', () => {
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, from: '2026-11-01', to: '2026-11-15' }))).toEqual(['a'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, to: '2026-10-31' }))).toEqual(['c'])
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, from: '2026-11-16' }))).toEqual(['b'])
    expect(localDay('no-es-fecha')).toBe('')
  })

  it('combina filtros', () => {
    expect(ids(filterEntries(ENTRIES, { ...EMPTY_ENTRY_FILTERS, description: 'meta', from: '2026-11-01' }))).toEqual(['b'])
  })
})
