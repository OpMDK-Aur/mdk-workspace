/**
 * Links al CRM de Aurelia a partir de plantillas con marcadores:
 * {client_id}, {name}, {email}, {phone}, y {from}/{to} (últimos 30 días, AAAA-MM-DD).
 * Cada valor se codifica para URL.
 */
export type CrmLinkTemplates = { account: string | null; support: string | null }
export type CrmLinkTarget = { id: string; name: string; email: string | null; phone: string | null }

export const DEFAULT_ACCOUNT_TEMPLATE = 'https://crm.soyaurelia.com/c/{client_id}/dashboard?from={from}&to={to}'

const PLACEHOLDER = /\{(client_id|name|email|phone|from|to)\}/g
const DASHBOARD_RANGE_DAYS = 30

const isoDay = (date: Date) => date.toISOString().slice(0, 10)

export function buildCrmLink(template: string | null, target: CrmLinkTarget, now = new Date()): string | null {
  if (!template) return null
  const values: Record<string, string | null> = {
    client_id: target.id,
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

export function getCrmLinkTemplates(): CrmLinkTemplates {
  return {
    account: process.env.AURELIA_CRM_CLIENT_URL?.trim() || DEFAULT_ACCOUNT_TEMPLATE,
    support: process.env.AURELIA_CRM_SUPPORT_URL?.trim() || null,
  }
}
