import { NextResponse } from 'next/server'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { matchCalendarMeetings, type AureliaCalendarData } from '@/lib/aurelia/calendar-meetings'
import { getAureliaDataset } from '@/lib/aurelia/crm-subscriptions'
import { isInternalAccount } from '@/lib/aurelia/metrics'
import { fetchCalendarEvents } from '@/lib/google-calendar/events'
import { getUserGoogleCalendarAccessToken } from '@/lib/google-tokens'

export const dynamic = 'force-dynamic'

const LOOKBACK_DAYS = 30
const LOOKAHEAD_DAYS = 60

const reply = (data: AureliaCalendarData, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

/**
 * Reuniones (últimos 30 días y próximos 60) del Google Calendar que conectó el usuario,
 * vinculadas a clientes de Aurelia. Solo lee: no crea ni modifica eventos.
 */
export async function GET() {
  const viewer = await getAureliaViewer()
  if (!viewer) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!viewer.canAccess) return NextResponse.json({ error: 'Sin acceso a Aurelia' }, { status: 403 })

  const accessToken = await getUserGoogleCalendarAccessToken(viewer.userId)
  if (!accessToken) return reply({ available: false, needsConnection: true, message: 'Conectá tu Google Calendar en Conectores para ver tus reuniones con clientes.' })

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const from = new Date(today.getTime() - LOOKBACK_DAYS * 86_400_000)
  const to = new Date(today.getTime() + LOOKAHEAD_DAYS * 86_400_000)
  const [events, dataset] = await Promise.all([
    fetchCalendarEvents(accessToken, from, to).catch(() => ({ ok: false as const, status: 0 })),
    getAureliaDataset(),
  ])

  if (!events.ok) {
    if (events.status === 401 || events.status === 403) return reply({ available: false, needsConnection: true, message: 'Google Calendar pidió volver a conectar la cuenta en Conectores.' })
    return reply({ available: false, message: 'No se pudo leer Google Calendar. Probá de nuevo en un momento.' })
  }
  if (!dataset.available) return reply({ available: false, message: dataset.message })

  const clients = dataset.clients.filter((client) => !isInternalAccount(client)).map((client) => ({ id: client.id, name: client.name, email: client.email }))
  return reply({ available: true, meetings: matchCalendarMeetings(events.events, clients), syncedAt: new Date().toISOString() })
}
