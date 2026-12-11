import { meetingTime, type AureliaCalendarMeeting } from './calendar-meetings'
import type { OnboardingFollowup } from './followup-shared'
import { clientPaidFrom, isInternalAccount, type AureliaClient } from './metrics'

export const CALENDAR_EVENT_TYPES = [
  { id: 'registro', label: 'Cuenta creada', dot: 'bg-muted-foreground' },
  { id: 'pago', label: 'Empieza a pagar', dot: 'bg-chart-2' },
  { id: 'fin_prueba', label: 'Fin de prueba', dot: 'bg-chart-4' },
  { id: 'baja', label: 'Baja', dot: 'bg-destructive' },
  { id: 'reunion', label: 'Primera reunión', dot: 'bg-chart-1' },
  { id: 'cierre', label: 'Cierre de onboarding', dot: 'bg-chart-3' },
  { id: 'nps', label: 'Encuesta NPS', dot: 'bg-chart-5' },
  { id: 'calendario', label: 'Reunión con cliente', dot: 'bg-primary' },
] as const

export type CalendarEventType = (typeof CALENDAR_EVENT_TYPES)[number]['id']

export type CalendarEvent = {
  /** Día en hora argentina, YYYY-MM-DD. */
  day: string
  type: CalendarEventType
  clientId: string
  clientName: string
  /** Detalle corto: "Alta", "Activación", "Encuesta 2 · nota 9" o el título de la reunión. */
  detail: string | null
  /** Hora argentina ("15:30"); solo en las reuniones del Google Calendar. */
  time?: string
  /** Link de la videollamada o del evento; solo en las reuniones del Google Calendar. */
  url?: string | null
  /** Calendarios del equipo donde está la reunión; solo en las reuniones del Google Calendar. */
  calendarIds?: string[]
}

const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' })

/** Día argentino de un timestamp; las fechas sin hora (YYYY-MM-DD) se toman tal cual. */
export function argentinaDay(value: string | null): string | null {
  if (!value) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : dayFormatter.format(date)
}

/** Eventos de cada cliente: fechas del CRM, del seguimiento de onboarding y reuniones del Google Calendar. */
export function buildCalendarEvents(clients: AureliaClient[], followups: OnboardingFollowup[] = [], meetings: AureliaCalendarMeeting[] = []): CalendarEvent[] {
  const events: CalendarEvent[] = []
  const names = new Map<string, string>()
  const push = (type: CalendarEventType, value: string | null, clientId: string, clientName: string, detail: string | null = null) => {
    const day = argentinaDay(value)
    if (day) events.push({ day, type, clientId, clientName, detail })
  }

  for (const client of clients) {
    if (isInternalAccount(client)) continue
    names.set(client.id, client.name)
    const created = argentinaDay(client.startedAt)
    const paid = argentinaDay(clientPaidFrom(client))
    push('registro', client.startedAt, client.id, client.name)
    // Alta si empezó a pagar el mismo mes en que creó la cuenta; si no, activación.
    if (paid) push('pago', paid, client.id, client.name, created && created.slice(0, 7) === paid.slice(0, 7) ? 'Alta' : 'Activación')
    if (client.trialEndAt && (client.status === 'trial' || client.activatedAt !== null)) push('fin_prueba', client.trialEndAt, client.id, client.name)
    if (client.status === 'churned') push('baja', client.churnedAt, client.id, client.name, client.activatedAt ? 'Pagaba' : 'Sin pago')
  }

  for (const followup of followups) {
    const name = names.get(followup.clientId) ?? followup.clientName ?? 'Sin nombre'
    if (!names.has(followup.clientId) && !followup.clientName) continue
    push('reunion', followup.primeraReunion, followup.clientId, name)
    push('cierre', followup.cierreOnboarding, followup.clientId, name)
    followup.encuestas.forEach((survey, index) => {
      if (survey.fecha) push('nps', survey.fecha, followup.clientId, name, `Encuesta ${index + 1}${survey.nota !== null ? ` · nota ${survey.nota}` : ''}`)
    })
  }

  for (const meeting of meetings) {
    const name = names.get(meeting.clientId)
    const day = argentinaDay(meeting.start)
    if (!name || !day) continue
    events.push({
      day,
      type: 'calendario',
      clientId: meeting.clientId,
      clientName: name,
      detail: meeting.title,
      time: meetingTime(meeting.start),
      url: meeting.meetUrl ?? meeting.calendarUrl,
      ...(meeting.calendarIds?.length ? { calendarIds: meeting.calendarIds } : {}),
    })
  }

  return events.sort((a, b) => a.day.localeCompare(b.day) || (a.time ?? '').localeCompare(b.time ?? '') || a.clientName.localeCompare(b.clientName, 'es'))
}

/** Semanas (lunes a domingo) que cubren el mes; cada día es YYYY-MM-DD y `inMonth` marca los del mes. */
export function monthGrid(year: number, month: number): Array<Array<{ day: string; inMonth: boolean }>> {
  const first = new Date(Date.UTC(year, month, 1))
  const offset = (first.getUTCDay() + 6) % 7
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  const weeks = Math.ceil((offset + daysInMonth) / 7)
  return Array.from({ length: weeks }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = new Date(Date.UTC(year, month, 1 - offset + week * 7 + weekday))
      return { day: date.toISOString().slice(0, 10), inMonth: date.getUTCMonth() === month }
    }),
  )
}
