import { NextResponse } from 'next/server'
import { isValidClientId, requireAureliaViewer } from '@/lib/aurelia/route-viewer'
import { listClientTranscripts } from '@/lib/aurelia/transcripts'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const access = await requireAureliaViewer()
  if ('error' in access) return access.error
  const clientId = new URL(request.url).searchParams.get('clientId')
  if (!isValidClientId(clientId)) return NextResponse.json({ error: 'Cliente inválido.' }, { status: 400 })
  return NextResponse.json(await listClientTranscripts(clientId), { headers: { 'Cache-Control': 'no-store' } })
}
