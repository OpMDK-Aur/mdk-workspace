import { describe, expect, it } from 'vitest'
import type { GoogleCalendarEvent } from '../google-calendar/meetings'
import { matchCalendarMeetings, meetingTime } from './calendar-meetings'

const event = (overrides: Partial<GoogleCalendarEvent> & Pick<GoogleCalendarEvent, 'id'>): GoogleCalendarEvent => ({
  status: 'confirmed',
  summary: 'Reunión',
  start: { dateTime: '2026-12-10T18:00:00Z' },
  end: { dateTime: '2026-12-10T18:30:00Z' },
  ...overrides,
})

const clients = [
  { id: 'c1', name: 'Carhue', email: 'hola@carhue.com' },
  { id: 'c2', name: 'Panadería Luna', email: null },
]

describe('matchCalendarMeetings', () => {
  it('matches names loosely after an "Onboarding N/M -" prefix and keeps the rest as unlinked', () => {
    const { meetings, unlinked } = matchCalendarMeetings(
      [
        event({ id: 'e1', summary: 'Onboarding 1/4 - Panaderia Luna SRL' }),
        event({ id: 'e2', summary: 'Onboarding 1/4 - Carhué', attendees: [{ email: 'erika@soyaurelia.com' }] }),
        event({ id: 'e3', summary: 'Reunión de Soporte' }),
      ],
      clients,
    )
    expect(meetings.map((meeting) => [meeting.eventId, meeting.clientId])).toEqual([
      ['e1', 'c2'],
      ['e2', 'c1'],
    ])
    expect(unlinked.map((meeting) => meeting.eventId)).toEqual(['e3'])
  })

  it('prefers the client named in the title over a guest email of another client', () => {
    const { meetings } = matchCalendarMeetings(
      [event({ id: 'e1', summary: 'Onboarding 2/4 - Panadería Luna', attendees: [{ email: 'hola@carhue.com' }] })],
      clients,
    )
    expect(meetings.map((meeting) => [meeting.clientId, meeting.matchedBy])).toEqual([['c2', 'title']])
  })

  it('falls back to the guest email when the title names no client', () => {
    const { meetings } = matchCalendarMeetings(
      [
        event({ id: 'e1', summary: 'Seguimiento', attendees: [{ email: 'yo@mdk.com', self: true }, { email: 'HOLA@carhue.com' }] }),
        event({ id: 'e2', summary: 'Onboarding Panaderia Luna', start: { dateTime: '2026-12-09T13:00:00Z' } }),
        event({ id: 'e3', summary: 'Daily del equipo' }),
      ],
      clients,
    )
    expect(meetings.map((meeting) => [meeting.eventId, meeting.clientId, meeting.matchedBy])).toEqual([
      ['e2', 'c2', 'title'],
      ['e1', 'c1', 'email'],
    ])
  })

  it('skips cancelled, all-day and declined events', () => {
    const { meetings } = matchCalendarMeetings(
      [
        event({ id: 'cancelled', summary: 'Carhue', status: 'cancelled' }),
        event({ id: 'all-day', summary: 'Carhue', start: { date: '2026-12-10' }, end: { date: '2026-12-11' } }),
        event({ id: 'declined', summary: 'Carhue', attendees: [{ email: 'yo@mdk.com', self: true, responseStatus: 'declined' }] }),
      ],
      clients,
    )
    expect(meetings).toEqual([])
  })

  it('formats the meeting time in Argentina', () => {
    expect(meetingTime('2026-12-10T18:00:00Z')).toBe('15:00')
  })
})
