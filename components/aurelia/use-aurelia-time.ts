'use client'

import { useCallback, useEffect, useState } from 'react'
import { requestTaskType } from './task-type-prompt'
import useSWR from 'swr'
import { toast } from 'sonner'
import { addAureliaTimeEntry, deleteAureliaTimeEntry, startAureliaTimer, stopAureliaTimer, updateAureliaRunning, updateAureliaTimeEntry } from '@/app/actions/aurelia-time'
import type { AureliaClientOption } from '@/lib/aurelia/crm-clients'
import { useTimerStore } from '@/lib/time-tracking/timer-store'
import { AURELIA_SUPABASE_PAUSED, withPause } from './use-supabase-pause'

const fetchClientOptions = async (url: string): Promise<AureliaClientOption[]> => {
  const response = await fetch(url)
  if (!response.ok) throw new Error('No se pudieron cargar los clientes del CRM')
  return ((await response.json()).clients ?? []) as AureliaClientOption[]
}

/** Clientes del CRM de Aurelia para el selector del timer. */
export function useAureliaClientOptions() {
  const swr = useSWR(AURELIA_SUPABASE_PAUSED ? null : '/api/aurelia/clients', fetchClientOptions, { revalidateOnFocus: false, dedupingInterval: 5 * 60 * 1000 })
  return AURELIA_SUPABASE_PAUSED ? { ...swr, data: [] as AureliaClientOption[], isLoading: false } : swr
}
import type { AureliaTimeData } from '@/lib/aurelia/time-shared'

const fetchTime = async (url: string): Promise<AureliaTimeData> => {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok) return { available: false, message: body?.error ?? 'No se pudieron cargar las horas.' }
  return body as AureliaTimeData
}

export function useAureliaTime() {
  const { data, isLoading, mutate } = withPause(useSWR(AURELIA_SUPABASE_PAUSED ? null : '/api/aurelia/time', fetchTime, { revalidateOnFocus: true }))
  const [pending, setPending] = useState(false)

  const perform = useCallback(async (action: () => Promise<{ error: string | null }>, success: string) => {
    setPending(true)
    const result = await action()
    setPending(false)
    if (result.error) toast.error(result.error)
    else toast.success(success)
    await mutate()
    return !result.error
  }, [mutate])

  return {
    data,
    isLoading,
    pending,
    start: async (clientId: string, clientName: string, descripcion?: string, tipoTarea?: string | null) => {
      tipoTarea ||= await requestTaskType(clientName)
      if (!tipoTarea) return false
      // Un solo timer a la vez entre MDK y Aurelia, para no contar el mismo tiempo dos veces.
      const mdkTimer = useTimerStore.getState()
      if (mdkTimer.isRunning) {
        try {
          await mdkTimer.stopTimer()
          toast.info('Se detuvo el timer de MDK para no contar el tiempo dos veces')
        } catch {
          toast.error('No se pudo detener el timer de MDK')
          return false
        }
      }
      return perform(() => startAureliaTimer({ clientId, clientName, descripcion, tipoTarea }), `Midiendo tiempo en ${clientName}`)
    },
    stop: () => perform(() => stopAureliaTimer(), 'Tiempo registrado'),
    updateRunning: async (input: { clientId?: string; clientName?: string; descripcion?: string; tipoTarea?: string | null }) => {
      const result = await updateAureliaRunning(input)
      if (result.error) toast.error(result.error)
      await mutate()
    },
    addManual: async (input: { clientId: string; clientName: string; fecha: string; minutes: number; descripcion?: string; tipoTarea?: string | null }) => {
      const tipoTarea = input.tipoTarea || (await requestTaskType(input.clientName))
      if (!tipoTarea) return false
      return perform(() => addAureliaTimeEntry({ ...input, tipoTarea }), 'Horas cargadas')
    },
    remove: (entryId: string) => perform(() => deleteAureliaTimeEntry(entryId), 'Entrada eliminada'),
    update: (entryId: string, input: Parameters<typeof updateAureliaTimeEntry>[1]) => perform(() => updateAureliaTimeEntry(entryId, input), 'Entrada actualizada'),
  }
}

/**
 * Si el usuario tiene un timer de Aurelia corriendo. Comparte la caché de
 * useAureliaTime, así que no suma otra carga cuando la barra de Aurelia ya está.
 */
export function useAureliaRunning(enabled: boolean) {
  const { data } = useSWR(enabled && !AURELIA_SUPABASE_PAUSED ? '/api/aurelia/time' : null, fetchTime, { revalidateOnFocus: true })
  return Boolean(data?.available && data.running)
}

/** Reloj que avanza cada segundo mientras haya un timer corriendo. */
export function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [active])
  return now
}
