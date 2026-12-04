import { matchClientByTitle, toCalendarMeeting, type GoogleCalendarEvent } from '../google-calendar/meetings'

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

export type AureliaCalendarData =
  | { available: true; meetings: AureliaCalendarMeeting[]; syncedAt: string }
  | { available: false; message: string; needsConnection?: boolean }

type ClientIdentity = { id: string; name: string; email: string | null }

const normalizeEmail = (value: string | null | undefined) => value?.trim().toLowerCase() || null

/**
 * Vincula cada reunión con un cliente: primero por el email de algún invitado
 * (es lo más seguro) y, si no, por el nombre del cliente en el título. Las
 * reuniones que no coinciden con ningún cliente se descartan.
 */
export function matchCalendarMeetings(events: GoogleCalendarEvent[], clients: ClientIdentity[]): AureliaCalendarMeeting[] {
  const byEmail = new Map<string, ClientIdentity>()
  for (const client of clients) {
    const email = normalizeEmail(client.email)
    if (email && !byEmail.has(email)) byEmail.set(email, client)
  }
  const titleRefs = clients.map((client) => ({ id: client.id, nombre_del_negocio: client.name }))

  const meetings: AureliaCalendarMeeting[] = []
  for (const event of events) {
    const meeting = toCalendarMeeting(event)
    if (!meeting) continue
    const guest = (event.attendees ?? []).filter((attendee) => !attendee.self && !attendee.resource).map((attendee) => byEmail.get(normalizeEmail(attendee.email) ?? '')).find(Boolean)
    const byTitle = guest ? null : matchClientByTitle(meeting.title, titleRefs)
    const clientId = guest?.id ?? byTitle?.id
    if (!clientId) continue
    meetings.push({
      clientId,
      eventId: meeting.eventId,
      title: meeting.title,
      start: meeting.start,
      end: meeting.end,
      meetUrl: meeting.meetUrl,
      calendarUrl: meeting.calendarUrl,
      matchedBy: guest ? 'email' : 'title',
    })
  }
  return meetings.sort((a, b) => a.start.localeCompare(b.start))
}

const timeFormatter = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false })

/** Hora argentina de una reunión, "15:30". */
export const meetingTime = (start: string) => timeFormatter.format(new Date(start))
