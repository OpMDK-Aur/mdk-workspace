import 'server-only'
import { generateText } from 'ai'
import { createClient as createAdminClient } from '@/lib/supabase/admin'
import { transcriptExcerpt } from '@/lib/transcripts/parse'
import { MAX_COMMENT_CHARS } from './comment-format'
import { OBSERVATIONS_TABLE } from './followup'

/** Hasta dónde se lee la minuta para resumir: alcanza para una reunión larga y acota el costo. */
const MAX_INPUT_CHARS = 60_000

const SYSTEM = [
  'Sos parte del equipo de Customer Success de Aurelia y resumís reuniones con clientes para dejarlas registradas en su ficha.',
  'Escribís en español rioplatense, claro y concreto, sin inventar nada que no esté en la minuta.',
  'Usá este formato markdown, sin títulos con #:',
  '**Temas tratados**',
  '- un punto por tema, breve',
  '**Acuerdos y próximos pasos**',
  '- responsable y acción, si se mencionan',
  '**Alertas**',
  '- dudas, quejas o riesgos de baja; omití esta sección si no hay ninguno',
  'Máximo 12 viñetas en total.',
].join('\n')

async function summarize(title: string, content: string) {
  try {
    const { text } = await generateText({
      model: 'openai/gpt-5-mini',
      system: SYSTEM,
      prompt: `Reunión: ${title}\n\nMinuta / transcripción:\n${content.slice(0, MAX_INPUT_CHARS)}`,
      abortSignal: AbortSignal.timeout(45_000),
    })
    return text.trim() || null
  } catch (error) {
    console.error('[aurelia/transcripts] No se pudo resumir la reunión:', error instanceof Error ? error.message : error)
    return null
  }
}

const dateInArgentina = (iso: string | null) => {
  const date = iso ? new Date(iso) : new Date()
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(Number.isNaN(date.getTime()) ? new Date() : date)
}

const formatMeeting = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso)) : null

export type MeetingForSummary = { clientId: string; clientName: string; title: string; meetingDate: string | null; content: string; docUrl: string | null; userId: string }

/**
 * Deja en los comentarios del cliente un resumen de lo conversado. Si la IA no
 * responde, usa el comienzo de la minuta para que igual quede registrada.
 */
export async function postMeetingSummary(meeting: MeetingForSummary) {
  const summary = (await summarize(meeting.title, meeting.content)) ?? transcriptExcerpt(meeting.content)
  const when = formatMeeting(meeting.meetingDate)
  const comentario = [
    `**Resumen de reunión:** ${meeting.title}${when ? ` · ${when}` : ''}`,
    summary,
    meeting.docUrl ? `[Ver minuta completa](${meeting.docUrl})` : 'La minuta completa está en la sección Minutas de reuniones.',
  ].join('\n\n').slice(0, MAX_COMMENT_CHARS)

  const { error } = await createAdminClient().from(OBSERVATIONS_TABLE).insert({
    aurelia_client_id: meeting.clientId,
    aurelia_client_name: meeting.clientName.slice(0, 200) || null,
    fecha: dateInArgentina(meeting.meetingDate),
    comentario,
    autor_id: meeting.userId,
  })
  if (error) console.error('[aurelia/transcripts] No se pudo guardar el resumen:', error.message)
}

/** Resume varias reuniones en paralelo sin frenar la sincronización por una que falle. */
export async function postMeetingSummaries(meetings: MeetingForSummary[]) {
  await Promise.allSettled(meetings.map(postMeetingSummary))
}
