import type { DirectoryRow } from './client-directory'

export type OnboardingDuration = { start: string; end: string; days: number }

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})/
const dayNumber = (value: string) => {
  const match = DATE_ONLY.exec(value)
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86_400_000 : null
}

/** Días entre la primera reunión y el cierre del onboarding. Null si falta alguna fecha o el cierre es anterior. */
export function onboardingDuration(start: string | null | undefined, end: string | null | undefined): OnboardingDuration | null {
  if (!start || !end) return null
  const from = dayNumber(start)
  const to = dayNumber(end)
  if (from === null || to === null || to < from) return null
  return { start: start.slice(0, 10), end: end.slice(0, 10), days: to - from }
}

export type DurationStats = { count: number; average: number; median: number; min: number; max: number }

export function durationStats(days: number[]): DurationStats | null {
  if (days.length === 0) return null
  const sorted = [...days].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return {
    count: sorted.length,
    average: sorted.reduce((sum, value) => sum + value, 0) / sorted.length,
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    min: sorted[0],
    max: sorted[sorted.length - 1],
  }
}

export const NO_RUBRO = 'Sin rubro'

export type DurationSummary = {
  overall: DurationStats | null
  /** De mayor a menor promedio; "Sin rubro" al final. */
  byRubro: Array<{ rubro: string; stats: DurationStats }>
  /** De mayor a menor duración. */
  clients: Array<{ row: DirectoryRow; duration: OnboardingDuration }>
  /** Clientes con primera reunión pero sin cierre (onboarding sin terminar o sin cargar el cierre). */
  open: number
}

/** Duración del onboarding de los clientes que tienen primera reunión y cierre cargados. */
export function onboardingDurationSummary(rows: DirectoryRow[]): DurationSummary {
  const clients: DurationSummary['clients'] = []
  const byRubro = new Map<string, number[]>()
  let open = 0
  for (const row of rows) {
    if (!row.onboardingDuration) {
      if (row.onboardingStart) open += 1
      continue
    }
    clients.push({ row, duration: row.onboardingDuration })
    const rubro = row.rubro ?? NO_RUBRO
    byRubro.set(rubro, [...(byRubro.get(rubro) ?? []), row.onboardingDuration.days])
  }
  return {
    overall: durationStats(clients.map((item) => item.duration.days)),
    byRubro: [...byRubro.entries()]
      .map(([rubro, days]) => ({ rubro, stats: durationStats(days) as DurationStats }))
      .sort((a, b) => Number(a.rubro === NO_RUBRO) - Number(b.rubro === NO_RUBRO) || b.stats.average - a.stats.average || a.rubro.localeCompare(b.rubro, 'es')),
    clients: clients.sort((a, b) => b.duration.days - a.duration.days || a.row.client.name.localeCompare(b.row.client.name, 'es')),
    open,
  }
}

/** "1 día", "12 días", "4,5 días". */
export const formatDays = (days: number) => {
  const rounded = Math.round(days * 10) / 10
  return `${rounded.toLocaleString('es-AR', { maximumFractionDigits: 1 })} ${rounded === 1 ? 'día' : 'días'}`
}
