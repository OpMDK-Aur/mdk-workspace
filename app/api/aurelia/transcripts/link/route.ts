import { NextResponse } from 'next/server'
import { isValidClientId, requireAureliaViewer } from '@/lib/aurelia/route-viewer'
import { linkAureliaTranscript } from '@/lib/aurelia/transcripts'

export const runtime = 'nodejs'
export const maxDuration = 60

/** Vincula una reunión del Drive de quien lo pide a un cliente de Aurelia. */
export async function POST(request: Request) {
  const access = await requireAureliaViewer()
  if ('error' in access) return access.error
  const body = (await request.json().catch(() => null)) as { docId?: unknown; clientId?: unknown; clientName?: unknown } | null
  const docId = typeof body?.docId === 'string' && /^[a-zA-Z0-9_-]{10,200}$/.test(body.docId) ? body.docId : null
  if (!docId || !isValidClientId(body?.clientId)) return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 })
  try {
    await linkAureliaTranscript(access.viewer.userId, { docId, clientId: body.clientId, clientName: typeof body.clientName === 'string' ? body.clientName : '' })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'No se pudo vincular la minuta.' }, { status: 400 })
  }
}
