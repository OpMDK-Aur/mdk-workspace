import { NextResponse, type NextRequest } from 'next/server'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { getAureliaAds } from '@/lib/aurelia/ads'
import { isIsoDate } from '@/lib/aurelia/ads-shared'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_DAYS = 800

export async function GET(request: NextRequest) {
  const viewer = await getAureliaViewer()
  if (!viewer) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!viewer.canAccess) return NextResponse.json({ error: 'Sin acceso a Aurelia' }, { status: 403 })

  const since = request.nextUrl.searchParams.get('since')
  const until = request.nextUrl.searchParams.get('until')
  if (!isIsoDate(since) || !isIsoDate(until) || since > until) return NextResponse.json({ error: 'Período inválido.' }, { status: 400 })
  if ((Date.parse(until) - Date.parse(since)) / 86_400_000 > MAX_DAYS) return NextResponse.json({ error: 'El período es demasiado largo.' }, { status: 400 })

  const data = await getAureliaAds(since, until)
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, max-age=300' } })
}
