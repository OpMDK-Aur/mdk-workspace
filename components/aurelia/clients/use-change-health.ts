'use client'

import { toast } from 'sonner'
import { setClientHealth } from '@/app/actions/aurelia-followup'
import type { ClientHealth } from '@/lib/aurelia/controller-shared'
import type { DirectoryRow } from '@/lib/aurelia/client-directory'
import { emptyFollowup, type OnboardingFollowup } from '@/lib/aurelia/followup-shared'
import { HEALTH_LABEL } from '../controller/controller-ui'
import { useAureliaFollowup } from '../use-aurelia-followup'

/**
 * Fija a mano el estado del cliente (Crítico, Atención, En configuración, OK) o lo vuelve al
 * automático (null). Actualiza el seguimiento al instante y lo revierte si el guardado falla.
 */
export function useChangeClientHealth() {
  const followup = useAureliaFollowup()
  const followupReady = followup.data?.available ? followup.data : null

  return async (row: Pick<DirectoryRow, 'client'>, health: ClientHealth | null) => {
    if (!followupReady) {
      toast.error('Todavía se está cargando el seguimiento. Probá de nuevo en unos segundos.')
      return
    }
    const at = new Date().toISOString()
    const patch = (item: OnboardingFollowup) => ({ ...item, estadoManual: health, estadoManualAt: health ? at : null })
    const exists = followupReady.followups.some((item) => item.clientId === row.client.id)
    const optimistic = {
      ...followupReady,
      followups: exists
        ? followupReady.followups.map((item) => (item.clientId === row.client.id ? patch(item) : item))
        : [...followupReady.followups, patch(emptyFollowup(row.client.id, row.client.name))],
    }
    try {
      await followup.mutate(
        async () => {
          const result = await setClientHealth({ clientId: row.client.id, clientName: row.client.name, health })
          if (result.error) throw new Error(result.error)
          return optimistic
        },
        { optimisticData: optimistic, rollbackOnError: true, revalidate: true },
      )
      toast.success(health ? `${row.client.name}: estado ${HEALTH_LABEL[health]}` : `${row.client.name}: estado automático`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el estado.')
    }
  }
}
