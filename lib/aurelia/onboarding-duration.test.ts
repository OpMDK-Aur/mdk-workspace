import { describe, expect, it } from 'vitest'
import type { DirectoryRow } from './client-directory'
import { NO_RUBRO, durationStats, formatDays, onboardingDuration, onboardingDurationSummary } from './onboarding-duration'

const row = (name: string, rubro: string | null, start: string | null, end: string | null) =>
  ({ client: { id: name, name }, rubro, onboardingStart: start, onboardingDuration: onboardingDuration(start, end) }) as unknown as DirectoryRow

describe('onboardingDuration', () => {
  it('cuenta los días entre la primera reunión y el cierre', () => {
    expect(onboardingDuration('2026-03-01', '2026-03-31')?.days).toBe(30)
    expect(onboardingDuration('2026-03-28', '2026-04-02')?.days).toBe(5)
    expect(onboardingDuration('2026-05-10', '2026-05-10')?.days).toBe(0)
  })

  it('sin alguna fecha o con el cierre antes del inicio, no hay duración', () => {
    expect(onboardingDuration('2026-03-01', null)).toBeNull()
    expect(onboardingDuration(null, '2026-03-01')).toBeNull()
    expect(onboardingDuration('2026-03-10', '2026-03-01')).toBeNull()
  })
})

describe('durationStats', () => {
  it('promedio, mediana, mínimo y máximo', () => {
    expect(durationStats([10, 30, 20, 40])).toEqual({ count: 4, average: 25, median: 25, min: 10, max: 40 })
    expect(durationStats([5, 1, 9])?.median).toBe(5)
    expect(durationStats([])).toBeNull()
  })
})

describe('onboardingDurationSummary', () => {
  const summary = onboardingDurationSummary([
    row('A', 'Inmobiliaria', '2026-01-01', '2026-01-31'),
    row('B', 'Inmobiliaria', '2026-01-01', '2026-01-11'),
    row('C', 'Gastronomía', '2026-02-01', '2026-03-23'),
    row('D', null, '2026-02-01', '2026-02-06'),
    row('E', 'Gastronomía', '2026-02-01', null),
    row('F', null, null, null),
  ])

  it('promedia solo los onboardings cerrados y cuenta los que siguen abiertos', () => {
    expect(summary.overall).toMatchObject({ count: 4, average: 23.75, median: 20, min: 5, max: 50 })
    expect(summary.open).toBe(1)
  })

  it('agrupa por rubro de mayor a menor promedio, con Sin rubro al final', () => {
    expect(summary.byRubro.map((item) => [item.rubro, item.stats.average])).toEqual([['Gastronomía', 50], ['Inmobiliaria', 20], [NO_RUBRO, 5]])
  })

  it('lista los clientes de la más larga a la más corta', () => {
    expect(summary.clients.map((item) => item.row.client.name)).toEqual(['C', 'A', 'B', 'D'])
  })
})

describe('formatDays', () => {
  it('en singular, plural y con decimales', () => {
    expect(formatDays(1)).toBe('1 día')
    expect(formatDays(12)).toBe('12 días')
    expect(formatDays(4.46)).toBe('4,5 días')
  })
})
