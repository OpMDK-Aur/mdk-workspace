import 'server-only'
import { createClient as createAdminClient } from '@/lib/supabase/admin'
import { getUserGoogleDocsAccessToken } from '@/lib/google-tokens'
import { DriveAuthError, exportDocText, getDocMetadata, listRecentDocs, searchDocsByName, type DriveTranscriptFile } from '@/lib/transcripts/google-drive'
import { isTranscriptDocName, parseTranscriptDocName } from '@/lib/transcripts/parse'
import { TRANSCRIPTS_TABLE as MDK_TRANSCRIPTS_TABLE } from '@/lib/transcripts/service'
import { getAureliaClientOptions } from './crm-clients'
import { isMissingTable } from './followup-shared'
import { createClientMatcher, driveSearchTerms, matchByEmail, matchDocName, type MatchableClient } from './transcripts-match'
import { postMeetingSummaries, postMeetingSummary, type MeetingForSummary } from './transcript-summary'
import { TRANSCRIPTS_MIGRATION_MESSAGE, type AureliaTranscript, type AureliaTranscriptSync, type AureliaTranscriptsData, type UnmatchedMeeting } from './transcripts-shared'

export const AURELIA_TRANSCRIPTS_TABLE = 'aurelia_transcripciones'

/** Tope de transcripciones sin nombre reconocible que se abren por sincronización para buscar emails. */
const MAX_EMAIL_SCANS = 20
/** Tope de documentos nuevos que se exportan por sincronización de un cliente (el resto entra en la siguiente). */
const MAX_CLIENT_IMPORTS = 15
const LIST_LIMIT = 100
const NOT_CONNECTED = 'Conectá Google Docs en Conectores para traer las minutas de tu Drive.'
/** Marca de una minuta desvinculada a mano: queda registrada para no volver a cargarla sola. */
const DISCARDED = 'descartado'
const DISCARD_MIGRATION_MESSAGE = 'Falta actualizar la tabla de minutas para poder desvincular (scripts/aurelia-transcripciones.sql).'

type Admin = ReturnType<typeof createAdminClient>
type Row = Record<string, unknown>
type DbError = { code?: string; message: string }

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

const unavailable = (error: DbError): AureliaTranscriptSync => ({ status: 'unavailable', message: isMissingTable(error) ? TRANSCRIPTS_MIGRATION_MESSAGE : error.message })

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
    .neq('vinculo', DISCARDED)
    .order('fecha_reunion', { ascending: false, nullsFirst: false })
    .limit(LIST_LIMIT)
  if (error) return { available: false, message: isMissingTable(error) ? TRANSCRIPTS_MIGRATION_MESSAGE : error.message }
  const rows = (data ?? []) as Row[]
  const names = await collaboratorNames(admin, [...new Set(rows.map((row) => row.subido_por).filter(Boolean).map(String))])
  return { available: true, transcripts: rows.map((row) => toTranscript(row, names)) }
}

export async function getTranscriptContent(id: string) {
  const { data, error } = await createAdminClient().from(AURELIA_TRANSCRIPTS_TABLE).select('contenido').eq('id', id).neq('vinculo', DISCARDED).maybeSingle()
  if (error) throw new Error(isMissingTable(error) ? TRANSCRIPTS_MIGRATION_MESSAGE : error.message)
  return (data?.contenido as string | undefined) ?? null
}

type InsertInput = { clientId: string; clientName: string; file: DriveTranscriptFile; content: string; link: 'automatico' | 'manual'; userId: string }

const rowFor = (input: InsertInput) => {
  const { meetingTitle, meetingDate } = parseTranscriptDocName(input.file.name)
  return {
    aurelia_client_id: input.clientId,
    aurelia_client_name: input.clientName.slice(0, 200),
    titulo: meetingTitle.slice(0, 300),
    fecha_reunion: meetingDate ?? input.file.createdTime,
    contenido: input.content,
    google_doc_id: input.file.id,
    google_doc_url: input.file.webViewLink,
    vinculo: input.link,
    subido_por: input.userId,
  }
}

