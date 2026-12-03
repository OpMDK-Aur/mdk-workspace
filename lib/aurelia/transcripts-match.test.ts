import { describe, expect, it } from 'vitest'
import { matchByEmail, matchByTitle, type MatchableClient } from './transcripts-match'

const clients: MatchableClient[] = [
  { id: '1', label: 'Inmobiliaria Sur', email: 'ventas@inmosur.com' },
  { id: '2', label: 'Inmobiliaria Sur Premium', email: 'premium@inmosur.com' },
  { id: '3', label: 'Clínica Dental Norte', email: 'turnos@dentalnorte.com' },
  { id: '4', label: 'otro@cliente.com', email: 'otro@cliente.com' },
]

describe('matchByTitle', () => {
  it('encuentra el cliente sin importar tildes ni mayúsculas', () => {
    expect(matchByTitle('Onboarding Aurelia - clinica dental norte', clients)?.clientId).toBe('3')
  })

  it('prefiere el nombre más largo', () => {
    expect(matchByTitle('Reunión de soporte Inmobiliaria Sur Premium', clients)?.clientId).toBe('2')
  })

  it('ignora clientes cuyo nombre es un email', () => {
    expect(matchByTitle('Llamada otro@cliente.com', clients)).toBeNull()
  })

  it('no asigna si el nombre no aparece', () => {
    expect(matchByTitle('Daily del equipo', clients)).toBeNull()
  })
})

describe('matchByEmail', () => {
  it('asigna por el email de un invitado', () => {
    expect(matchByEmail('Invitados: Juan, TURNOS@dentalnorte.com\nResumen...', clients)).toMatchObject({ clientId: '3', by: 'email' })
  })

  it('no asigna si aparecen emails de dos clientes', () => {
    expect(matchByEmail('ventas@inmosur.com y turnos@dentalnorte.com', clients)).toBeNull()
  })

  it('no asigna si no hay emails de clientes', () => {
    expect(matchByEmail('Notas internas del equipo', clients)).toBeNull()
  })
})
