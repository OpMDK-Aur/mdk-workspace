export type AdsPlatform = 'meta' | 'google'

export type PlatformSpend = {
  spend: number
  /** Moneda de las cuentas; null si las cuentas de la plataforma usan monedas distintas. */
  currency: string | null
  accounts: number
}

export type ConversionItem = { name: string; platform: AdsPlatform; value: number }

export type AureliaAdsData =
  | { available: false; message: string }
  | {
      available: true
      clientName: string
      since: string
      until: string
      spend: Record<AdsPlatform, PlatformSpend | null>
      conversions: ConversionItem[]
      errors: string[]
      generatedAt: string
    }

export const PLATFORM_LABEL: Record<AdsPlatform, string> = { meta: 'Meta', google: 'Google Ads' }

/** Un elemento del campo `results` de Insights (la columna Resultados de Ads Manager). */
export type MetaResult = { indicator?: string; values?: Array<{ value?: string }> }

/**
 * Resultados que no son conversiones: Ads Manager los muestra en Resultados
 * (campañas de video, alcance o tráfico), pero no se cuentan acá.
 */
const NON_CONVERSION_RESULTS = new Set([
  'mixed',
  'reach',
  'impressions',
  'video_thruplay_watched_actions',
  'post_engagement',
  'page_engagement',
  'post_reaction',
  'like',
  'link_click',
  'landing_page_view',
  'omni_landing_page_view',
  'video_view',
  'post',
  'comment',
  'onsite_conversion.post_save',
])

/** Nombres como los muestra Ads Manager en español. */
const RESULT_LABELS: Record<string, string> = {
  schedule_website: 'Programaciones en el sitio web',
  schedule_total: 'Programaciones',
  'offsite_conversion.fb_pixel_schedule': 'Programaciones en el sitio web',
  contact_website: 'Contactos en el sitio web',
  contact_total: 'Contactos',
  'offsite_conversion.fb_pixel_contact': 'Contactos en el sitio web',
  lead: 'Clientes potenciales',
  'onsite_conversion.lead_grouped': 'Clientes potenciales',
  'offsite_conversion.fb_pixel_lead': 'Clientes potenciales en el sitio web',
  lead_website: 'Clientes potenciales en el sitio web',
  'onsite_conversion.messaging_conversation_started_7d': 'Conversaciones con mensajes iniciadas',
  complete_registration: 'Registros completados',
  complete_registration_website: 'Registros completados en el sitio web',
  'offsite_conversion.fb_pixel_complete_registration': 'Registros completados en el sitio web',
  start_trial_website: 'Pruebas iniciadas en el sitio web',
  'offsite_conversion.fb_pixel_start_trial': 'Pruebas iniciadas en el sitio web',
  subscribe_website: 'Suscripciones en el sitio web',
  'offsite_conversion.fb_pixel_subscribe': 'Suscripciones en el sitio web',
  purchase: 'Compras',
  'offsite_conversion.fb_pixel_purchase': 'Compras en el sitio web',
  submit_application_website: 'Solicitudes enviadas en el sitio web',
  'offsite_conversion.fb_pixel_custom': 'Conversiones personalizadas',
}

const CUSTOM_PREFIX = 'offsite_conversion.custom.'

export const customConversionId = (actionType: string) => (actionType.startsWith(CUSTOM_PREFIX) ? actionType.slice(CUSTOM_PREFIX.length) : null)

/** Tipo de resultado sin el prefijo `actions:` / `conversions:` del indicador. */
export const resultType = (indicator: string) => indicator.replace(/^(actions|conversions):/, '')

/**
 * Conversiones de una campaña según la columna Resultados: solo el resultado
 * para el que está optimizada. "Varias conversiones" (mixed) y los resultados
 * que no son conversiones no suman, igual que en el total de Ads Manager.
 */
export function metaResultConversions(results: MetaResult[] | undefined, customNames: Map<string, string>): ConversionItem[] {
  const items: ConversionItem[] = []
  for (const result of results ?? []) {
    if (!result.indicator) continue
    const type = resultType(result.indicator)
    if (NON_CONVERSION_RESULTS.has(type)) continue
    const value = parseFloat(result.values?.[0]?.value ?? '0') || 0
    if (value <= 0) continue
    const customId = customConversionId(type)
    const name = customId ? customNames.get(customId) ?? `Conversión personalizada ${customId}` : RESULT_LABELS[type] ?? type
    items.push({ name, platform: 'meta', value })
  }
  return items
}

/** Junta conversiones con el mismo nombre y plataforma (varias cuentas) y las ordena de mayor a menor. */
export function mergeConversions(items: ConversionItem[]): ConversionItem[] {
  const merged = new Map<string, ConversionItem>()
  for (const item of items) {
    const key = `${item.platform}:${item.name}`
    const current = merged.get(key)
    merged.set(key, current ? { ...current, value: current.value + item.value } : { ...item })
  }
  return [...merged.values()].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, 'es'))
}

/** Suma el gasto de las plataformas solo si todas usan la misma moneda. */
export function totalSpend(spend: Record<AdsPlatform, PlatformSpend | null>): { amount: number; currency: string } | null {
  const platforms = Object.values(spend).filter((item): item is PlatformSpend => item !== null && item.accounts > 0)
  if (platforms.length === 0) return null
  const currencies = new Set(platforms.map((item) => item.currency))
  if (currencies.size !== 1 || currencies.has(null)) return null
  return { amount: platforms.reduce((sum, item) => sum + item.spend, 0), currency: platforms[0].currency as string }
}

/** IDs sin repetir según su forma normalizada (devuelve la forma normalizada). */
export const uniqueIds = (ids: string[], normalize: (id: string) => string) => [...new Set(ids.map((id) => normalize(id.trim())).filter(Boolean))]

export const isIsoDate = (value: string | null): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
