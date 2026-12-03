import 'server-only'
import { createClient as createAdminClient } from '@/lib/supabase/admin'
import { extractMentions, plainText } from './comment-format'
import { getTeam } from './followup'

/** Referencia de las notificaciones de menciones en comentarios de clientes de Aurelia. */
export const AURELIA_COMMENT_REFERENCE = 'comentario_aurelia'

/**
 * Avisa a las personas mencionadas con `@Nombre`. `previous` es el texto antes
 * de editar: solo se avisa a quienes se agregaron en esta edición.
 */
export async function notifyMentions(input: { observationId: string; authorId: string; clientName: string | null; text: string; previous?: string }) {
  try {
    const team = await getTeam()
    const before = new Set(input.previous ? extractMentions(input.previous, team, input.authorId) : [])
    const mentioned = extractMentions(input.text, team, input.authorId).filter((id) => !before.has(id))
    if (mentioned.length === 0) return

    const author = team.find((member) => member.id === input.authorId)?.name ?? 'Alguien'
    const summary = plainText(input.text)
    const { error } = await createAdminClient().from('notificaciones').insert(
      mentioned.map((colaboradorId) => ({
        colaborador_id: colaboradorId,
        tipo: 'mencion',
        titulo: `${author} te mencionó en ${input.clientName ? `el cliente ${input.clientName}` : 'un cliente de Aurelia'}`,
        descripcion: summary.length > 140 ? `${summary.slice(0, 140)}…` : summary,
        referencia_id: input.observationId,
        referencia_tipo: AURELIA_COMMENT_REFERENCE,
        leida: false,
      })),
    )
    if (error) console.error('[aurelia/comments] No se pudieron crear las notificaciones:', error.message)
  } catch (error) {
    console.error('[aurelia/comments] Error al avisar menciones:', error instanceof Error ? error.message : error)
  }
}
