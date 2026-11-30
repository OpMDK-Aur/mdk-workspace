import { describe, expect, it } from 'vitest'
import { DEFAULT_ACCOUNT_TEMPLATE, buildCrmLink, nameContainsPattern, packUuid, supportConversationUrl } from './crm-links'

const UID_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'

// Inversa de packUuid, solo para comprobar el ejemplo real del CRM.
function unpackUid(uid: string) {
  const bits = [...uid].map((char) => UID_ALPHABET.indexOf(char).toString(2).padStart(6, '0')).join('').slice(2, -2)
  const hex = bits.match(/.{4}/g)!.map((nibble) => Number.parseInt(nibble, 2).toString(16)).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

const EXAMPLE_UID = 'BBu_QkN_qYoccs5YknZ9aC'
const EXAMPLE_UUID = unpackUid(EXAMPLE_UID)
const target = { id: EXAMPLE_UUID, name: 'Laborde & Hijos', email: null, phone: null }
const now = new Date('2026-11-30T15:00:00Z')

describe('packUuid', () => {
  it('reproduce el id corto que usa el CRM en sus URLs', () => {
    expect(packUuid(EXAMPLE_UUID)).toBe(EXAMPLE_UID)
    expect(packUuid('00000000-0000-0000-0000-000000000000')).toBe('0'.repeat(22))
  })

  it('rechaza valores que no son UUID', () => {
    expect(packUuid('BBu_QkN_qYoccs5YknZ9aC')).toBeNull()
    expect(packUuid('')).toBeNull()
  })
})

describe('nameContainsPattern', () => {
  it('busca por "contiene" palabra por palabra y sin comodines del usuario', () => {
    expect(nameContainsPattern('Che Roga Turismo')).toBe('%Che%Roga%Turismo%')
    expect(nameContainsPattern('Peña & Asociados (BA)')).toBe('%Peña%Asociados%BA%')
    expect(nameContainsPattern('100%_off*')).toBe('%100%off%')
    expect(nameContainsPattern('ab')).toBeNull()
    expect(nameContainsPattern(null)).toBeNull()
  })
})

describe('supportConversationUrl', () => {
  it('arma /c/<cuenta>/conversations/<conversación> con ids cortos', () => {
    expect(supportConversationUrl(EXAMPLE_UUID, '00000000-0000-0000-0000-000000000000')).toBe(`https://crm.soyaurelia.com/c/${EXAMPLE_UID}/conversations/${'0'.repeat(22)}`)
    expect(supportConversationUrl(EXAMPLE_UUID, '123')).toBeNull()
  })
})

describe('buildCrmLink', () => {
  it('arma el link al dashboard del cliente con el id corto y los últimos 30 días', () => {
    expect(buildCrmLink(DEFAULT_ACCOUNT_TEMPLATE, target, now)).toBe(`https://crm.soyaurelia.com/c/${EXAMPLE_UID}/dashboard?from=2026-10-31&to=2026-11-30`)
  })

  it('codifica los valores y descarta el link si falta un dato', () => {
    expect(buildCrmLink('https://crm.soyaurelia.com/buscar?q={name}', target, now)).toBe('https://crm.soyaurelia.com/buscar?q=Laborde%20%26%20Hijos')
    expect(buildCrmLink('https://crm.soyaurelia.com/buscar?q={email}', target, now)).toBeNull()
    expect(buildCrmLink(DEFAULT_ACCOUNT_TEMPLATE, { ...target, id: 'no-es-uuid' }, now)).toBeNull()
    expect(buildCrmLink(null, target, now)).toBeNull()
    expect(buildCrmLink('javascript:alert({client_id})', target, now)).toBeNull()
  })
})
