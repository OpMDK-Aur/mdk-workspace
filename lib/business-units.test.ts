import { describe, expect, it } from 'vitest'
import { homeForAccess, isDashboardPathAllowed, resolveUnitAccess } from './business-units'

describe('business units', () => {
  it('gives Master access to everything', () => {
    expect(resolveUnitAccess('Master', ['Aurelia'])).toEqual({ mdk: true, aurelia: true })
    expect(resolveUnitAccess('Master', [])).toEqual({ mdk: true, aurelia: true })
  })

  it('defaults to MDK only when the column is missing or empty', () => {
    expect(resolveUnitAccess('Usuario', undefined)).toEqual({ mdk: true, aurelia: false })
    expect(resolveUnitAccess('Usuario', [])).toEqual({ mdk: true, aurelia: false })
  })

  it('opens the Aurelia panel only with the Aurelia SaaS unit', () => {
    expect(resolveUnitAccess('Usuario', ['MDK', 'Aurelia SaaS'])).toEqual({ mdk: true, aurelia: true })
    expect(resolveUnitAccess('Usuario', ['Aurelia'])).toEqual({ mdk: false, aurelia: false })
    expect(resolveUnitAccess('Usuario', ['MDK', 'Aurelia'])).toEqual({ mdk: true, aurelia: false })
  })

  it('keeps Aurelia SaaS-only users inside the panel', () => {
    const access = resolveUnitAccess('Usuario', ['Aurelia SaaS'])
    expect(isDashboardPathAllowed('/dashboard/aurelia', access)).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/aurelia/clientes/abc', access)).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/tasks', access)).toBe(false)
    expect(isDashboardPathAllowed('/dashboard/perfil', access)).toBe(true)
    expect(homeForAccess(access)).toBe('/dashboard/aurelia')
  })

  it('keeps MDK-only users out of the panel', () => {
    const access = resolveUnitAccess('Usuario', ['MDK'])
    expect(isDashboardPathAllowed('/dashboard/aurelia', access)).toBe(false)
    expect(isDashboardPathAllowed('/dashboard/aurelia/desarrollo', access)).toBe(false)
    expect(isDashboardPathAllowed('/dashboard/aureliax', access)).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/clients', access)).toBe(true)
    expect(homeForAccess(access)).toBe('/dashboard/conexa')
  })

  it('opens Conectores to every user', () => {
    for (const units of [['MDK'], ['Aurelia SaaS'], ['Aurelia'], []]) {
      const access = resolveUnitAccess('Usuario', units)
      expect(isDashboardPathAllowed('/dashboard/apps', access)).toBe(true)
      expect(isDashboardPathAllowed('/dashboard/apps/google', access)).toBe(true)
    }
    expect(isDashboardPathAllowed('/dashboard/appsx', resolveUnitAccess('Usuario', ['Aurelia SaaS']))).toBe(false)
  })

  it('opens time entries to any unit', () => {
    expect(isDashboardPathAllowed('/dashboard/time', resolveUnitAccess('Usuario', ['Aurelia SaaS']))).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/time', resolveUnitAccess('Usuario', ['MDK']))).toBe(true)
    expect(isDashboardPathAllowed('/dashboard/time', resolveUnitAccess('Usuario', ['Aurelia']))).toBe(false)
  })

  it('sends users without any enabled unit to their profile instead of looping', () => {
    const access = resolveUnitAccess('Usuario', ['Aurelia'])
    expect(homeForAccess(access)).toBe('/dashboard/perfil')
    expect(isDashboardPathAllowed(homeForAccess(access), access)).toBe(true)
  })
})
