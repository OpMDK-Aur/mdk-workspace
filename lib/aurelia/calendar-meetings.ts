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
  /** Calendarios conectados donde aparece (ids de `CalendarSource`); una misma reunión puede estar en varios. */
  calendarIds: string[]
}

/** Reunión del calendario que no se pudo vincular con ningún cliente. */
export type UnlinkedCalendarMeeting = Omit<AureliaCalendarMeeting, 'clientId' | 'matchedBy'>

/** Google Calendar que conectó una persona del equipo en Conectores. */
export type CalendarSource = {
  id: string
  name: string
  /** ok: se leyó; reconnect: Google pidió volver a conectar; error: no se pudo leer. */
  status: 'ok' | 'reconnect' | 'error'
  /** Es el calendario de quien está mirando (solo ahí se muestran las reuniones sin cliente). */
  own: boolean
}

export type AureliaCalendarData =
  | { available: true; meetings: AureliaCalendarMeeting[]; unlinked: UnlinkedCalendarMeeting[]; calendars: CalendarSource[]; syncedAt: string }
  | { available: false; message: string; needsConnection?: boolean }

const minuteOf = (iso: string) => Math.floor(Date.parse(iso) / 60_000)

/**
 * Junta las reuniones de varios calendarios: si el mismo cliente tiene una reunión
 * que empieza en el mismo minuto en más de un calendario, queda una sola con todos
 * sus calendarios. Las sin cliente se unen por evento, o por título y horario.
 */
export function mergeCalendarMeetings<T extends Omit<AureliaCalendarMeeting, 'clientId' | 'matchedBy'> & { clientId?: string }>(lists: T[][], keyOf: (meeting: T) => string): T[] {
  const merged = new Map<string, T>()
  for (const meeting of lists.flat()) {
    const key = keyOf(meeting)
    const existing = merged.get(key)
    if (!existing) {
      merged.set(key, { ...meeting, calendarIds: [...meeting.calendarIds] })
      continue
    }
    existing.calendarIds = [...new Set([...existing.calendarIds, ...meeting.calendarIds])]
    existing.meetUrl ??= meeting.meetUrl
    existing.calendarUrl ??= meeting.calendarUrl
  }
  return [...merged.values()].sort((a, b) => a.start.localeCompare(b.start))
}

export const sameClientSameTime = (meeting: AureliaCalendarMeeting) => `${meeting.clientId}|${minuteOf(meeting.start)}`
export const sameUnlinkedEvent = (meeting: UnlinkedCalendarMeeting) => `${meeting.title.trim().toLowerCase()}|${minuteOf(meeting.start)}`

/** `active`: si hay dos clientes con el mismo nombre, la reunión va al activo. */
type ClientIdentity = { id: string; name: string; email: string | null; active?: boolean }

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
export function matchCalendarMeetings(events: GoogleCalendarEvent[], clients: ClientIdentity[], calendarId?: string) {
  const calendarIds = calendarId ? [calendarId] : []
  const byEmail = new Map<string, ClientIdentity>()
  for (const client of clients) {
    const email = normalizeEmail(client.email)
    if (email && !byEmail.has(email)) byEmail.set(email, client)
  }
  const matchTitle = createClientMatcher(clients.map((client) => ({ id: client.id, label: client.name, email: client.email, priority: client.active ? 1 : 0 })))

  const meetings: AureliaCalendarMeeting[] = []
  const unlinked: UnlinkedCalendarMeeting[] = []
  for (const event of events) {
    const meeting = toCalendarMeeting(event)
    if (!meeting) continue
    const byTitle = matchTitle(stripMeetingPrefix(meeting.title)) ?? matchTitle(meeting.title)
    const guest = byTitle ? null : (event.attendees ?? []).filter((attendee) => !attendee.self && !attendee.resource).map((attendee) => byEmail.get(normalizeEmail(attendee.email) ?? '')).find(Boolean)
    const clientId = byTitle?.clientId ?? guest?.id
    if (clientId) meetings.push({ clientId, ...linkFields(meeting), matchedBy: byTitle ? 'title' : 'email', calendarIds })
    else unlinked.push({ ...linkFields(meeting), calendarIds })
  }
  const byStart = (a: { start: string }, b: { start: string }) => a.start.localeCompare(b.start)
  return { meetings: meetings.sort(byStart), unlinked: unlinked.sort(byStart) }
}

const timeFormatter = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hour12: false })

/** Hora argentina de una reunión, "15:30". */
export const meetingTime = (start: string) => timeFormatter.format(new Date(start))
