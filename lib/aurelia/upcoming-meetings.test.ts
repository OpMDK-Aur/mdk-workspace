import { describe, expect, it } from 'vitest'
import { upcomingMeetings } from './client-directory'

const meeting = (start: string, end: string, label: string) => ({ clientId: 'c1', day: '2026-12-04', label, time: null, start, end })

describe('upcomingMeetings with calendar times', () => {
  it('drops meetings that already ended and flags the one in progress', () => {
    const now = '2026-12-04T14:45:00.000Z'
    const result = upcomingMeetings([], '2026-12-04', [
      meeting('2026-12-04T12:00:00.000Z', '2026-12-04T13:00:00.000Z', 'Terminada'),
      meeting('2026-12-04T14:30:00.000Z', '2026-12-04T15:30:00.000Z', 'En curso'),
      meeting('2026-12-04T18:30:00.000Z', '2026-12-04T19:30:00.000Z', 'Después'),
    ], now).get('c1')
    expect(result?.map((item) => [item.label, item.inProgress])).toEqual([
      ['En curso', true],
      ['Después', false],
    ])
  })
})
