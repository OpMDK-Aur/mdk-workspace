import { describe, expect, it } from 'vitest'
import { argentinaDay, buildCalendarEvents, monthGrid } from './calendar'
import type { AureliaClient } from './metrics'

const client = (overrides: Partial<AureliaClient> & Pick<AureliaClient, 'id' | 'status' | 'startedAt'>): AureliaClient => ({
  name: 'Cliente', email: null, phone: null, rawStatus: null, planSlug: 'pro', planName: 'Pro',
  currentPeriodStart: null, endedAt: null, trialEndAt: null, planMonthlyPrice: 100,
  churnedAt: null, activatedAt: null, history: [], mrr: 0, ...overrides,
})

describe('Aurelia calendar', () => {
  it('uses the Argentina day for timestamps and keeps date-only values', () => {
    expect(argentinaDay('2026-12-01T02:00:00Z')).toBe('2026-11-30')
    expect(argentinaDay('2026-11-15')).toBe('2026-11-15')
    expect(argentinaDay(null)).toBeNull()
  })

  it('builds CRM and onboarding events per client', () => {
    const events = buildCalendarEvents(
      [
        client({ id: 'a', name: 'Alfa', status: 'active', startedAt: '2026-11-03T12:00:00Z', activatedAt: '2026-11-10T12:00:00Z', trialEndAt: '2026-11-10T12:00:00Z' }),
        client({ id: 'b', name: 'Beta', status: 'active', startedAt: '2026-08-01T12:00:00Z', activatedAt: '2026-11-12T12:00:00Z' }),
        client({ id: 'c', name: 'Gama', status: 'churned', startedAt: '2026-11-01T12:00:00Z', churnedAt: '2026-11-08T12:00:00Z' }),
        client({ id: 'i', name: 'Aurelia interna', status: 'active', startedAt: '2026-11-04T12:00:00Z' }),
      ],
      [{ clientId: 'a', clientName: 'Alfa', primeraReunion: '2026-11-05', cierreOnboarding: null, encuestas: [{ fecha: '2026-11-20', nota: 9 }], updatedAt: null }],
    )
    const summary = events.map((event) => [event.day, event.type, event.clientId, event.detail])
    expect(summary).toContainEqual(['2026-11-10', 'pago', 'a', 'Alta'])
    expect(summary).toContainEqual(['2026-11-12', 'pago', 'b', 'Activación'])
    expect(summary).toContainEqual(['2026-11-10', 'fin_prueba', 'a', null])
    expect(summary).toContainEqual(['2026-11-08', 'baja', 'c', 'Sin pago'])
    expect(summary).toContainEqual(['2026-11-05', 'reunion', 'a', null])
    expect(summary).toContainEqual(['2026-11-20', 'nps', 'a', 'Encuesta 1 · nota 9'])
    expect(events.some((event) => event.clientId === 'i')).toBe(false)
  })

  it('builds Monday-first weeks covering the whole month', () => {
    const weeks = monthGrid(2026, 11)
    expect(weeks[0][0]).toEqual({ day: '2026-11-30', inMonth: false })
    expect(weeks[0][1]).toEqual({ day: '2026-12-01', inMonth: true })
    expect(weeks.at(-1)?.at(-1)?.day).toBe('2027-01-03')
    expect(weeks.flat().filter((cell) => cell.inMonth)).toHaveLength(31)
  })
})
