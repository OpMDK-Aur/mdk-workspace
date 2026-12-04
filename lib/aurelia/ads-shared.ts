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

export type MetaAction = { action_type: string; value: string }

/**
 * Tipos de acción de Meta que cuentan como conversión, agrupados: Meta reporta
 * la misma conversión con varios nombres (píxel, en la plataforma, agregado),
 * así que de cada grupo se toma el mayor valor en lugar de sumarlos.
 */
const META_CONVERSION_GROUPS: Array<{ name: string; types: string[] }> = [
  { name: 'Leads', types: ['lead', 'leadgen_grouped', 'onsite_conversion.lead_grouped', 'offsite_conversion.fb_pixel_lead', 'onsite_web_lead', 'lead_total', 'lead_website'] },
  { name: 'Programaciones', types: ['schedule_total', 'schedule_website', 'offsite_conversion.fb_pixel_schedule', 'omni_schedule'] },
  { name: 'Conversaciones iniciadas', types: ['onsite_conversion.messaging_conversation_started_7d', 'messaging_conversation_started'] },
  { name: 'Registros completados', types: ['complete_registration', 'omni_complete_registration', 'offsite_conversion.fb_pixel_complete_registration', 'complete_registration_total', 'complete_registration_website'] },
  { name: 'Inicios de prueba', types: ['start_trial', 'omni_start_trial', 'offsite_conversion.fb_pixel_start_trial', 'start_trial_total', 'start_trial_website'] },
  { name: 'Suscripciones', types: ['subscribe', 'omni_subscribe', 'offsite_conversion.fb_pixel_subscribe', 'subscribe_total', 'subscribe_website'] },
  { name: 'Compras', types: ['purchase', 'omni_purchase', 'offsite_conversion.fb_pixel_purchase'] },
  { name: 'Contactos', types: ['contact', 'omni_contact', 'offsite_conversion.fb_pixel_contact', 'contact_total', 'contact_website'] },
  { name: 'Solicitudes enviadas', types: ['submit_application', 'omni_submit_application', 'offsite_conversion.fb_pixel_submit_application', 'submit_application_total', 'submit_application_website'] },
]

const CUSTOM_PREFIX = 'offsite_conversion.custom.'

export const customConversionId = (actionType: string) => (actionType.startsWith(CUSTOM_PREFIX) ? actionType.slice(CUSTOM_PREFIX.length) : null)

/** Conversiones de Meta por nombre; las personalizadas del píxel usan su nombre. */
export function metaConversions(actions: MetaAction[], customNames: Map<string, string>): ConversionItem[] {
  const valueOf = (type: string) => actions.filter((action) => action.action_type === type).reduce((max, action) => Math.max(max, parseFloat(action.value) || 0), 0)
  const items: ConversionItem[] = []
  for (const group of META_CONVERSION_GROUPS) {
    const value = Math.max(0, ...group.types.map(valueOf))
    if (value > 0) items.push({ name: group.name, platform: 'meta', value })
  }
  for (const action of actions) {
    const id = customConversionId(action.action_type)
    const value = parseFloat(action.value) || 0
    if (id && value > 0) items.push({ name: customNames.get(id) ?? `Conversión personalizada ${id}`, platform: 'meta', value })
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
