'use server'

import { getAureliaViewer } from '@/lib/aurelia/access'
import { ONBOARDING_PIPELINE_ID } from '@/lib/aurelia/onboarding-shared'
import { forgetCached } from '@/lib/aurelia/server-cache'
import { AURELIA_SUPABASE_PAUSED, PAUSED_MESSAGE } from '@/lib/aurelia/supabase-pause'
import { createCrmWriteClient } from '@/lib/supabase/crm'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Mismas candidatas que usa la lectura del onboarding (lib/aurelia/onboarding.ts).
const STAGE_KEYS = ['stage_id', 'pipeline_stage_id'] as const

/**
 * Mueve la oportunidad de onboarding de un cliente a otra etapa en el CRM de
 * Aurelia. Solo actualiza el id de la etapa, y solo dentro del pipeline de onboarding.
 */
export async function setOnboardingStage(opportunityId: string, stageId: string): Promise<{ error: string | null }> {
  try {
    if (AURELIA_SUPABASE_PAUSED) throw new Error(PAUSED_MESSAGE)
    const viewer = await getAureliaViewer()
    if (!viewer) throw new Error('Tu sesión expiró. Volvé a iniciar sesión.')
    if (!viewer.canAccess) throw new Error('No tenés acceso a Aurelia.')
    if (!UUID.test(String(opportunityId)) || !UUID.test(String(stageId))) throw new Error('Etapa u oportunidad inválida.')

    const crm = createCrmWriteClient()
    const [stage, opportunity] = await Promise.all([
      crm.from('pipeline_stages').select('id').eq('id', stageId).eq('pipeline_id', ONBOARDING_PIPELINE_ID).maybeSingle(),
      crm.from('opportunities').select('*').eq('id', opportunityId).eq('pipeline_id', ONBOARDING_PIPELINE_ID).maybeSingle(),
    ])
    if (stage.error) throw new Error(stage.error.message)
    if (opportunity.error) throw new Error(opportunity.error.message)
    if (!stage.data) throw new Error('Esa etapa no es del embudo de onboarding.')
    if (!opportunity.data) throw new Error('No encontré la oportunidad de onboarding de este cliente.')

    const column = STAGE_KEYS.find((key) => key in opportunity.data)
    if (!column) throw new Error('La oportunidad no tiene una columna de etapa reconocible.')
    if (opportunity.data[column] === stageId) return { error: null }

    const { data, error } = await crm
      .from('opportunities')
      .update({ [column]: stageId })
      .eq('id', opportunityId)
      .eq('pipeline_id', ONBOARDING_PIPELINE_ID)
      .select('id')
    if (error) throw new Error(error.message)
    if (!data?.length) throw new Error('No se pudo actualizar la etapa.')

    forgetCached('onboarding')
    return { error: null }
  } catch (error) {
    console.error('[Aurelia] Error al cambiar la etapa de onboarding:', error instanceof Error ? error.message : error)
    return { error: error instanceof Error ? error.message : 'No se pudo cambiar la etapa.' }
  }
}
