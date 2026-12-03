import 'server-only'
import { NextResponse } from 'next/server'
import { getAureliaViewer } from './access'
import { AURELIA_SUPABASE_PAUSED, PAUSED_MESSAGE } from './supabase-pause'

/** Sesión con acceso a Aurelia, o la respuesta de error lista para devolver. */
export async function requireAureliaViewer() {
  if (AURELIA_SUPABASE_PAUSED) return { error: NextResponse.json({ error: PAUSED_MESSAGE }, { status: 503 }) } as const
  const viewer = await getAureliaViewer()
  if (!viewer) return { error: NextResponse.json({ error: 'No autenticado' }, { status: 401 }) } as const
  if (!viewer.canAccess) return { error: NextResponse.json({ error: 'Sin acceso a Aurelia' }, { status: 403 }) } as const
  return { viewer } as const
}

export const isValidClientId = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= 100
