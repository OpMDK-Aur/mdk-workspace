import { createCrmClient, createCrmWriteClient } from '@/lib/supabase/crm'
import { ONBOARDING_PIPELINE_ID, type AureliaOnboardingData, type OnboardingOpportunity, type OnboardingStage } from './onboarding-shared'
import { CRM_PAGE_SIZE, fetchById } from './crm-paging'
import { cachedLoad, timed } from './server-cache'
import { AURELIA_SUPABASE_PAUSED, pausedData } from './supabase-pause'

type Row = Record<string, unknown>

const MAX_OPPORTUNITIES = 10000
const CONTACT_BATCH = 200

const text = (row: Row, keys: string[]) => {
  for (const key of keys) {
    const value = row[key]
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (typeof value === 'number') return String(value)
  }
  return null
}

const numeric = (row: Row, keys: string[]) => {
  for (const key of keys) {
    const value = Number(row[key])
    if (row[key] !== null && row[key] !== undefined && Number.isFinite(value)) return value
  }
  return null
}

// Nombres de columna no documentados: se toma el primero que exista.
const STAGE_KEYS = ['stage_id', 'pipeline_stage_id']
const STAGE_ORDER_KEYS = ['position', 'order', 'sort_order', 'order_index', 'index']

// Columnas que se leen de cada tabla. Como los nombres no están documentados,
// se lee una fila de muestra y se piden solo las candidatas que existen.
const ASSIGNEE_KEYS = ['assigned_user', 'assigned_to', 'assigned_user_id']
const OPPORTUNITY_COLUMNS = ['id', 'contact_id', 'title', 'name', ...STAGE_KEYS, ...ASSIGNEE_KEYS, 'status', 'stage_at', 'stage_changed_at', 'created_at', 'updated_at']
const USER_BATCH = 200

type CrmClient = ReturnType<typeof createCrmClient>

/** Nombres de los usuarios del CRM. Si falla, el onboarding se muestra igual sin nombres de responsable. */
async function loadUserNames(crm: CrmClient, ids: string[]) {
  const names = new Map<string, string>()
  try {
    for (let index = 0; index < ids.length; index += USER_BATCH) {
      const { data, error } = await crm.from('users').select('id,name').in('id', ids.slice(index, index + USER_BATCH))
      if (error) throw new Error(error.message)
      for (const row of (data ?? []) as Row[]) {
        const name = text(row, ['name'])
        if (name) names.set(String(row.id), name)
      }
    }
  } catch (error) {
    console.error('[Aurelia] No se pudieron leer los responsables de onboarding (users):', error)
  }
  return names
}
const CONTACT_COLUMNS = ['id', 'name', 'full_name', 'email', 'email_address', 'phone', 'phone_number', 'whatsapp', 'mobile']

const existingColumns = (sample: Row, candidates: string[]) => candidates.filter((column) => column in sample).join(',')

/** Onboarding del CRM, compartido unos minutos entre visitas (ver server-cache). */
export function getAureliaOnboarding(): Promise<AureliaOnboardingData> {
  if (AURELIA_SUPABASE_PAUSED) return Promise.resolve(pausedData)
  return cachedLoad('onboarding', loadAureliaOnboarding, { shouldCache: (data) => data.available })
}

/**
 * Oportunidades del pipeline de onboarding (cuenta AURELIA) con su etapa actual
 * y el contacto asociado. Solo lee ese pipeline y los contactos que usa.
 */
