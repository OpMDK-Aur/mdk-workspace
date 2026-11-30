import { NextResponse, type NextRequest } from 'next/server'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { packUuid, supportConversationUrl } from '@/lib/aurelia/crm-links'
import { createCrmClient } from '@/lib/supabase/crm'

export const dynamic = 'force-dynamic'

/**
 * Conversación de soporte más reciente del contacto (cuenta AURELIA) que el
 * onboarding asoció al cliente. Una consulta por clic, filtrada por contact_id.
 */
export async function GET(request: NextRequest) {
  const viewer = await getAureliaViewer()
  if (!viewer) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!viewer.canAccess) return NextResponse.json({ error: 'Sin acceso a Aurelia' }, { status: 403 })

  const contactId = request.nextUrl.searchParams.get('contactId') ?? ''
  if (!packUuid(contactId)) return NextResponse.json({ error: 'Contacto inválido' }, { status: 400 })

  try {
    const { data, error } = await createCrmClient()
      .from('conversations')
      .select('id,client_id')
      .eq('contact_id', contactId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) throw new Error(error.message)
    const url = data ? supportConversationUrl(String(data.client_id), String(data.id)) : null
    if (!url) return NextResponse.json({ error: 'El contacto no tiene conversaciones en la cuenta de Aurelia.' }, { status: 404 })
    return NextResponse.json({ url }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[Aurelia] Error buscando la conversación de soporte:', error)
    return NextResponse.json({ error: 'No se pudo buscar la conversación de soporte.' }, { status: 502 })
  }
}
