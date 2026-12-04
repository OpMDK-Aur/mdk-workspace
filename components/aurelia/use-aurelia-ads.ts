'use client'

import useSWR from 'swr'
import type { AureliaAdsData } from '@/lib/aurelia/ads-shared'

const fetchAds = async (url: string): Promise<AureliaAdsData> => {
  const response = await fetch(url)
  const body = await response.json().catch(() => null)
  if (!response.ok) return { available: false, message: body?.error ?? 'No se pudieron cargar las cuentas publicitarias.' }
  return body as AureliaAdsData
}

export function useAureliaAds(since: string, until: string) {
  return useSWR<AureliaAdsData>(`/api/aurelia/ads?${new URLSearchParams({ since, until })}`, fetchAds, {
    revalidateOnFocus: false,
    dedupingInterval: 5 * 60 * 1000,
    keepPreviousData: true,
  })
}
