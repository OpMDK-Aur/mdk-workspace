/**
 * Links al CRM de Aurelia a partir de plantillas con marcadores:
 * {client_id}, {client_uid} (id corto del CRM), {name}, {email}, {phone},
 * y {from}/{to} (últimos 30 días, AAAA-MM-DD).
 * Cada valor se codifica para URL.
 */
export type CrmLinkTemplates = { account: string | null }
export type CrmLinkTarget = { id: string; name: string; email: string | null; phone: string | null }

export const DEFAULT_ACCOUNT_TEMPLATE = 'https://crm.soyaurelia.com/c/{client_uid}/dashboard?from={from}&to={to}'

const PLACEHOLDER = /\{(client_id|client_uid|name|email|phone|from|to)\}/g
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UID_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'

/**
 * Versión corta de un UUID que usa el CRM en sus URLs (/c/<uid>/...): los 128 bits
 * del UUID, con 2 bits en cero a cada lado, en bloques de 6 bits sobre UID_ALPHABET.
 */
export function packUuid(uuid: string): string | null {
  if (!UUID_PATTERN.test(uuid)) return null
  let bits = '00'
  for (const hex of uuid.replace(/-/g, '')) bits += Number.parseInt(hex, 16).toString(2).padStart(4, '0')
  bits += '00'
  let uid = ''
  for (let i = 0; i < bits.length; i += 6) uid += UID_ALPHABET[Number.parseInt(bits.slice(i, i + 6), 2)]
  return uid
}
const DASHBOARD_RANGE_DAYS = 30

const isoDay = (date: Date) => date.toISOString().slice(0, 10)

export function buildCrmLink(template: string | null, target: CrmLinkTarget, now = new Date()): string | null {
  if (!template) return null
  const values: Record<string, string | null> = {
    client_id: target.id,
    client_uid: packUuid(target.id),
    name: target.name,
    email: target.email,
    phone: target.phone,
    from: isoDay(new Date(now.getTime() - DASHBOARD_RANGE_DAYS * 86_400_000)),
    to: isoDay(now),
  }
  let missing = false
  const url = template.replace(PLACEHOLDER, (_, key: string) => {
    const value = values[key]?.trim()
    if (!value) missing = true
    return encodeURIComponent(value ?? '')
  })
  return missing || !/^https:\/\//.test(url) ? null : url
}

/**
 * Patrón ILIKE "contiene" para buscar al cliente entre los contactos de la cuenta
 * AURELIA: "Che Roga Turismo" → "%Che%Roga%Turismo%" (encuentra "Adrian CHE ROGA TURISMO").
 * Solo letras y números, así no quedan comodines ni caracteres especiales de PostgREST.
 */
export function nameContainsPattern(name: string | null | undefined): string | null {
  const words = (name ?? '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  if (words.join('').length < 3) return null
  return `%${words.join('%')}%`
}

export function supportConversationUrl(accountId: string, conversationId: string): string | null {
  const account = packUuid(accountId)
  const conversation = packUuid(conversationId)
  return account && conversation ? `https://crm.soyaurelia.com/c/${account}/conversations/${conversation}` : null
}

export function getCrmLinkTemplates(): CrmLinkTemplates {
  return { account: process.env.AURELIA_CRM_CLIENT_URL?.trim() || DEFAULT_ACCOUNT_TEMPLATE }
}
