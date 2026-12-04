import 'server-only'
import { parseIds } from '@/lib/ads/sync-all-accounts'
import { getGoogleAdsAccessToken, getGoogleAdsDeveloperToken, getGoogleAdsLoginCustomerId } from '@/lib/google-tokens'
import { createClient as createAdminClient } from '@/lib/supabase/admin'
import {
  PLATFORM_LABEL,
  customConversionId,
  uniqueIds,
  mergeConversions,
  metaConversions,
  type AdsPlatform,
  type AureliaAdsData,
  type ConversionItem,
  type MetaAction,
  type PlatformSpend,
} from './ads-shared'

/** Nombre con el que figura Aurelia en Clientes de MDK. */
const AURELIA_CLIENT_NAME = 'Soy Aurelia'

const META_BASE_URL = `https://graph.facebook.com/${process.env.META_API_VERSION || 'v25.0'}`
const GOOGLE_BASE_URL = 'https://googleads.googleapis.com/v23'

type AccountResult = { spend: number; currency: string | null; conversions: ConversionItem[]; error: string | null }

const failed = (error: string): AccountResult => ({ spend: 0, currency: null, conversions: [], error })

async function findAureliaClient() {
  const supabase = createAdminClient()
  const columns = 'id, nombre_del_negocio, meta_ads_account_id, meta_ads_account_ids, google_ads_customer_id, google_ads_customer_ids'
  // ilike sin comodines = igualdad sin distinguir mayúsculas.
  const exact = await supabase.from('clientes').select(columns).ilike('nombre_del_negocio', AURELIA_CLIENT_NAME).limit(5)
  if (exact.error) throw new Error(exact.error.message)
  if (exact.data.length > 0) return exact.data
  const prefixed = await supabase.from('clientes').select(columns).ilike('nombre_del_negocio', `${AURELIA_CLIENT_NAME}%`).limit(5)
  if (prefixed.error) throw new Error(prefixed.error.message)
  return prefixed.data
}

