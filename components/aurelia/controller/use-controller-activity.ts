'use client'

import useSWR from 'swr'
import type { ActivityWindowHours, ControllerActivityData } from '@/lib/aurelia/controller-shared'
import { AURELIA_SUPABASE_PAUSED, withPause } from '../use-supabase-pause'

export const activityUrl = (hours: ActivityWindowHours) => `/api/aurelia/controller/activity?hours=${hours}`

export async function fetchActivity(url: string): Promise<ControllerActivityData> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok) return { available: false, message: body?.error ?? 'No se pudo analizar la actividad.' }
  return body as ControllerActivityData
}

/** Recorre `messages` solo cuando el usuario lo pide; nunca al enfocar la pestaña. */
export function useControllerActivity(hours: ActivityWindowHours | null) {
  const swr = useSWR<ControllerActivityData>(hours && !AURELIA_SUPABASE_PAUSED ? activityUrl(hours) : null, fetchActivity, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    shouldRetryOnError: false,
    dedupingInterval: 60_000,
  })
  return hours ? withPause(swr) : swr
}
