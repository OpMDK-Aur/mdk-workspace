import { describe, expect, it } from 'vitest'
import { isIsoDate, mergeConversions, metaResultConversions, totalSpend, uniqueIds } from './ads-shared'

describe('metaResultConversions', () => {
  it('toma el resultado de la campaña como en la columna Resultados', () => {
    const items = metaResultConversions([{ indicator: 'conversions:schedule_website', values: [{ value: '4' }] }], new Map())
    expect(items).toEqual([{ name: 'Programaciones en el sitio web', platform: 'meta', value: 4 }])
  })

  it('no suma "Varias conversiones" ni resultados que no son conversiones', () => {
    expect(metaResultConversions([{ indicator: 'mixed' }], new Map())).toEqual([])
    expect(metaResultConversions([{ indicator: 'video_thruplay_watched_actions', values: [{ value: '2494' }] }], new Map())).toEqual([])
    expect(metaResultConversions([{ indicator: 'actions:post_engagement', values: [{ value: '2153' }] }], new Map())).toEqual([])
    expect(metaResultConversions([{ indicator: 'reach' }], new Map())).toEqual([])
  })

  it('ignora resultados sin valor', () => {
    expect(metaResultConversions([{ indicator: 'conversions:contact_website' }], new Map())).toEqual([])
  })

  it('usa el nombre de las conversiones personalizadas', () => {
    const items = metaResultConversions([{ indicator: 'actions:offsite_conversion.custom.123', values: [{ value: '3' }] }], new Map([['123', 'Registro trial']]))
    expect(items).toEqual([{ name: 'Registro trial', platform: 'meta', value: 3 }])
  })
})

describe('uniqueIds', () => {
  it('cuenta una sola vez la misma cuenta con y sin prefijo', () => {
    expect(uniqueIds(['act_740681038980097', '740681038980097', ' 123 '], (id) => id.replace(/^act_/, ''))).toEqual(['740681038980097', '123'])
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
