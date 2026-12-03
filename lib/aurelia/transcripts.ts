import 'server-only'
import { createClient as createAdminClient } from '@/lib/supabase/admin'
import { getUserGoogleDocsAccessToken } from '@/lib/google-tokens'
import { DriveAuthError, exportDocText, getDocMetadata, listTranscriptDocs, type DriveTranscriptFile } from '@/lib/transcripts/google-drive'
import { parseTranscriptDocName } from '@/lib/transcripts/parse'
import { TRANSCRIPTS_TABLE as MDK_TRANSCRIPTS_TABLE } from '@/lib/transcripts/service'
import { getAureliaClientOptions } from './crm-clients'
import { isMissingTable } from './followup-shared'
import { matchByEmail, matchByTitle } from './transcripts-match'
import { TRANSCRIPTS_MIGRATION_MESSAGE, type AureliaTranscript, type AureliaTranscriptSync, type AureliaTranscriptsData, type UnmatchedMeeting } from './transcripts-shared'

export const AURELIA_TRANSCRIPTS_TABLE = 'aurelia_transcripciones'

/** Tope de documentos sin nombre reconocible que se abren por sincronización para buscar emails. */
const MAX_EMAIL_SCANS = 20
const LIST_LIMIT = 100
const NOT_CONNECTED = 'Conectá Google Docs en Conectores para traer las minutas de tu Drive.'

type Admin = ReturnType<typeof createAdminClient>
type Row = Record<string, unknown>

const toTranscript = (row: Row, names: Map<string, string>): AureliaTranscript => ({
  id: String(row.id),
  clientId: String(row.aurelia_client_id),
  title: String(row.titulo),
  meetingDate: (row.fecha_reunion as string | null) ?? null,
  docUrl: (row.google_doc_url as string | null) ?? null,
  link: row.vinculo === 'manual' ? 'manual' : 'automatico',
  uploadedBy: row.subido_por ? names.get(String(row.subido_por)) ?? null : null,
  createdAt: String(row.created_at),
})

async function collaboratorNames(admin: Admin, ids: string[]) {
  if (ids.length === 0) return new Map<string, string>()
  const { data } = await admin.from('colaboradores').select('id,nombre,apellido').in('id', ids)
  return new Map((data ?? []).map((row) => [String(row.id), [row.nombre, row.apellido].filter(Boolean).join(' ') || 'Equipo']))
}

/** Minutas de un cliente, sin el texto (se pide aparte al abrir una). */
export async function listClientTranscripts(clientId: string): Promise<AureliaTranscriptsData> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from(AURELIA_TRANSCRIPTS_TABLE)
    .select('id,aurelia_client_id,titulo,fecha_reunion,google_doc_url,vinculo,subido_por,created_at')
    .eq('aurelia_client_id', clientId)
    .order('fecha_reunion', { ascending: false, nullsFirst: false })
    .limit(LIST_LIMIT)
  if (error) return { available: false, message: isMissingTable(error) ? TRANSCRIPTS_MIGRATION_MESSAGE : error.message }
  const rows = (data ?? []) as Row[]
  const names = await collaboratorNames(admin, [...new Set(rows.map((row) => row.subido_por).filter(Boolean).map(String))])
  return { available: true, transcripts: rows.map((row) => toTranscript(row, names)) }
}

export async function getTranscriptContent(id: string) {
  const { data, error } = await createAdminClient().from(AURELIA_TRANSCRIPTS_TABLE).select('contenido').eq('id', id).maybeSingle()
  if (error) throw new Error(isMissingTable(error) ? TRANSCRIPTS_MIGRATION_MESSAGE : error.message)
  return (data?.contenido as string | undefined) ?? null
}

async function insertTranscript(admin: Admin, input: { clientId: string; clientName: string; file: DriveTranscriptFile; title: string; meetingDate: string | null; content: string; link: 'automatico' | 'manual'; userId: string }) {
  const { error } = await admin.from(AURELIA_TRANSCRIPTS_TABLE).insert({
    aurelia_client_id: input.clientId,
    aurelia_client_name: input.clientName.slice(0, 200),
    titulo: input.title.slice(0, 300),
    fecha_reunion: input.meetingDate,
    contenido: input.content,
    google_doc_id: input.file.id,
    google_doc_url: input.file.webViewLink,
    vinculo: input.link,
    subido_por: input.userId,
  })
  if (error?.code === '23505') return false
  if (error) throw error
  return true
}

