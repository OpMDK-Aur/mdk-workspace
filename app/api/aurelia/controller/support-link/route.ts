import { NextResponse, type NextRequest } from 'next/server'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { nameContainsPattern, packUuid, supportConversationUrl } from '@/lib/aurelia/crm-links'
import { ONBOARDING_PIPELINE_ID } from '@/lib/aurelia/onboarding-shared'
import { createCrmClient } from '@/lib/supabase/crm'
import { AURELIA_SUPABASE_PAUSED, PAUSED_MESSAGE } from '@/lib/aurelia/supabase-pause'

export const dynamic = 'force-dynamic'

const MAX_CANDIDATES = 5

type Crm = ReturnType<typeof createCrmClient>

// La cuenta AURELIA es la dueña del pipeline de onboarding; se resuelve una vez por proceso.
let aureliaAccountId: Promise<string> | null = null

function getAureliaAccountId(crm: Crm) {
  aureliaAccountId ??= (async () => {
    const { data, error } = await crm.from('pipelines').select('client_id').eq('id', ONBOARDING_PIPELINE_ID).maybeSingle()
    if (error) throw new Error(`pipelines: ${error.message}`)
    if (!data?.client_id) throw new Error('No se encontró la cuenta AURELIA.')
    return String(data.client_id)
  })().catch((error) => {
    aureliaAccountId = null
    throw error
  })
  return aureliaAccountId
}

/**
 * Conversación de soporte más reciente del cliente dentro de la cuenta AURELIA.
 * Usa el contacto que asoció el onboarding y, si no hay, busca contactos de esa
 * cuenta cuyo nombre contenga el del cliente (máx. 5). Solo se ejecuta por clic.
 */
export async function GET(request: NextRequest) {
  if (AURELIA_SUPABASE_PAUSED) return NextResponse.json({ error: PAUSED_MESSAGE }, { status: 503 })
  const viewer = await getAureliaViewer()
  if (!viewer) return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  if (!viewer.canAccess) return NextResponse.json({ error: 'Sin acceso a Aurelia' }, { status: 403 })

  const params = request.nextUrl.searchParams
  const contactId = params.get('contactId')
  const pattern = nameContainsPattern(params.get('name'))
  if (contactId && !packUuid(contactId)) return NextResponse.json({ error: 'Contacto inválido' }, { status: 400 })
  if (!contactId && !pattern) return NextResponse.json({ error: 'El nombre del cliente es demasiado corto para buscarlo.' }, { status: 400 })

  try {
    const crm = createCrmClient()
    let contactIds = contactId ? [contactId] : []
    let matchedName: string | null = null

    if (!contactIds.length && pattern) {
      const accountId = await getAureliaAccountId(crm)
      const { data, error } = await crm.from('contacts').select('id,name').eq('client_id', accountId).ilike('name', pattern).limit(MAX_CANDIDATES)
      if (error) throw new Error(`contacts: ${error.message}`)
      contactIds = (data ?? []).map((row) => String(row.id))
      matchedName = data?.length === 1 ? String(data[0].name ?? '') || null : null
    }
    if (!contactIds.length) return NextResponse.json({ error: 'No encontré un contacto con ese nombre en la cuenta de Aurelia.' }, { status: 404 })

    const { data, error } = await crm
      .from('conversations')
      .select('id,client_id,contact_id')
      .in('contact_id', contactIds)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) throw new Error(`conversations: ${error.message}`)
    // El CRM abre el chat por contacto: /c/<cuenta>/conversations/<id corto del contacto>.
    const url = data
      ? supportConversationUrl(String(data.client_id), String(data.contact_id))
      : supportConversationUrl(await getAureliaAccountId(crm), contactIds[0])
    if (!url) return NextResponse.json({ error: 'El contacto no tiene conversaciones en la cuenta de Aurelia.' }, { status: 404 })

    return NextResponse.json({ url, matchedName, candidates: contactIds.length }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[Aurelia] Error buscando la conversación de soporte:', error)
    return NextResponse.json({ error: 'No se pudo buscar la conversación de soporte.' }, { status: 502 })
  }
}
