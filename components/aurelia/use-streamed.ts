'use client'

import { useEffect, useState } from 'react'

/**
 * Valor de una promesa que llega por streaming desde el servidor. Mientras no
 * se resuelve devuelve `fallback`, así la pantalla ya se puede usar y no pierde su
 * estado (filtros, pestaña) cuando llegan los datos.
 */
export function useStreamed<T>(promise: Promise<T>, fallback: T): { value: T; loading: boolean } {
  const [state, setState] = useState<{ promise: Promise<T>; value: T } | null>(null)
  useEffect(() => {
    let active = true
    promise.then((value) => { if (active) setState({ promise, value }) })
    return () => { active = false }
  }, [promise])
  return state?.promise === promise ? { value: state.value, loading: false } : { value: fallback, loading: true }
}
