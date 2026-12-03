import { createCrmClient } from '@/lib/supabase/crm'
import { AURELIA_SUPABASE_PAUSED } from './supabase-pause'

const PAGE_SIZE = 1000
const MAX_ROWS = 20000

export type AureliaClientOption = { id: string; label: string; email: string | null }

/** Nombre de un cliente del CRM por su id (búsqueda por clave primaria). */
export async function getAureliaClientName(id: string): Promise<string | null> {
  if (AURELIA_SUPABASE_PAUSED) return null
  const { data, error } = await createCrmClient().from('clients').select('name,email').eq('id', id).maybeSingle()
  if (error) throw new Error(error.message)
  return (data?.name as string | null)?.trim() || null
}

/** Lista liviana de clientes del CRM (id y nombre) para el selector del timer. */
export async function getAureliaClientOptions(): Promise<AureliaClientOption[]> {
  if (AURELIA_SUPABASE_PAUSED) return []
  const crm = createCrmClient()
  const options: AureliaClientOption[] = []
  for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
    const { data, error } = await crm.from('clients').select('id,name,email').order('id').range(from, from + PAGE_SIZE - 1)
    if (error) throw new Error(error.message)
    for (const row of (data ?? []) as Array<{ id: string; name: string | null; email: string | null }>) {
      options.push({ id: row.id, label: row.name?.trim() || row.email || 'Sin nombre', email: row.email })
    }
    if ((data ?? []).length < PAGE_SIZE) break
  }
  return options.sort((a, b) => a.label.localeCompare(b.label, 'es'))
}
