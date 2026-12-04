import type { GoogleCalendarEvent } from './meetings'

const CALENDAR_EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const MAX_PAGES = 5

export type CalendarEventsResult = { ok: true; events: GoogleCalendarEvent[] } | { ok: false; status: number }

/** Eventos del calendario principal entre dos fechas, con las repeticiones ya expandidas. */
export async function fetchCalendarEvents(accessToken: string, from: Date, to: Date): Promise<CalendarEventsResult> {
  const events: GoogleCalendarEvent[] = []
  let pageToken: string | undefined
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL(CALENDAR_EVENTS_URL)
    url.searchParams.set('timeMin', from.toISOString())
    url.searchParams.set('timeMax', to.toISOString())
    url.searchParams.set('singleEvents', 'true')
    url.searchParams.set('orderBy', 'startTime')
    url.searchParams.set('maxResults', '250')
    if (pageToken) url.searchParams.set('pageToken', pageToken)
    const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store', signal: AbortSignal.timeout(15_000) })
    if (!response.ok) return { ok: false, status: response.status }
    const body = (await response.json()) as { items?: GoogleCalendarEvent[]; nextPageToken?: string }
    events.push(...(body.items ?? []))
    pageToken = body.nextPageToken
    if (!pageToken) break
  }
  return { ok: true, events }
}