async function loadAureliaOnboarding(): Promise<AureliaOnboardingData> {
  let crm: CrmClient
  try {
    // Con la key de servidor se ven todas las oportunidades (también perdidas o
    // ganadas), que la key pública puede no devolver. Si no está, se usa la pública.
    crm = process.env.SUPABASE_AURELIA_CRM_SERVICE_ROLE_KEY?.trim() ? createCrmWriteClient() : createCrmClient()
  } catch (error) {
    return { available: false, message: error instanceof Error ? error.message : 'No se pudo conectar con el CRM de Aurelia.' }
  }

  try {
    const [pipelineResult, stagesResult] = await Promise.all([
      crm.from('pipelines').select('id,name').eq('id', ONBOARDING_PIPELINE_ID).maybeSingle(),
      crm.from('pipeline_stages').select('*').eq('pipeline_id', ONBOARDING_PIPELINE_ID).limit(200),
    ])
    if (pipelineResult.error) throw new Error(`pipelines: ${pipelineResult.error.message}`)
    if (stagesResult.error) throw new Error(`pipeline_stages: ${stagesResult.error.message}`)

    const stages: OnboardingStage[] = ((stagesResult.data ?? []) as Row[])
      .map((row, index) => ({ id: String(row.id), name: text(row, ['name', 'title']) ?? 'Etapa sin nombre', position: numeric(row, STAGE_ORDER_KEYS) ?? index, createdAt: text(row, ['created_at']) ?? '' }))
      .sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt))
      .map(({ id, name }, position) => ({ id, name, position }))

    const opportunitySample = await crm.from('opportunities').select('*').eq('pipeline_id', ONBOARDING_PIPELINE_ID).limit(1)
    if (opportunitySample.error) throw new Error(`opportunities: ${opportunitySample.error.message}`)
    const sample = (opportunitySample.data?.[0] ?? null) as Row | null
    const opportunityRows: Row[] = sample
      ? (await timed('opportunities (onboarding)', () => fetchById<Row>((afterId) => {
          const query = crm.from('opportunities').select(existingColumns(sample, OPPORTUNITY_COLUMNS)).eq('pipeline_id', ONBOARDING_PIPELINE_ID).order('id').limit(CRM_PAGE_SIZE)
          return afterId ? query.gt('id', afterId) : query
        }, MAX_OPPORTUNITIES).catch((error: Error) => { throw new Error(`opportunities: ${error.message}`) }), (result) => result.rows.length)).rows
      : []

    const stageKey = STAGE_KEYS.find((key) => opportunityRows.some((row) => row[key]))
    if (opportunityRows.length && !stageKey) {
      throw new Error(`opportunities no tiene una columna de etapa reconocible (${Object.keys(opportunityRows[0]).join(', ')})`)
    }

    const contactIds = [...new Set(opportunityRows.map((row) => text(row, ['contact_id'])).filter((id): id is string => Boolean(id)))]
    const contactsById = new Map<string, Row>()
    if (contactIds.length) {
      const contactSample = await crm.from('contacts').select('*').eq('id', contactIds[0]).limit(1)
      if (contactSample.error) throw new Error(`contacts: ${contactSample.error.message}`)
      const sampleContact = (contactSample.data?.[0] ?? null) as Row | null
      const contactColumns = sampleContact ? existingColumns(sampleContact, CONTACT_COLUMNS) : '*'
      await timed('contacts (onboarding)', async () => {
        for (let index = 0; index < contactIds.length; index += CONTACT_BATCH) {
          const batch = contactIds.slice(index, index + CONTACT_BATCH)
          const { data, error } = await crm.from('contacts').select(contactColumns).in('id', batch)
          if (error) throw new Error(`contacts: ${error.message}`)
          for (const row of (data ?? []) as unknown as Row[]) contactsById.set(String(row.id), row)
        }
        return contactsById
      }, (map) => map.size)
    }

    const assigneeKey = ASSIGNEE_KEYS.find((key) => opportunityRows.some((row) => row[key]))
    const assigneeIds = assigneeKey ? [...new Set(opportunityRows.map((row) => text(row, [assigneeKey])).filter((id): id is string => Boolean(id)))] : []
    const userNames = assigneeIds.length ? await timed('users (onboarding)', () => loadUserNames(crm, assigneeIds), (map) => map.size) : new Map<string, string>()

    const opportunities: OnboardingOpportunity[] = opportunityRows.map((row) => {
      const contactId = text(row, ['contact_id'])
      const contact = contactId ? contactsById.get(contactId) : undefined
      const assigneeId = assigneeKey ? text(row, [assigneeKey]) : null
      return {
        assignee: assigneeId ? { id: assigneeId, name: userNames.get(assigneeId) ?? null } : null,
        id: String(row.id),
        title: text(row, ['title', 'name']) ?? 'Oportunidad sin título',
        stageId: stageKey ? text(row, [stageKey]) : null,
        stageAt: text(row, ['stage_at', 'stage_changed_at']),
        createdAt: text(row, ['created_at']),
        updatedAt: text(row, ['updated_at']),
        status: text(row, ['status']),
        contact: {
          id: contactId,
          name: contact ? text(contact, ['name', 'full_name']) : null,
          email: contact ? text(contact, ['email', 'email_address']) : null,
          phone: contact ? text(contact, ['phone', 'phone_number', 'whatsapp', 'mobile']) : null,
        },
      }
    })

    return { available: true, pipelineName: (pipelineResult.data?.name as string | undefined) ?? 'Onboarding', stages, opportunities }
  } catch (error) {
    console.error('[Aurelia] Error consultando el onboarding:', error)
    return { available: false, message: error instanceof Error ? `No se pudo consultar el onboarding: ${error.message}` : 'No se pudo consultar el onboarding.' }
  }
}
