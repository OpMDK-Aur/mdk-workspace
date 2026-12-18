import { describe, expect, it } from 'vitest'
import { pickCurrentSubscription, type PickableSubscription } from './subscription-pick'

const now = Date.parse('2026-12-18T12:00:00Z')
const sub = (status: string, start: string | null, created: string, ended: string | null = null): PickableSubscription & { id: string } =>
  ({ id: `${status}-${created}`, status, current_period_start: start, created_at: created, ended_at: ended })

describe('pickCurrentSubscription', () => {
  it('una activa sin inicio de período le gana a una cancelada más vieja con fecha', () => {
    const canceled = sub('canceled', '2026-06-01', '2025-06-01', '2026-07-01')
    const active = sub('active', null, '2026-08-01')
    expect(pickCurrentSubscription([canceled, active], now)).toBe(active)
  })

  it('una activa le gana a una cancelada aunque la cancelada sea más nueva', () => {
    const active = sub('active', '2026-12-01', '2026-01-01')
    const canceled = sub('canceled', '2026-12-10', '2026-12-10', '2026-12-11')
    expect(pickCurrentSubscription([active, canceled], now)).toBe(active)
  })

  it('activa antes que prueba', () => {
    const trial = sub('trialing', '2026-12-10', '2026-12-10')
    const active = sub('active', '2026-12-01', '2026-11-01')
    expect(pickCurrentSubscription([trial, active], now)).toBe(active)
  })

  it('una "active" con fecha de fin ya pasada no cuenta como vigente', () => {
    const ended = sub('active', '2026-05-01', '2026-05-01', '2026-06-01')
    const older = sub('canceled', '2026-01-01', '2026-01-01', '2026-02-01')
    expect(pickCurrentSubscription([older, ended], now)).toBe(ended)
  })

  it('sin ninguna vigente, la más reciente', () => {
    const a = sub('canceled', '2026-01-01', '2026-01-01', '2026-02-01')
    const b = sub('canceled', '2026-03-01', '2026-03-01', '2026-04-01')
    expect(pickCurrentSubscription([a, b], now)).toBe(b)
  })
})
