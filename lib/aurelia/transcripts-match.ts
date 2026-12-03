import { matchClientByTitle } from '../google-calendar/meetings'

export type MatchableClient = { id: string; label: string; email: string | null }
export type ClientMatch = { clientId: string; clientName: string; by: 'nombre' | 'email' }

/** Cuánto del documento se revisa buscando emails: los invitados figuran al principio. */
const EMAIL_SCAN_CHARS = 8000

/** Busca el cliente por su nombre dentro del título de la reunión (el más largo gana). */
export function matchByTitle(title: string, clients: MatchableClient[]): ClientMatch | null {
  const refs = clients.filter((client) => !client.label.includes('@')).map((client) => ({ id: client.id, nombre_del_negocio: client.label }))
  const match = matchClientByTitle(title, refs)
  return match ? { clientId: match.id, clientName: match.nombre_del_negocio ?? '', by: 'nombre' } : null
}

/**
 * Busca el email de algún cliente dentro del documento. Si aparecen emails de
 * más de un cliente es ambiguo y no se asigna.
 */
export function matchByEmail(text: string, clients: MatchableClient[]): ClientMatch | null {
  const haystack = text.slice(0, EMAIL_SCAN_CHARS).toLowerCase()
  const found = new Map<string, MatchableClient>()
  for (const client of clients) {
    const email = client.email?.trim().toLowerCase()
    if (!email || email.length < 6 || !email.includes('@')) continue
    if (haystack.includes(email)) found.set(client.id, client)
    if (found.size > 1) return null
  }
  const [client] = found.values()
  return client ? { clientId: client.id, clientName: client.label, by: 'email' } : null
}
