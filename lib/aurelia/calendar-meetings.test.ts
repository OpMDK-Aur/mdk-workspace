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
  it('links by guest email first, then by name in the title', () => {
    const meetings = matchCalendarMeetings(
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
    const meetings = matchCalendarMeetings(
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
