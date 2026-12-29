import type { SubscriptionStatus } from './metrics'

export type SubscriptionHistoryRow = {
  planName: string | null
  status: SubscriptionStatus
  rawStatus: string | null
  createdAt: string | null
  currentPeriodStart: string | null
  trialEndAt: string | null
  endedAt: string | null
  /** null cuando el plan no tiene un precio reconocible. */
  monthlyPrice: number | null
}

/** Estado de Stripe/CRM de una suscripción cuyo primer cobro nunca se completó: es una prueba, no un pago. */
export function isIncompleteStatus(rawStatus: string | null): boolean {
  return /^(incomplete|incompleto|incompleta|incomplete_expired)$/.test(String(rawStatus ?? '').toLowerCase().trim())
}

const ts = (value: string | null) => (value ? new Date(value).getTime() : Number.NaN)

/** Suscripción que llegó a cobrarse: no es prueba ni plan gratis, y si terminó, terminó después de la prueba. */
export function isPaidSubscription(row: SubscriptionHistoryRow, now = Date.now()): boolean {
  if (row.monthlyPrice === 0) return false
  if (isIncompleteStatus(row.rawStatus)) return false
  if (row.status === 'trial' || row.status === 'other') return false
  if (row.status === 'active' || row.status === 'past_due') return true
  // Baja: solo cuenta si duró más que la prueba (una prueba vencida no es una activación).
  if (!row.trialEndAt) return Boolean(row.endedAt)
  return ts(row.endedAt) > ts(row.trialEndAt) && ts(row.trialEndAt) <= now
}

const dayKey = (date: Date) => date.toISOString().slice(0, 10)
const MAX_PERIODS_BACK = 600

/**
 * Primer cobro de una suscripción sin fecha de fin de prueba. Los períodos se
 * facturan el mismo día de cada mes desde el primer pago, así que se retrocede
 * mes a mes desde `current_period_start` hasta el último aniversario que no sea
 * anterior al día de creación. Ej.: creada el 19/12 con período desde el 28/01
 * → 28/12. Si coincide con el día de creación, se usa la creación (más precisa).
 */
export function firstChargeDate(createdAt: string, currentPeriodStart: string): string {
  const created = new Date(createdAt)
  const period = new Date(currentPeriodStart)
  if (Number.isNaN(created.getTime()) || Number.isNaN(period.getTime())) return createdAt
  const createdDay = dayKey(created)
  if (dayKey(period) <= createdDay) return createdAt

  const anchorDay = period.getUTCDate()
  let year = period.getUTCFullYear()
  let month = period.getUTCMonth()
  let first = dayKey(period)
  for (let step = 0; step < MAX_PERIODS_BACK; step++) {
    month -= 1
    if (month < 0) { month = 11; year -= 1 }
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    const previous = dayKey(new Date(Date.UTC(year, month, Math.min(anchorDay, daysInMonth))))
    if (previous < createdDay) break
    first = previous
  }
  return first === createdDay ? createdAt : first
}

/**
 * Si la suscripción tuvo prueba ya vencida, se activó al terminar la prueba. Si
 * no hay fin de prueba registrado pero el período arranca después de la creación
 * (prueba o pago pendiente que el CRM no guardó), se activó en el primer cobro.
 */
function activationOf(row: SubscriptionHistoryRow, now: number): string | null {
  const trialEnd = ts(row.trialEndAt)
  const created = ts(row.createdAt ?? row.currentPeriodStart)
  if (row.trialEndAt && trialEnd <= now && (Number.isNaN(created) || trialEnd >= created)) return row.trialEndAt
  if (!row.trialEndAt && row.createdAt && row.currentPeriodStart) return firstChargeDate(row.createdAt, row.currentPeriodStart)
  return row.createdAt ?? row.currentPeriodStart
}

/**
 * Fecha estimada en que el cliente activó su plan actual: la de la suscripción
 * cobrada más reciente (`history` viene de la más nueva a la más vieja, igual
 * que el criterio del estado vigente). El CRM no guarda el cambio de estado,
 * así que si una misma suscripción pasó de prueba a activa sin fecha de fin de
 * prueba, se usa su fecha de creación.
 */
export function estimateActivation(history: SubscriptionHistoryRow[], now = Date.now()): string | null {
  for (const row of history) {
    if (!isPaidSubscription(row, now)) continue
    const activation = activationOf(row, now)
    if (activation && !Number.isNaN(ts(activation))) return activation
  }
  return null
}
