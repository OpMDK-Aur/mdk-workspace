export type BusinessUnit = 'MDK' | 'Aurelia' | 'Aurelia SaaS'

export const BUSINESS_UNITS: BusinessUnit[] = ['MDK', 'Aurelia', 'Aurelia SaaS']

/** Unidad que habilita el panel de Customer Success de Aurelia (/dashboard/aurelia). */
export const AURELIA_SAAS_UNIT: BusinessUnit = 'Aurelia SaaS'

export type UnitAccess = { mdk: boolean; aurelia: boolean }

export const AURELIA_HOME = '/dashboard/aurelia'
export const MDK_HOME = '/dashboard/conexa'
/** Para quien no tiene ninguna unidad habilitada: solo su perfil. */
export const NO_UNIT_HOME = '/dashboard/perfil'

/**
 * Acceso según `colaboradores.unidades_negocio` (Master ve todo).
 * - MDK: unidad "MDK". Si la columna está vacía se asume MDK para no cortar a nadie.
 * - Panel de Aurelia: unidad "Aurelia SaaS". La unidad "Aurelia" es otra cosa y
 *   no habilita el panel.
 */
export function resolveUnitAccess(roleName: string | null | undefined, unidades: string[] | null | undefined): UnitAccess {
  if (roleName === 'Master') return { mdk: true, aurelia: true }
  const units = unidades?.length ? unidades : ['MDK']
  return { mdk: units.includes('MDK'), aurelia: units.includes(AURELIA_SAAS_UNIT) }
}

/** Páginas para todos los usuarios, tengan la unidad que tengan. */
const SHARED_PATHS = ['/dashboard/perfil', '/dashboard/apps']
/** Páginas de cualquier unidad: cada una muestra solo lo de las unidades del usuario. */
export const TIME_ENTRIES_PATH = '/dashboard/time'
const ANY_UNIT_PATHS = [TIME_ENTRIES_PATH]

const matches = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`)

export function isDashboardPathAllowed(pathname: string, access: UnitAccess): boolean {
  if (SHARED_PATHS.some((path) => matches(pathname, path))) return true
  if (ANY_UNIT_PATHS.some((path) => matches(pathname, path))) return access.mdk || access.aurelia
  const isAureliaPath = pathname === AURELIA_HOME || pathname.startsWith(`${AURELIA_HOME}/`)
  return isAureliaPath ? access.aurelia : access.mdk
}

export function homeForAccess(access: UnitAccess) {
  return access.mdk ? MDK_HOME : access.aurelia ? AURELIA_HOME : NO_UNIT_HOME
}
