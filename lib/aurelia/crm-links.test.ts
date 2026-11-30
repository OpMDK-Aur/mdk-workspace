import { describe, expect, it } from 'vitest'
import { DEFAULT_ACCOUNT_TEMPLATE, buildCrmLink } from './crm-links'

const target = { id: 'BBu_QkN_qYoccs5YknZ9aC', name: 'Laborde & Hijos', email: null, phone: null }
const now = new Date('2026-11-30T15:00:00Z')

describe('buildCrmLink', () => {
  it('arma el link al dashboard del cliente con los últimos 30 días', () => {
    expect(buildCrmLink(DEFAULT_ACCOUNT_TEMPLATE, target, now)).toBe('https://crm.soyaurelia.com/c/BBu_QkN_qYoccs5YknZ9aC/dashboard?from=2026-10-31&to=2026-11-30')
  })

  it('codifica los valores y descarta el link si falta un dato', () => {
    expect(buildCrmLink('https://crm.soyaurelia.com/buscar?q={name}', target, now)).toBe('https://crm.soyaurelia.com/buscar?q=Laborde%20%26%20Hijos')
    expect(buildCrmLink('https://crm.soyaurelia.com/buscar?q={email}', target, now)).toBeNull()
    expect(buildCrmLink(null, target, now)).toBeNull()
    expect(buildCrmLink('javascript:alert({client_id})', target, now)).toBeNull()
  })
})
