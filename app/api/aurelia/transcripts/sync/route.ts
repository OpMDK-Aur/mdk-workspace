import { NextResponse } from 'next/server'
import { getAureliaClientName } from '@/lib/aurelia/crm-clients'
import { isValidClientId, requireAureliaViewer } from '@/lib/aurelia/route-viewer'
import { syncClientTranscripts } from '@/lib/aurelia/transcripts'

export const runtime = 'nodejs'
export const maxDuration = 120

/**
 * Busca en el Drive de quien lo pide los documentos con el nombre del cliente.
 * El nombre se toma del CRM, no del pedido.
 */
export async function POST(request: Request) {
  const access = await requireAureliaViewer()
  if ('error' in access) return access.error
  const body = (await request.json().catch(() => null)) as { clientId?: unknown } | null
  if (!isValidClientId(body?.clientId)) return NextResponse.json({ error: 'Cliente inválido.' }, { status: 400 })
  try {
    const name = await getAureliaClientName(body.clientId)
    if (!name) return NextResponse.json({ status: 'ok', created: 0, unmatched: [] })
    return NextResponse.json(await syncClientTranscripts(access.viewer.userId, { id: body.clientId, name }))
  } catch (error) {
    console.error('[aurelia/transcripts] Error al sincronizar:', error instanceof Error ? error.message : error)
    return NextResponse.json({ status: 'unavailable', message: 'No se pudo sincronizar con Google Drive.' })
  }
}
