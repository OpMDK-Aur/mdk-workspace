export type MatchableClient = { id: string; label: string; email: string | null }
export type ClientMatch = { clientId: string; clientName: string; by: 'nombre' | 'email' }
export type NameMatch = 'coincide' | 'parecido' | null

/** Cuánto del documento se revisa buscando emails: los invitados figuran al principio. */
const EMAIL_SCAN_CHARS = 8000

/** Palabras que no identifican a nadie: no cuentan al comparar nombres. */
const STOPWORDS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'con', 'para', 'por', 'sa', 'srl', 'sas', 'sl', 'inc', 'llc', 'ltd', 'cia', 'the', 'and', 'of'])

export const normalizeText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Palabras significativas de un nombre, sin tildes ni mayúsculas. */
export const nameTokens = (value: string) => [...new Set(normalizeText(value).split(' ').filter((token) => token.length >= 2 && !STOPWORDS.has(token)))]

function editDistanceAtMostOne(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1
      j += 1
      continue
    }
    edits += 1
    if (edits > 1) return false
    if (a.length > b.length) i += 1
    else if (b.length > a.length) j += 1
    else {
      i += 1
      j += 1
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

/** Misma palabra con un error de tipeo o un plural ("dental" ~ "dentales", "aurelia" ~ "aurelai"). */
function similarToken(a: string, b: string) {
  if (a === b) return true
  if (a.length < 5 || b.length < 5) return false
  if (editDistanceAtMostOne(a, b)) return true
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  return long.length - short.length <= 2 && long.startsWith(short)
}

/** Con 3 o más palabras alcanza con que falte una; con menos tienen que estar todas. */
const requiredMatches = (total: number) => (total >= 3 ? total - 1 : total)

function scoreTokens(clientTokens: string[], docTokens: string[]) {
  return clientTokens.filter((token) => docTokens.some((docToken) => similarToken(token, docToken))).length
}

function classify(matched: number, total: number): NameMatch {
  if (total === 0 || matched === 0) return null
  if (matched >= requiredMatches(total)) return 'coincide'
  return total >= 2 && matched / total >= 0.5 ? 'parecido' : null
}

/** Un nombre de una sola palabra corta ("Sol", "Bar") aparece en cualquier lado: no se usa. */
const usableTokens = (label: string) => {
  if (label.includes('@')) return []
  const tokens = nameTokens(label)
  return tokens.length === 1 && tokens[0].length < 4 ? [] : tokens
}

/**
 * Si el nombre del documento corresponde al cliente: `coincide` se carga solo,
 * `parecido` se ofrece para vincular a mano.
 */
export function matchDocName(docName: string, clientName: string): NameMatch {
  const tokens = usableTokens(clientName)
  return classify(scoreTokens(tokens, nameTokens(docName)), tokens.length)
}

/**
 * Términos para buscar en Drive los documentos de un cliente: el nombre
 * completo (con y sin tildes) y sus palabras más distintivas. El filtro fino se
 * hace después con `matchDocName`.
 */
export function driveSearchTerms(clientName: string, maxTerms = 6) {
  const full = clientName.trim().replace(/\s+/g, ' ')
  const tokens = usableTokens(full).filter((token) => token.length >= 4).sort((a, b) => b.length - a.length)
  const plain = full.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return [...new Set([full, plain, ...tokens].filter((term) => term.length >= 3))].slice(0, maxTerms)
}

/**
 * Prepara la búsqueda contra todos los clientes de una vez: un índice por
 * palabra deja comparar en detalle solo los clientes que comparten alguna.
 */
export function createClientMatcher(clients: MatchableClient[]) {
  const prepared = clients.map((client) => ({ client, tokens: usableTokens(client.label) })).filter((entry) => entry.tokens.length > 0)
  const index = new Map<string, number[]>()
  prepared.forEach((entry, position) => {
    for (const token of entry.tokens) index.set(token, [...(index.get(token) ?? []), position])
  })

  return (docName: string): ClientMatch | null => {
    const docTokens = nameTokens(docName)
    const candidates = new Set(docTokens.flatMap((token) => index.get(token) ?? []))
    // Gana el que tiene más palabras presentes; a igualdad, el que tiene menos palabras faltantes.
    let best: { entry: (typeof prepared)[number]; matched: number; missing: number } | null = null
    let tied = false
    for (const position of candidates) {
      const entry = prepared[position]
      const matched = scoreTokens(entry.tokens, docTokens)
      if (classify(matched, entry.tokens.length) !== 'coincide') continue
      const missing = entry.tokens.length - matched
      const better = !best || matched > best.matched || (matched === best.matched && missing < best.missing)
      const same = best && matched === best.matched && missing === best.missing
      if (better) {
        best = { entry, matched, missing }
        tied = false
      } else if (same) {
        tied = true
      }
    }
    if (!best || tied) return null
    return { clientId: best.entry.client.id, clientName: best.entry.client.label, by: 'nombre' }
  }
}

/** Atajo para un solo documento. */
export const matchByTitle = (title: string, clients: MatchableClient[]) => createClientMatcher(clients)(title)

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
