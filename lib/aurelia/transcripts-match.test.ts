import { describe, expect, it } from 'vitest'
import { createClientMatcher, driveSearchTerms, matchByEmail, matchByTitle, matchDocName, type MatchableClient } from './transcripts-match'

const clients: MatchableClient[] = [
  { id: '1', label: 'Inmobiliaria Sur', email: 'ventas@inmosur.com' },
  { id: '2', label: 'Inmobiliaria Sur Premium', email: 'premium@inmosur.com' },
  { id: '3', label: 'Clínica Dental Norte', email: 'turnos@dentalnorte.com' },
  { id: '4', label: 'otro@cliente.com', email: 'otro@cliente.com' },
  { id: '5', label: 'Sol', email: null },
  { id: '6', label: 'Martínez Propiedades', email: null },
  { id: '7', label: 'Martinez Propiedades', email: null },
]

describe('matchDocName', () => {
  it('coincide sin importar tildes, mayúsculas ni el resto del título', () => {
    expect(matchDocName('Minuta - CLINICA DENTAL NORTE - 12/03', 'Clínica Dental Norte')).toBe('coincide')
  })

  it('tolera un error de tipeo y plurales', () => {
    expect(matchDocName('Minuta Clinica Dentales Nrte', 'Clínica Dental Norte')).toBe('coincide')
  })

  it('con 3 palabras alcanza con 2', () => {
    expect(matchDocName('Reunión Clínica Norte', 'Clínica Dental Norte')).toBe('coincide')
  })

  it('con 2 palabras y una sola presente es solo parecido', () => {
    expect(matchDocName('Minuta Inmobiliaria Norte', 'Inmobiliaria Sur')).toBe('parecido')
  })

  it('no confunde nombres distintos', () => {
    expect(matchDocName('Daily del equipo', 'Inmobiliaria Sur')).toBeNull()
  })

  it('ignora nombres de una sola palabra corta', () => {
    expect(matchDocName('Minuta Sol', 'Sol')).toBeNull()
  })
})

describe('createClientMatcher', () => {
  const match = createClientMatcher(clients)

  it('prefiere el cliente con más palabras coincidentes', () => {
    expect(match('Reunión de soporte Inmobiliaria Sur Premium')?.clientId).toBe('2')
    expect(match('Minuta Inmobiliaria Sur')?.clientId).toBe('1')
  })

  it('no asigna si dos clientes empatan', () => {
    expect(match('Minuta Martinez Propiedades')).toBeNull()
  })

  it('ignora clientes cuyo nombre es un email', () => {
    expect(matchByTitle('Llamada otro@cliente.com', clients)).toBeNull()
  })
})

describe('driveSearchTerms', () => {
  it('busca el nombre completo, sin tildes y sus palabras distintivas', () => {
    expect(driveSearchTerms('Clínica Dental Norte')).toEqual(['Clínica Dental Norte', 'Clinica Dental Norte', 'clinica', 'dental', 'norte'])
  })

  it('no usa palabras genéricas cortas', () => {
    expect(driveSearchTerms('Bar de Sol')).toEqual(['Bar de Sol'])
  })
})

describe('matchByEmail', () => {
  it('asigna por el email de un invitado', () => {
    expect(matchByEmail('Invitados: Juan, TURNOS@dentalnorte.com\nResumen...', clients)).toMatchObject({ clientId: '3', by: 'email' })
  })

  it('no asigna si aparecen emails de dos clientes', () => {
    expect(matchByEmail('ventas@inmosur.com y turnos@dentalnorte.com', clients)).toBeNull()
  })
})