const toMeeting = (input: InsertInput): MeetingForSummary => {
  const row = rowFor(input)
  return { clientId: input.clientId, clientName: input.clientName, title: row.titulo, meetingDate: row.fecha_reunion, content: input.content, docUrl: input.file.webViewLink, userId: input.userId }
}

async function insertTranscript(admin: Admin, input: InsertInput) {
  const { error } = await admin.from(AURELIA_TRANSCRIPTS_TABLE).insert(rowFor(input))
  if (error?.code === '23505') return false
  if (error) throw error
  return true
}

/** IDs de documentos ya registrados (en cualquier cliente de Aurelia y en MDK). */
async function knownDocs(admin: Admin, ids: string[]) {
  if (ids.length === 0) return { error: null, aurelia: new Map<string, Set<string>>(), mdk: new Set<string>() }
  const [aurelia, mdk] = await Promise.all([
    admin.from(AURELIA_TRANSCRIPTS_TABLE).select('google_doc_id,aurelia_client_id').in('google_doc_id', ids),
    admin.from(MDK_TRANSCRIPTS_TABLE).select('google_doc_id').in('google_doc_id', ids),
  ])
  const byDoc = new Map<string, Set<string>>()
  for (const row of aurelia.data ?? []) {
    const doc = String(row.google_doc_id)
    byDoc.set(doc, (byDoc.get(doc) ?? new Set()).add(String(row.aurelia_client_id)))
  }
  return { error: aurelia.error as DbError | null, aurelia: byDoc, mdk: new Set((mdk.data ?? []).map((row) => String(row.google_doc_id))) }
}

const toUnmatched = (file: DriveTranscriptFile): UnmatchedMeeting => {
  const { meetingTitle, meetingDate } = parseTranscriptDocName(file.name)
  return { docId: file.id, title: meetingTitle, meetingDate: meetingDate ?? file.createdTime, url: file.webViewLink }
}

/**
 * Busca en el Drive de la persona todos los documentos con el nombre del
 * cliente (o parecido). Los que coinciden se cargan solos; los parecidos se
 * devuelven en `unmatched` para vincularlos a mano.
 */
export async function syncClientTranscripts(userId: string, client: { id: string; name: string }): Promise<AureliaTranscriptSync> {
  const accessToken = await getUserGoogleDocsAccessToken(userId)
  if (!accessToken) return { status: 'needs_connection', message: NOT_CONNECTED }
  const terms = driveSearchTerms(client.name)
  if (terms.length === 0) return { status: 'ok', created: 0, unmatched: [] }

  try {
    const admin = createAdminClient()
    const files = await searchDocsByName(accessToken, terms)
    const known = await knownDocs(admin, files.map((file) => file.id))
    if (known.error) return unavailable(known.error)

    let created = 0
    const unmatched: UnmatchedMeeting[] = []
    const summaries: MeetingForSummary[] = []
    for (const file of files) {
      // Ya está en este cliente (o se desvinculó de él), o ya se asignó a otro cliente de Aurelia.
      if (known.aurelia.has(file.id)) continue
      const match = matchDocName(parseTranscriptDocName(file.name).meetingTitle, client.name)
      if (match === 'parecido') unmatched.push(toUnmatched(file))
      if (match !== 'coincide' || created >= MAX_CLIENT_IMPORTS) continue
      const content = await exportDocText(accessToken, file.id)
      const input: InsertInput = { clientId: client.id, clientName: client.name, file, content: content ?? '', link: 'automatico', userId }
      if (content && (await insertTranscript(admin, input))) {
        created += 1
        summaries.push(toMeeting(input))
      }
    }
    await postMeetingSummaries(summaries)
    return { status: 'ok', created, unmatched }
  } catch (error) {
    if (error instanceof DriveAuthError) return { status: 'needs_connection', message: NOT_CONNECTED }
    throw error
  }
}

/**
 * Sincronización diaria: revisa los documentos del Drive de la persona
 * modificados en los últimos `sinceDays` días y carga cada uno en el cliente
 * cuyo nombre aparece en el título. Las transcripciones de Meet/Gemini sin
 * nombre reconocible se asignan por el email del cliente dentro del texto.
 */