async function metaJson(path: string, params: Record<string, string>) {
  const token = process.env.META_ADS_ACCESS_TOKEN
  if (!token) throw new Error('META_ADS_ACCESS_TOKEN no configurado')
  const response = await fetch(`${META_BASE_URL}/${path}?${new URLSearchParams({ ...params, access_token: token })}`, { cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body || body.error) throw new Error(body?.error?.message ?? `HTTP ${response.status}`)
  return body
}

type MetaCampaignRow = { campaign_id: string; spend?: string; actions?: MetaAction[]; conversions?: MetaAction[] }

async function metaPages<T>(path: string, params: Record<string, string>): Promise<T[]> {
  let body = await metaJson(path, params)
  const rows: T[] = [...(body.data ?? [])]
  while (body.paging?.next) {
    const response = await fetch(body.paging.next, { cache: 'no-store' })
    body = await response.json().catch(() => null)
    if (!response.ok || !body || body.error) throw new Error(body?.error?.message ?? `HTTP ${response.status}`)
    rows.push(...(body.data ?? []))
  }
  return rows
}

/**
 * Ads Manager oculta por defecto las campañas archivadas y eliminadas, y
 * Insights ignora el filtro por estado: se consulta el estado de cada campaña.
 */
const HIDDEN_CAMPAIGN_STATUSES = new Set(['ARCHIVED', 'DELETED'])

async function visibleCampaignIds(campaignIds: string[]): Promise<Set<string>> {
  const visible = new Set<string>()
  for (let index = 0; index < campaignIds.length; index += 50) {
    const chunk = campaignIds.slice(index, index + 50)
    const statuses: Record<string, { effective_status?: string }> = await metaJson('', { ids: chunk.join(','), fields: 'effective_status' })
    for (const id of chunk) {
      const status = statuses[id]?.effective_status
      if (status && !HIDDEN_CAMPAIGN_STATUSES.has(status)) visible.add(id)
    }
  }
  return visible
}

async function metaAccount(rawId: string, since: string, until: string): Promise<AccountResult> {
  const id = `act_${rawId.replace(/^act_/, '')}`
  try {
    const [account, rows] = await Promise.all([
      metaJson(id, { fields: 'currency' }),
      metaPages<MetaCampaignRow>(`${id}/insights`, { level: 'campaign', fields: 'campaign_id,spend,actions,conversions', time_range: JSON.stringify({ since, until }), limit: '500' }),
    ])
    const visible = await visibleCampaignIds([...new Set(rows.map((row) => row.campaign_id))])
    const campaigns = rows.filter((row) => visible.has(row.campaign_id))
    // Algunas conversiones (p. ej. programaciones en el sitio) vienen solo en `conversions`.
    const actionsByCampaign = campaigns.map((row) => [...(row.actions ?? []), ...(row.conversions ?? [])])
    const customNames = new Map<string, string>()
    if (actionsByCampaign.flat().some((action) => customConversionId(action.action_type))) {
      const custom = await metaJson(`${id}/customconversions`, { fields: 'id,name', limit: '200' }).catch(() => null)
      for (const item of custom?.data ?? []) customNames.set(String(item.id), String(item.name))
    }
    return {
      spend: campaigns.reduce((sum, row) => sum + (parseFloat(row.spend ?? '0') || 0), 0),
      currency: account.currency ?? null,
      conversions: actionsByCampaign.flatMap((actions) => metaConversions(actions, customNames)),
      error: null,
    }
  } catch (error) {
    return failed(`Meta ${id}: ${error instanceof Error ? error.message : 'error desconocido'}`)
  }
}

async function googleSearch(customerId: string, query: string, headers: HeadersInit) {
  const response = await fetch(`${GOOGLE_BASE_URL}/customers/${customerId}/googleAds:search`, { method: 'POST', headers, body: JSON.stringify({ query }), cache: 'no-store' })
  const body = await response.json().catch(() => null)
  if (!response.ok || !body || body.error) {
    throw new Error(body?.error?.details?.[0]?.errors?.[0]?.message ?? body?.error?.message ?? `HTTP ${response.status}`)
  }
  return (body.results ?? []) as any[]
}

async function googleAccount(rawId: string, since: string, until: string): Promise<AccountResult> {
  const customerId = rawId.replace(/-/g, '')
  const { accessToken, error: tokenError } = await getGoogleAdsAccessToken()
  if (!accessToken) return failed(`Google Ads: ${tokenError ?? 'sin access token'}`)
  const developerToken = getGoogleAdsDeveloperToken()
  if (!developerToken) return failed('Google Ads: GOOGLE_ADS_DEVELOPER_TOKEN no configurado')
  const headers = { Authorization: `Bearer ${accessToken}`, 'developer-token': developerToken, 'login-customer-id': getGoogleAdsLoginCustomerId(), 'Content-Type': 'application/json' }
  // since/until ya vienen validadas como YYYY-MM-DD.
  const dates = `segments.date BETWEEN '${since}' AND '${until}'`
  try {
    const [totals, byAction] = await Promise.all([
      googleSearch(customerId, `SELECT customer.currency_code, metrics.cost_micros FROM customer WHERE ${dates}`, headers),
      googleSearch(customerId, `SELECT segments.conversion_action_name, metrics.conversions FROM customer WHERE ${dates}`, headers),
    ])
    const spend = totals.reduce((sum, row) => sum + (Number(row.metrics?.costMicros ?? 0) || 0) / 1_000_000, 0)
    const currency = totals[0]?.customer?.currencyCode ?? null
    const conversions: ConversionItem[] = byAction
      .map((row) => ({ name: String(row.segments?.conversionActionName ?? 'Conversión'), platform: 'google' as const, value: Number(row.metrics?.conversions ?? 0) || 0 }))
      .filter((item) => item.value > 0)
    return { spend, currency, conversions, error: null }
  } catch (error) {
    return failed(`Google Ads ${rawId}: ${error instanceof Error ? error.message : 'error desconocido'}`)
  }
}

function platformSpend(results: AccountResult[]): PlatformSpend | null {
  const ok = results.filter((result) => !result.error)
  if (ok.length === 0) return null
  const currencies = new Set(ok.map((result) => result.currency))
  return { spend: ok.reduce((sum, result) => sum + result.spend, 0), currency: currencies.size === 1 ? [...currencies][0] : null, accounts: ok.length }
}

/** Gasto y conversiones de las cuentas publicitarias del cliente Aurelia entre dos fechas (inclusive). */
export async function getAureliaAds(since: string, until: string): Promise<AureliaAdsData> {
  let clients
  try {
    clients = await findAureliaClient()
  } catch (error) {
    return { available: false, message: `No se pudo leer Clientes: ${error instanceof Error ? error.message : 'error desconocido'}` }
  }
  if (clients.length === 0) return { available: false, message: `No hay un cliente llamado "${AURELIA_CLIENT_NAME}" en Clientes de MDK.` }
  if (clients.length > 1) {
    return { available: false, message: `Hay varios clientes que se llaman como Aurelia (${clients.map((client) => client.nombre_del_negocio).join(', ')}). Dejá uno solo con ese nombre o avisame cuál usar.` }
  }

  const [client] = clients
  // La misma cuenta puede estar cargada como `act_123` y `123` (o con y sin guiones): se cuenta una vez.
  const ids: Record<AdsPlatform, string[]> = {
    meta: uniqueIds(parseIds(client.meta_ads_account_id, client.meta_ads_account_ids), (id) => id.replace(/^act_/, '')),
    google: uniqueIds(parseIds(client.google_ads_customer_id, client.google_ads_customer_ids), (id) => id.replace(/-/g, '')),
  }
  if (ids.meta.length === 0 && ids.google.length === 0) {
    return { available: false, message: `El cliente "${client.nombre_del_negocio}" no tiene cuentas de ${PLATFORM_LABEL.meta} ni de ${PLATFORM_LABEL.google} cargadas.` }
  }

  const [meta, google] = await Promise.all([
    Promise.all(ids.meta.map((id) => metaAccount(id, since, until))),
    Promise.all(ids.google.map((id) => googleAccount(id, since, until))),
  ])
  const all = [...meta, ...google]
  return {
    available: true,
    clientName: client.nombre_del_negocio,
    since,
    until,
    spend: { meta: platformSpend(meta), google: platformSpend(google) },
    conversions: mergeConversions(all.flatMap((result) => result.conversions)),
    errors: all.flatMap((result) => (result.error ? [result.error] : [])),
    generatedAt: new Date().toISOString(),
  }
}
