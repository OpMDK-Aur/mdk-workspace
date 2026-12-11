import { describe, expect, it } from 'vitest'
import { mergeCalendarMeetings, sameClientSameTime, sameUnlinkedEvent, type AureliaCalendarMeeting, type UnlinkedCalendarMeeting } from './calendar-meetings'

const meeting = (overrides: Partial<AureliaCalendarMeeting>): AureliaCalendarMeeting => ({
  clientId: 'c1',
  eventId: 'e1',
  title: 'Onboarding - Carhue',
  start: '2026-12-15T15:00:00Z',
  end: '2026-12-15T16:00:00Z',
  meetUrl: null,
  calendarUrl: null,
  matchedBy: 'title',
  calendarIds: ['dalmira'],
  ...overrides,
})

describe('mergeCalendarMeetings', () => {
  it('deja una sola reunión si el cliente la tiene a la misma hora en varios calendarios', () => {
    const merged = mergeCalendarMeetings(
      [
        [meeting({ eventId: 'a', calendarIds: ['dalmira'] })],
        [meeting({ eventId: 'b', calendarIds: ['erika'], meetUrl: 'https://meet.google.com/x', start: '2026-12-15T15:00:30Z' })],
        [meeting({ eventId: 'c', calendarIds: ['customer'] })],
      ],
      sameClientSameTime,
    )
    expect(merged).toHaveLength(1)
    expect(merged[0].calendarIds).toEqual(['dalmira', 'erika', 'customer'])
    expect(merged[0].meetUrl).toBe('https://meet.google.com/x')
  })

  it('mantiene separadas las de otro horario u otro cliente, ordenadas por hora', () => {
    const merged = mergeCalendarMeetings(
      [
        [meeting({ start: '2026-12-15T17:00:00Z' }), meeting({ clientId: 'c2' })],
        [meeting({ calendarIds: ['erika'] })],
      ],
      sameClientSameTime,
    )
    expect(merged.map((item) => [item.clientId, item.start, item.calendarIds])).toEqual([
      ['c2', '2026-12-15T15:00:00Z', ['dalmira']],
      ['c1', '2026-12-15T15:00:00Z', ['erika']],
      ['c1', '2026-12-15T17:00:00Z', ['dalmira']],
    ])
  })

  it('no modifica las listas originales', () => {
    const original = [meeting({})]
    mergeCalendarMeetings([original, [meeting({ calendarIds: ['erika'] })]], sameClientSameTime)
    expect(original[0].calendarIds).toEqual(['dalmira'])
  })

  it('une las reuniones sin cliente por título y horario', () => {
    const loose = ({ clientId: _c, matchedBy: _m, ...rest }: AureliaCalendarMeeting): UnlinkedCalendarMeeting => rest
    const merged = mergeCalendarMeetings([[loose(meeting({ title: 'Daily' }))], [loose(meeting({ title: 'daily ', calendarIds: ['erika'] }))]], sameUnlinkedEvent)
    expect(merged).toHaveLength(1)
  })
})
