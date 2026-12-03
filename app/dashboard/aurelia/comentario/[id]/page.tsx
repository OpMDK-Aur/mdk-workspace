import { notFound, redirect } from 'next/navigation'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { OBSERVATIONS_TABLE } from '@/lib/aurelia/followup'
import { createClient as createAdminClient } from '@/lib/supabase/admin'

/** Destino de las notificaciones de menciones: lleva a la ficha del cliente del comentario. */
export default async function AureliaCommentRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await getAureliaViewer()
  if (!viewer) redirect('/auth/login')
  if (!viewer.canAccess || !/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const { data } = await createAdminClient().from(OBSERVATIONS_TABLE).select('aurelia_client_id').eq('id', id).maybeSingle()
  if (!data?.aurelia_client_id) redirect('/dashboard/aurelia/clientes')
  redirect(`/dashboard/aurelia/clientes/${encodeURIComponent(String(data.aurelia_client_id))}`)
}
