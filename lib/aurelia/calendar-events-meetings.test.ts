import { describe, expect, it } from 'vitest'
import { buildCalendarEvents } from './calendar'
import type { AureliaClient } from './metrics'

const client = { id: 'c1', name: 'Carhue', email: 'hola@carhue.com', status: 'active', startedAt: null, activatedAt: null, trialEndAt: null, churnedAt: null } as unknown as AureliaClient

describe('buildCalendarEvents with Google Calendar meetings', () => {
  it('adds meetings of known clients on their Argentina day and time', () => {
    const events = buildCalendarEvents([client], [], [
      { clientId: 'c1', eventId: 'e1', title: 'Seguimiento', start: '2026-12-11T02:30:00Z', end: '2026-12-11T03:00:00Z', meetUrl: 'https://meet.google.com/abc', calendarUrl: null, matchedBy: 'email', calendarIds: [] },
      { clientId: 'unknown', eventId: 'e2', title: 'Otro', start: '2026-12-10T18:00:00Z', end: '2026-12-10T18:30:00Z', meetUrl: null, calendarUrl: null, matchedBy: 'title', calendarIds: [] },
    ]).filter((event) => event.type === 'calendario')
    expect(events).toEqual([
      { day: '2026-12-10', type: 'calendario', clientId: 'c1', clientName: 'Carhue', detail: 'Seguimiento', time: '23:30', url: 'https://meet.google.com/abc' },
    ])
  })
})
