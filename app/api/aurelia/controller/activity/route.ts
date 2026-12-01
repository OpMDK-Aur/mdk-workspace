import { NextResponse, type NextRequest } from 'next/server'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { getControllerActivity } from '@/lib/aurelia/controller'
import { isActivityWindow } from '@/lib/aurelia/controller-shared'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

export async function GET(request: NextRequest) {
  const viewer = await getAureliaViewer()
  if (!viewer) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!viewer.canAccess) return NextResponse.json({ error: 'Sin acceso a Aurelia' }, { status: 403 })

  const hours = Number(request.nextUrl.searchParams.get('hours') ?? 24)
  if (!isActivityWindow(hours)) return NextResponse.json({ error: 'Ventana inválida' }, { status: 400 })

  const data = await getControllerActivity(hours, { force: request.nextUrl.searchParams.get('refresh') === '1' })
  return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } })
}
