import { createClient as createSupabaseClient } from '@supabase/supabase-js'

export const CRM_WRITE_KEY_MISSING = 'Para cambiar etapas desde acá falta configurar SUPABASE_AURELIA_CRM_SERVICE_ROLE_KEY (Vars).'

/**
 * Client with write access to the CRM. Server-only: callers must check the
 * viewer's access first and restrict each write to the exact row and column.
 */
export function createCrmWriteClient() {
  const crmUrl = process.env.SUPABASE_AURELIA_CRM_URL?.trim() || process.env.SUPABASE_CRM_AURELIA_URL?.trim()
  const serviceKey = process.env.SUPABASE_AURELIA_CRM_SERVICE_ROLE_KEY?.trim()
  if (!crmUrl || !serviceKey) throw new Error(CRM_WRITE_KEY_MISSING)
  return createSupabaseClient(crmUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })
}

/**
 * Creates a client for the CRM Supabase project.
 * Keep this client server-side and rely on the CRM project's RLS policies.
 */
export function createCrmClient() {
  const crmUrl = process.env.SUPABASE_AURELIA_CRM_URL?.trim() || process.env.SUPABASE_CRM_AURELIA_URL?.trim()
  const crmPublishableKey = process.env.SUPABASE_CRM_AURELIA_PUBLISHED_API_KEY?.trim() || process.env.SUPABASE_AURELIA_CRM_PUBLISHABLE_KEY?.trim()

  if (!crmUrl || !crmPublishableKey) {
    throw new Error(
      'Missing CRM environment variables: SUPABASE_AURELIA_CRM_URL/SUPABASE_CRM_AURELIA_URL and SUPABASE_CRM_AURELIA_PUBLISHED_API_KEY/SUPABASE_AURELIA_CRM_PUBLISHABLE_KEY',
    )
  }

  return createSupabaseClient(crmUrl, crmPublishableKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}
