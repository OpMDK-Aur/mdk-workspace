import { NextResponse } from 'next/server'
import { requireAureliaViewer } from '@/lib/aurelia/route-viewer'
import { syncAureliaTranscripts } from '@/lib/aurelia/transcripts'

export const runtime = 'nodejs'
export const maxDuration = 120

/** Sincroniza las minutas del Drive de quien lo pide (últimos 30 días). */
export async function POST() {
  const access = await requireAureliaViewer()
  if ('error' in access) return access.error
  try {
    return NextResponse.json(await syncAureliaTranscripts(access.viewer.userId, { sinceDays: 30 }))
  } catch (error) {
    console.error('[aurelia/transcripts] Error al sincronizar:', error instanceof Error ? error.message : error)
    return NextResponse.json({ status: 'unavailable', message: 'No se pudo sincronizar con Google Drive.' })
  }
}
