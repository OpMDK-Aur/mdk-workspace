'use client'

import useSWR from 'swr'
import type { AureliaDevData, AureliaFollowupData, DevCommentsData } from '@/lib/aurelia/followup-shared'
import { AURELIA_SUPABASE_PAUSED, withPause } from './use-supabase-pause'

async function fetchJson<T extends { available: boolean }>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok) return { available: false, message: body?.error ?? 'No se pudieron cargar los datos.' } as unknown as T
  return body as T
}

// Volver a la pestaña refresca como mucho cada 5 minutos, y pedidos repetidos
// dentro de 30 s se resuelven con el mismo resultado. Las acciones propias
// (guardar, comentar) siguen actualizando al instante con mutate.
const SWR_OPTIONS = { revalidateOnFocus: true, focusThrottleInterval: 5 * 60_000, dedupingInterval: 30_000 }

export function useAureliaFollowup() {
  return withPause(useSWR<AureliaFollowupData>(AURELIA_SUPABASE_PAUSED ? null : '/api/aurelia/followup', fetchJson, SWR_OPTIONS))
}

export function useAureliaDevTasks() {
  return withPause(useSWR<AureliaDevData>(AURELIA_SUPABASE_PAUSED ? null : '/api/aurelia/dev-tasks', fetchJson, SWR_OPTIONS))
}

export function useDevTaskComments(taskId: string | null) {
  return withPause(useSWR<DevCommentsData>(taskId && !AURELIA_SUPABASE_PAUSED ? `/api/aurelia/dev-tasks/${taskId}/comments` : null, fetchJson, SWR_OPTIONS))
}
