import { describe, expect, it } from 'vitest'
import { isIsoDate, mergeConversions, metaConversions, totalSpend } from './ads-shared'

describe('metaConversions', () => {
  it('toma el mayor valor de cada grupo en lugar de sumar los alias', () => {
    const items = metaConversions(
      [
        { action_type: 'lead', value: '12' },
        { action_type: 'offsite_conversion.fb_pixel_lead', value: '10' },
        { action_type: 'onsite_conversion.messaging_conversation_started_7d', value: '5' },
        { action_type: 'link_click', value: '300' },
      ],
      new Map(),
    )
    expect(items).toEqual([
      { name: 'Leads', platform: 'meta', value: 12 },
      { name: 'Conversaciones iniciadas', platform: 'meta', value: 5 },
    ])
  })

  it('usa el nombre de las conversiones personalizadas', () => {
    const items = metaConversions([{ action_type: 'offsite_conversion.custom.123', value: '4' }], new Map([['123', 'Registro trial']]))
    expect(items).toEqual([{ name: 'Registro trial', platform: 'meta', value: 4 }])
  })
})

describe('mergeConversions', () => {
  it('suma la misma conversión de varias cuentas y ordena de mayor a menor', () => {
    expect(
      mergeConversions([
        { name: 'Leads', platform: 'meta', value: 2 },
        { name: 'Registro', platform: 'google', value: 7 },
        { name: 'Leads', platform: 'meta', value: 3 },
      ]),
    ).toEqual([
      { name: 'Registro', platform: 'google', value: 7 },
      { name: 'Leads', platform: 'meta', value: 5 },
    ])
  })
})

describe('totalSpend', () => {
  it('suma si las monedas coinciden', () => {
    expect(totalSpend({ meta: { spend: 100, currency: 'USD', accounts: 1 }, google: { spend: 50, currency: 'USD', accounts: 1 } })).toEqual({ amount: 150, currency: 'USD' })
  })

  it('no suma monedas distintas', () => {
    expect(totalSpend({ meta: { spend: 100, currency: 'USD', accounts: 1 }, google: { spend: 50, currency: 'ARS', accounts: 1 } })).toBeNull()
  })

  it('ignora la plataforma sin cuentas', () => {
    expect(totalSpend({ meta: { spend: 100, currency: 'USD', accounts: 1 }, google: null })).toEqual({ amount: 100, currency: 'USD' })
  })
})

describe('isIsoDate', () => {
  it('valida fechas YYYY-MM-DD', () => {
    expect(isIsoDate('2026-12-04')).toBe(true)
    expect(isIsoDate('2026-13-40')).toBe(false)
    expect(isIsoDate("2026-12-04' OR 1=1")).toBe(false)
  })
})
