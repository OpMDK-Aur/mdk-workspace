import { NextResponse } from 'next/server'
import { createClient as createAdminClient } from '@/lib/supabase/admin'
import { listUsersWithDocs, syncUserTranscripts } from '@/lib/transcripts/service'
import { syncAureliaTranscripts } from '@/lib/aurelia/transcripts'
import { getAureliaClientOptions } from '@/lib/aurelia/crm-clients'
import { AURELIA_SUPABASE_PAUSED } from '@/lib/aurelia/supabase-pause'

export const runtime = 'nodejs'
export const maxDuration = 300

const TIME_BUDGET_MS = 270_000

/**
 * Una vez por día trae las transcripciones nuevas de todas las personas que
 * conectaron Google Docs y las carga como comentario en su cliente. Es diario
 * porque los proyectos en plan Hobby rechazan crons más frecuentes; durante el
 * día la pestaña Transcripciones sincroniza sola al abrirla.
 */
export async function GET(request: Request) {
  const auth = request.headers.get('authorization')
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const startedAt = Date.now()
  const admin = createAdminClient()
  const users = await listUsersWithDocs(admin)
  const summary = { users: users.length, processed: 0, created: 0, unmatched: 0, aureliaCreated: 0, failed: 0 }

  // Los clientes del CRM se cargan una sola vez por corrida, y solo si algún Drive tiene documentos nuevos.
  let aureliaClients: ReturnType<typeof getAureliaClientOptions> | undefined

  for (const userId of users) {
    if (Date.now() - startedAt > TIME_BUDGET_MS) break
    try {
      const result = await syncUserTranscripts(userId, { sinceDays: 2, admin })
      summary.created += result.created.length
      summary.unmatched += result.unmatched.length
    } catch (error) {
      summary.failed += 1
      console.error('[cron/transcripts] Falló la sincronización de un usuario:', error instanceof Error ? error.message : error)
    }
    // Después de MDK, así las reuniones ya asignadas a un cliente de MDK no se cargan en Aurelia.
    if (!AURELIA_SUPABASE_PAUSED) {
      try {
        const aurelia = await syncAureliaTranscripts(userId, { sinceDays: 2, admin, getClients: () => (aureliaClients ??= getAureliaClientOptions()) })
        if (aurelia.status === 'ok') summary.aureliaCreated += aurelia.created
      } catch (error) {
        summary.failed += 1
        console.error('[cron/transcripts] Falló la sincronización de Aurelia de un usuario:', error instanceof Error ? error.message : error)
      }
    }
    summary.processed += 1
  }
  return NextResponse.json(summary)
}