/**
 * Trae del Drive de la persona las transcripciones y notas de Gemini de los
 * últimos `sinceDays` días y las carga en el cliente de Aurelia que
 * corresponda (por nombre en el título o por el email del cliente en el
 * documento). Las que no se reconocen vuelven en `unmatched`.
 */
export async function syncAureliaTranscripts(userId: string, options: { sinceDays: number; admin?: Admin }): Promise<AureliaTranscriptSync> {
  const admin = options.admin ?? createAdminClient()
  const accessToken = await getUserGoogleDocsAccessToken(userId)
  if (!accessToken) return { status: 'needs_connection', message: NOT_CONNECTED }

  try {
    const files = await listTranscriptDocs(accessToken, new Date(Date.now() - options.sinceDays * 86_400_000))
    if (files.length === 0) return { status: 'ok', created: 0, unmatched: [] }

    const ids = files.map((file) => file.id)
    const [known, mdk] = await Promise.all([
      admin.from(AURELIA_TRANSCRIPTS_TABLE).select('google_doc_id').in('google_doc_id', ids),
      admin.from(MDK_TRANSCRIPTS_TABLE).select('google_doc_id').in('google_doc_id', ids),
    ])
    if (known.error) return { status: 'unavailable', message: isMissingTable(known.error) ? TRANSCRIPTS_MIGRATION_MESSAGE : known.error.message }
    const knownIds = new Set((known.data ?? []).map((row) => String(row.google_doc_id)))
    // Las reuniones ya cargadas en un cliente de MDK no son de Aurelia: no se proponen para vincular.
    const mdkIds = new Set((mdk.data ?? []).map((row) => String(row.google_doc_id)))
    const pending = files.filter((file) => !knownIds.has(file.id) && !mdkIds.has(file.id))
    if (pending.length === 0) return { status: 'ok', created: 0, unmatched: [] }

    const clients = await getAureliaClientOptions()
    let created = 0
    let emailScans = 0
    const unmatched: UnmatchedMeeting[] = []

    for (const file of pending) {
      const { meetingTitle, meetingDate } = parseTranscriptDocName(file.name)
      const date = meetingDate ?? file.createdTime
      let match = matchByTitle(meetingTitle, clients)
      let content: string | null = null
      if (!match && emailScans < MAX_EMAIL_SCANS) {
        emailScans += 1
        content = await exportDocText(accessToken, file.id)
        match = content ? matchByEmail(content, clients) : null
      }
      if (!match) {
        unmatched.push({ docId: file.id, title: meetingTitle, meetingDate: date, url: file.webViewLink })
        continue
      }
      content ??= await exportDocText(accessToken, file.id)
      if (!content) continue
      if (await insertTranscript(admin, { clientId: match.clientId, clientName: match.clientName, file, title: meetingTitle, meetingDate: date, content, link: 'automatico', userId })) created += 1
    }
    return { status: 'ok', created, unmatched }
  } catch (error) {
    if (error instanceof DriveAuthError) return { status: 'needs_connection', message: NOT_CONNECTED }
    throw error
  }
}

/** Vincula a mano un documento del Drive de la persona a un cliente de Aurelia. */
export async function linkAureliaTranscript(userId: string, input: { docId: string; clientId: string; clientName: string }) {
  const accessToken = await getUserGoogleDocsAccessToken(userId)
  if (!accessToken) throw new Error(NOT_CONNECTED)
  const file = await getDocMetadata(accessToken, input.docId)
  if (!file) throw new Error('No se encontró el documento en tu Drive.')
  const content = await exportDocText(accessToken, file.id)
  if (!content) throw new Error('El documento está vacío.')
  const { meetingTitle, meetingDate } = parseTranscriptDocName(file.name)
  const admin = createAdminClient()
  const created = await insertTranscript(admin, { clientId: input.clientId, clientName: input.clientName, file, title: meetingTitle, meetingDate: meetingDate ?? file.createdTime, content, link: 'manual', userId })
  if (!created) throw new Error('Esa minuta ya estaba cargada en este cliente.')
}

export async function deleteAureliaTranscript(id: string) {
  const { error } = await createAdminClient().from(AURELIA_TRANSCRIPTS_TABLE).delete().eq('id', id)
  if (error) throw new Error(error.message)
}
