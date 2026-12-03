import { NextResponse } from 'next/server'
import { requireAureliaViewer } from '@/lib/aurelia/route-viewer'
import { discardAureliaTranscript, getTranscriptContent } from '@/lib/aurelia/transcripts'

export const dynamic = 'force-dynamic'

type Context = { params: Promise<{ id: string }> }
const isUuid = (value: string) => /^[0-9a-f-]{36}$/i.test(value)

/** Texto completo de una minuta (se pide recién al abrirla). */
export async function GET(_request: Request, { params }: Context) {
  const access = await requireAureliaViewer()
  if ('error' in access) return access.error
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Minuta inválida.' }, { status: 400 })
  try {
    const content = await getTranscriptContent(id)
    if (content === null) return NextResponse.json({ error: 'No se encontró la minuta.' }, { status: 404 })
    return NextResponse.json({ content }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'No se pudo leer la minuta.' }, { status: 500 })
  }
}

/** Desvincula una minuta mal asignada (el documento sigue en Drive). */
export async function DELETE(_request: Request, { params }: Context) {
  const access = await requireAureliaViewer()
  if ('error' in access) return access.error
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: 'Minuta inválida.' }, { status: 400 })
  try {
    await discardAureliaTranscript(id)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'No se pudo desvincular.' }, { status: 500 })
  }
}
