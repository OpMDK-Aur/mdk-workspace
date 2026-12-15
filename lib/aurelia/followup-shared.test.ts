import { describe, expect, it } from 'vitest'
import { allRubros, cleanRubroName, sameRubro, computeNps, emptyFollowup, isOnboardingFinished, latestSurvey, onboardingStatusOf, parseDateOnly, parseScore } from './followup-shared'

describe('onboardingStatusOf', () => {
  it('NPO sin cierre = en onboarding, NPO con cierre = finalizado, VPO = sin onboarding', () => {
    const base = emptyFollowup('c1')
    expect(onboardingStatusOf({ ...base, procesoOnboarding: 'npo', cierreOnboarding: null })).toBe('in_onboarding')
    expect(onboardingStatusOf({ ...base, procesoOnboarding: 'npo', cierreOnboarding: '2026-11-30' })).toBe('finished')
    expect(onboardingStatusOf({ ...base, procesoOnboarding: 'vpo', cierreOnboarding: '2026-11-30' })).toBe('no_onboarding')
    expect(onboardingStatusOf({ ...base, procesoOnboarding: 'vpo', cierreOnboarding: null })).toBe('no_onboarding')
    expect(onboardingStatusOf({ ...base, procesoOnboarding: null, cierreOnboarding: '2026-11-30' })).toBeNull()
    expect(onboardingStatusOf(undefined)).toBeNull()
    expect(isOnboardingFinished({ ...base, procesoOnboarding: 'npo', cierreOnboarding: '2026-11-30' })).toBe(true)
  })
})

const withNotes = (id: string, notes: Array<number | null>) => {
  const followup = emptyFollowup(id)
  followup.encuestas = followup.encuestas.map((survey, index) => ({ ...survey, nota: notes[index] ?? null }))
  return followup
}

describe('followup helpers', () => {
  it('takes the last survey with a score', () => {
    expect(latestSurvey(withNotes('a', [3, 5, null, null]))?.index).toBe(1)
    expect(latestSurvey(withNotes('b', [null, null, null, null]))).toBeNull()
  })

  it('computes NPS over the latest score of each client', () => {
    const nps = computeNps([withNotes('a', [2, 5]), withNotes('b', [5]), withNotes('c', [4]), withNotes('d', [3]), withNotes('e', [])])
    expect(nps).toEqual({ respuestas: 4, promotores: 2, pasivos: 1, detractores: 1, score: 25 })
    expect(computeNps([]).score).toBeNull()
  })

  it('validates dates and scores', () => {
    expect(parseDateOnly('2026-11-24')).toBe('2026-11-24')
    expect(parseDateOnly('')).toBeNull()
    expect(() => parseDateOnly('2026-02-30')).toThrow()
    expect(parseScore('4')).toBe(4)
    expect(parseScore(null)).toBeNull()
    expect(() => parseScore(6)).toThrow()
    expect(() => parseScore(0)).toThrow()
    expect(() => parseScore(3.5)).toThrow()
  })
})

describe('rubros creados por el equipo', () => {
  it('limpia el nombre y rechaza vacíos o demasiado largos', () => {
    expect(cleanRubroName('  veterinaria   y mascotas ')).toBe('Veterinaria y mascotas')
    expect(cleanRubroName('   ')).toBeNull()
    expect(cleanRubroName('x'.repeat(61))).toBeNull()
  })

  it('reconoce el mismo rubro sin importar tildes ni mayúsculas', () => {
    expect(sameRubro('energia SOLAR y renovable', 'Energía solar y renovable')).toBe(true)
    expect(sameRubro('Turismo', 'Tecnología / Software')).toBe(false)
  })

  it('suma los creados a la lista fija, sin repetidos, ordenados y con Otro al final', () => {
    const list = allRubros(['Veterinaria', 'turismo'])
    expect(list).toContain('Veterinaria')
    expect(list.filter((item) => sameRubro(item, 'Turismo'))).toEqual(['Turismo'])
    expect(list.at(-1)).toBe('Otro')
    expect(list.indexOf('Veterinaria')).toBeGreaterThan(list.indexOf('Turismo'))
  })
})
