'use client'

import useSWR from 'swr'
import type { AureliaCalendarData } from '@/lib/aurelia/calendar-meetings'
import { AURELIA_SUPABASE_PAUSED, withPause } from './use-supabase-pause'

const fetchCalendar = async (url: string): Promise<AureliaCalendarData> => {
  const response = await fetch(url)
  const body = await response.json().catch(() => null)
  if (!response.ok) return { available: false, message: body?.error ?? 'No se pudieron cargar las reuniones del calendario.' }
  return body as AureliaCalendarData
}

/** Reuniones con clientes del Google Calendar conectado; se vuelve a leer cada 5 minutos. */
export function useAureliaCalendar() {
  return withPause(useSWR<AureliaCalendarData>(AURELIA_SUPABASE_PAUSED ? null : '/api/aurelia/calendar', fetchCalendar, { revalidateOnFocus: false, dedupingInterval: 5 * 60 * 1000, refreshInterval: 5 * 60 * 1000 }))
}
