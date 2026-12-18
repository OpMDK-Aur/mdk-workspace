import { isIncompleteStatus } from './activation'
import type { SubscriptionStatus } from './metrics'

export type PickableSubscription = { status: string | null; current_period_start: string | null; ended_at: string | null; created_at: string | null }

export function normalizeStatus(raw: string | null, endedAt: string | null, now: number): SubscriptionStatus {
  const status = String(raw ?? '').toLowerCase().trim()
  if (endedAt && new Date(endedAt).getTime() <= now) return 'churned'
  if (['canceled', 'cancelled', 'cancelada', 'ended', 'expired', 'inactive', 'incomplete_expired', 'churned', 'baja'].includes(status)) return 'churned'
  if (['trialing', 'trial', 'prueba'].includes(status) || isIncompleteStatus(status)) return 'trial'
  if (['past_due', 'unpaid', 'pending'].includes(status)) return 'past_due'
  if (['active', 'activa', 'activo', 'paid'].includes(status)) return 'active'
  return 'other'
}

const TRIAL_END_WINDOW_MS = 24 * 60 * 60 * 1000
const STILL_PAYING = ['active', 'activa', 'activo', 'paid', 'past_due', 'unpaid', 'pending']

/**
 * Fecha de fin real de la suscripción. Al terminar una prueba que pasa a pago,
 * el CRM escribe `ended_at` (en las horas siguientes a `trial_end_at`) y deja el
 * estado en `active`, sin `canceled_at`: no es una baja, así que se ignora.
 */
export function effectiveEndedAt(row: { status: string | null; ended_at: string | null; trial_end_at: string | null; canceled_at?: string | null }): string | null {
  if (!row.ended_at || !row.trial_end_at || row.canceled_at) return row.ended_at
  if (!STILL_PAYING.includes(String(row.status ?? '').toLowerCase().trim())) return row.ended_at
  const gap = new Date(row.ended_at).getTime() - new Date(row.trial_end_at).getTime()
  return gap >= 0 && gap <= TRIAL_END_WINDOW_MS ? null : row.ended_at
}

const timestamp = (value: string | null) => (value ? new Date(value).getTime() : Number.NEGATIVE_INFINITY)

/** La más reciente primero: por inicio del período y, si falta o empata, por creación. */
export function compareLatestFirst(a: PickableSubscription, b: PickableSubscription) {
  return timestamp(b.current_period_start ?? b.created_at) - timestamp(a.current_period_start ?? a.created_at) || timestamp(b.created_at) - timestamp(a.created_at)
}

/** Vigente hoy: activa, con pago pendiente o en prueba. */
const LIVE_PRIORITY: Partial<Record<SubscriptionStatus, number>> = { active: 0, past_due: 1, trial: 2 }

/**
 * La suscripción que define el estado del cliente. Si alguna está vigente hoy,
 * gana esa (activa antes que pago pendiente y que prueba), aunque haya una
 * cancelada con fecha más nueva; si no, la más reciente.
 */
export function pickCurrentSubscription<T extends PickableSubscription>(subscriptions: T[], now: number): T {
  const sorted = [...subscriptions].sort(compareLatestFirst)
  const live = sorted
    .map((row) => ({ row, priority: LIVE_PRIORITY[normalizeStatus(row.status, row.ended_at, now)] }))
    .filter((item): item is { row: T; priority: number } => item.priority !== undefined)
  if (live.length === 0) return sorted[0]
  return live.reduce((best, item) => (item.priority < best.priority ? item : best)).row
}
