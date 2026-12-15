import { NextResponse } from 'next/server'
import { getAureliaViewer } from '@/lib/aurelia/access'
import {
  matchCalendarMeetings,
  mergeCalendarMeetings,
  sameClientSameTime,
  sameUnlinkedEvent,
  type AureliaCalendarData,
  type AureliaCalendarMeeting,
  type CalendarSource,
  type UnlinkedCalendarMeeting,
} from '@/lib/aurelia/calendar-meetings'
import { getAureliaDataset } from '@/lib/aurelia/crm-subscriptions'
import { isInternalAccount } from '@/lib/aurelia/metrics'
import { cachedLoad } from '@/lib/aurelia/server-cache'
import { resolveUnitAccess } from '@/lib/business-units'
import { fetchCalendarEvents } from '@/lib/google-calendar/events'
import { getUserGoogleCalendarAccessToken, listUserGoogleCalendarConnections } from '@/lib/google-tokens'
import { createClient as createAdminClient } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const LOOKBACK_DAYS = 30
const LOOKAHEAD_DAYS = 60
const CACHE_TTL_MS = 60 * 1000

type TeamCalendar = Omit<CalendarSource, 'own'> & { meetings: AureliaCalendarMeeting[]; unlinked: UnlinkedCalendarMeeting[] }
type TeamCalendars = { available: true; calendars: TeamCalendar[]; syncedAt: string } | { available: false; message: string; needsConnection?: boolean }

const reply = (data: AureliaCalendarData, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

/** Personas del equipo de Aurelia (o Master) que conectaron su Google Calendar, con su nombre. */
async function aureliaCalendarOwners() {
  const ids = await listUserGoogleCalendarConnections()
  if (!ids.length) return []
  const { data, error } = await createAdminClient().from('colaboradores').select('id, nombre, apellido, unidades_negocio, roles(nombre)').in('id', ids)
  if (error) throw new Error(`colaboradores: ${error.message}`)
  return (data ?? [])
    .filter((row) => resolveUnitAccess((row.roles as { nombre?: string } | null)?.nombre, row.unidades_negocio as string[] | null).aurelia)
    .map((row) => ({ id: String(row.id), name: String(row.nombre ?? '').trim() || String(row.apellido ?? '').trim() || 'Calendario sin nombre' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
}

async function loadTeamCalendars(): Promise<TeamCalendars> {
  const owners = await aureliaCalendarOwners()
  if (!owners.length) return { available: false, needsConnection: true, message: 'Nadie del equipo conectó su Google Calendar todavía. Conectalo en Conectores.' }

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const from = new Date(today.getTime() - LOOKBACK_DAYS * 86_400_000)
  const to = new Date(today.getTime() + LOOKAHEAD_DAYS * 86_400_000)
  const dataset = await getAureliaDataset()
  if (!dataset.available) return { available: false, message: dataset.message }
  const clients = dataset.clients.filter((client) => !isInternalAccount(client)).map((client) => ({ id: client.id, name: client.name, email: client.email, active: client.status !== 'churned' }))

  const calendars = await Promise.all(
    owners.map(async (owner): Promise<TeamCalendar> => {
      const empty = { ...owner, meetings: [], unlinked: [] }
      const accessToken = await getUserGoogleCalendarAccessToken(owner.id)
      if (!accessToken) return { ...empty, status: 'reconnect' }
      const events = await fetchCalendarEvents(accessToken, from, to).catch(() => ({ ok: false as const, status: 0 }))
      if (!events.ok) return { ...empty, status: events.status === 401 || events.status === 403 ? 'reconnect' : 'error' }
      return { ...owner, status: 'ok', ...matchCalendarMeetings(events.events, clients, owner.id) }
    }),
  )
  if (calendars.every((calendar) => calendar.status !== 'ok')) return { available: false, message: 'No se pudo leer ningún Google Calendar del equipo. Probá de nuevo en un momento.' }
  return { available: true, calendars, syncedAt: new Date().toISOString() }
}

/**
 * Reuniones con clientes (últimos 30 días y próximos 60) de todos los Google Calendar
 * que conectó el equipo de Aurelia. Si un cliente tiene la misma reunión en varios
 * calendarios queda una sola. Las reuniones sin cliente solo se muestran a quien es
 * dueño de ese calendario. Solo lee: no crea ni modifica eventos.
 */
export async function GET() {
  const viewer = await getAureliaViewer()
  if (!viewer) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!viewer.canAccess) return NextResponse.json({ error: 'Sin acceso a Aurelia' }, { status: 403 })

  const team = await cachedLoad('calendar:team', loadTeamCalendars, { ttlMs: CACHE_TTL_MS, shouldCache: (data) => data.available }).catch((error: unknown) => {
    console.error('[Aurelia] Error leyendo los calendarios del equipo:', error)
    return { available: false as const, message: 'No se pudieron leer los calendarios del equipo.' }
  })
  if (!team.available) return reply(team)

  const own = team.calendars.find((calendar) => calendar.id === viewer.userId)
  return reply({
    available: true,
    meetings: mergeCalendarMeetings(team.calendars.map((calendar) => calendar.meetings), sameClientSameTime),
    unlinked: own ? mergeCalendarMeetings([own.unlinked], sameUnlinkedEvent) : [],
    calendars: team.calendars.map(({ id, name, status }) => ({ id, name, status, own: id === viewer.userId })),
    syncedAt: team.syncedAt,
  })
}