export async function syncAureliaTranscripts(userId: string, options: { sinceDays: number; admin?: Admin; getClients?: () => Promise<MatchableClient[]> }): Promise<AureliaTranscriptSync> {
  const admin = options.admin ?? createAdminClient()
  const accessToken = await getUserGoogleDocsAccessToken(userId)
  if (!accessToken) return { status: 'needs_connection', message: NOT_CONNECTED }

  try {
    const files = await listRecentDocs(accessToken, new Date(Date.now() - options.sinceDays * 86_400_000))
    if (files.length === 0) return { status: 'ok', created: 0, unmatched: [] }

    const known = await knownDocs(admin, files.map((file) => file.id))
    if (known.error) return unavailable(known.error)
    // Las reuniones ya cargadas en un cliente de MDK no son de Aurelia.
    const pending = files.filter((file) => !known.aurelia.has(file.id) && !known.mdk.has(file.id))
    if (pending.length === 0) return { status: 'ok', created: 0, unmatched: [] }

    const clients = await (options.getClients ?? getAureliaClientOptions)()
    const matchName = createClientMatcher(clients)
    let created = 0
    let emailScans = 0
    const unmatched: UnmatchedMeeting[] = []
    const summaries: MeetingForSummary[] = []

    for (const file of pending) {
      let match = matchName(parseTranscriptDocName(file.name).meetingTitle)
      let content: string | null = null
      const isMeeting = isTranscriptDocName(file.name)
      if (!match && isMeeting && emailScans < MAX_EMAIL_SCANS) {
        emailScans += 1
        content = await exportDocText(accessToken, file.id)
        match = content ? matchByEmail(content, clients) : null
      }
      if (!match) {
        if (isMeeting) unmatched.push(toUnmatched(file))
        continue
      }
      content ??= await exportDocText(accessToken, file.id)
      const input: InsertInput = { clientId: match.clientId, clientName: match.clientName, file, content: content ?? '', link: 'automatico', userId }
      if (content && (await insertTranscript(admin, input))) {
        created += 1
        summaries.push(toMeeting(input))
      }
    }
    await postMeetingSummaries(summaries)
    return { status: 'ok', created, unmatched }
  } catch (error) {
    if (error instanceof DriveAuthError) return { status: 'needs_connection', message: NOT_CONNECTED }
    throw error
  }
}

/** Vincula a mano un documento del Drive de la persona a un cliente de Aurelia (también uno desvinculado antes). */
export async function linkAureliaTranscript(userId: string, input: { docId: string; clientId: string; clientName: string }) {
  const accessToken = await getUserGoogleDocsAccessToken(userId)
  if (!accessToken) throw new Error(NOT_CONNECTED)
  const file = await getDocMetadata(accessToken, input.docId)
  if (!file) throw new Error('No se encontró el documento en tu Drive.')
  const content = await exportDocText(accessToken, file.id)
  if (!content) throw new Error('El documento está vacío.')
  const admin = createAdminClient()
  const payload: InsertInput = { clientId: input.clientId, clientName: input.clientName, file, content, link: 'manual', userId }
  if (await insertTranscript(admin, payload)) {
    await postMeetingSummary(toMeeting(payload))
    return
  }
  // Volver a vincular una minuta desvinculada no repite el resumen: ya se había publicado.

  const { data, error } = await admin
    .from(AURELIA_TRANSCRIPTS_TABLE)
    .update(rowFor(payload))
    .eq('aurelia_client_id', input.clientId)
    .eq('google_doc_id', file.id)
    .eq('vinculo', DISCARDED)
    .select('id')
  if (error) throw new Error(error.message)
  if (!data?.length) throw new Error('Esa minuta ya estaba cargada en este cliente.')
}

/**
 * Desvincula una minuta mal asignada. No se borra: queda marcada para que la
 * búsqueda automática no la vuelva a cargar en este cliente. El documento sigue en Drive.
 */
export async function discardAureliaTranscript(id: string) {
  const { error } = await createAdminClient().from(AURELIA_TRANSCRIPTS_TABLE).update({ vinculo: DISCARDED, contenido: '' }).eq('id', id)
  if (error?.code === '23514') throw new Error(DISCARD_MIGRATION_MESSAGE)
  if (error) throw new Error(error.message)
}
