import type { SWRResponse } from 'swr'
import { AURELIA_SUPABASE_PAUSED, pausedData } from '@/lib/aurelia/supabase-pause'

export { AURELIA_SUPABASE_PAUSED }

/**
 * Con la pausa activa el hook no pide nada (su clave es null) y devuelve el
 * aviso de pausa como dato, así las pantallas muestran el motivo en lugar de
 * quedarse cargando.
 */
export function withPause<T extends { available: boolean }>(swr: SWRResponse<T>): SWRResponse<T> {
  if (!AURELIA_SUPABASE_PAUSED) return swr
  return {
    data: pausedData as unknown as T,
    error: undefined,
    isLoading: false,
    isValidating: false,
    mutate: (async () => pausedData as unknown as T) as SWRResponse<T>['mutate'],
  }
}
