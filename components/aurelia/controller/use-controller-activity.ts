'use client'

import useSWR from 'swr'
import type { ActivityWindowHours, ControllerActivityData } from '@/lib/aurelia/controller-shared'

export const activityUrl = (hours: ActivityWindowHours) => `/api/aurelia/controller/activity?hours=${hours}`

export async function fetchActivity(url: string): Promise<ControllerActivityData> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok) return { available: false, message: body?.error ?? 'No se pudo analizar la actividad.' }
  return body as ControllerActivityData
}

/** Recorre `messages` solo cuando el usuario lo pide; nunca al enfocar la pestaña. */
export function useControllerActivity(hours: ActivityWindowHours | null) {
  return useSWR<ControllerActivityData>(hours ? activityUrl(hours) : null, fetchActivity, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
    shouldRetryOnError: false,
    dedupingInterval: 60_000,
  })
}
