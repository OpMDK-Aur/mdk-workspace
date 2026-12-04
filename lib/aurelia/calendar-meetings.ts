import { toCalendarMeeting, type CalendarMeeting, type GoogleCalendarEvent } from '../google-calendar/meetings'
import { createClientMatcher } from './transcripts-match'

/** Reunión del Google Calendar del usuario vinculada a un cliente de Aurelia. */
export type AureliaCalendarMeeting = {
  clientId: string
  eventId: string
  title: string
  start: string
  end: string
  meetUrl: string | null
  calendarUrl: string | null
  /** Cómo se vinculó al cliente: un invitado con su email o su nombre en el título. */
  matchedBy: 'email' | 'title'
}

/** Reunión del calendario que no se pudo vincular con ningún cliente. */
export type UnlinkedCalendarMeeting = Omit<AureliaCalendarMeeting, 'clientId' | 'matchedBy'>

export type AureliaCalendarData =
  | { available: true; meetings: AureliaCalendarMeeting[]; unlinked: UnlinkedCalendarMeeting[]; syncedAt: string }
  | { available: false; message: string; needsConnection?: boolean }

type ClientIdentity = { id: string; name: string; email: string | null }

const normalizeEmail = (value: string | null | undefined) => value?.trim().toLowerCase() || null

/** Saca "Onboarding 2/4 -", "Reunión:" y similares para comparar solo el nombre. */
const stripMeetingPrefix = (title: string) =>
  title.replace(/^\s*(onboarding|reuni[oó]n|kick[\s-]?off|seguimiento|demo|llamada|call)\b[^-–:|]*[-–:|]\s*/i, '')

const linkFields = (meeting: CalendarMeeting) => ({
  eventId: meeting.eventId,
  title: meeting.title,
  start: meeting.start,
  end: meeting.end,
  meetUrl: meeting.meetUrl,
  calendarUrl: meeting.calendarUrl,
})

/**
 * Vincula cada reunión con un cliente: primero por el nombre del cliente en el
 * título, con la misma coincidencia tolerante que las minutas (tildes, "SRL",
 * errores de tipeo), y si el título no nombra a nadie, por el email de algún
 * invitado. Las que no coinciden con ningún cliente quedan en `unlinked`.
 */
export function matchCalendarMeetings(events: GoogleCalendarEvent[], clients: ClientIdentity[]) {
  const byEmail = new Map<string, ClientIdentity>()
  for (const client of clients) {
    const email = normalizeEmail(client.email)
    if (email && !byEmail.has(email)) byEmail.set(email, client)
  }
  const matchTitle = createClientMatcher(clients.map((client) => ({ id: client.id, label: client.name, email: client.email })))

  const meetings: AureliaCalendarMeeting[] = []
  const unlinked: UnlinkedCalendarMeeting[] = []
  for (const event of events) {
    const meeting = toCalendarMeeting(event)
    if (!meeting) continue
    const byTitle = matchTitle(stripMeetingPrefix(meeting.title)) ?? matchTitle(meeting.title)
    const guest = byTitle ? null : (event.attendees ?? []).filter((attendee) => !attendee.self && !attendee.resource).map((attendee) => byEmail.get(normalizeEmail(attendee.email) ?? '')).find(Boolean)
    const clientId = byTitle?.clientId ?? guest?.id
    if (clientId) meetings.push({ clientId, ...linkFields(meeting), matchedBy: byTitle ? 'title' : 'email' })
    else unlinked.push(linkFields(meeting))
  }
  const byStart = (a: { start: string }, b: { start: string }) => a.start.localeCompare(b.start)
  return { meetings: meetings.sort(byStart), unlinked: unlinked.sort(byStart) }
}

const timeFormatter = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false })

/** Hora argentina de una reunión, "15:30". */
export const meetingTime = (start: string) => timeFormatter.format(new Date(start))
