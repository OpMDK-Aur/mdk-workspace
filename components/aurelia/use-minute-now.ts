'use client'

import { useEffect, useState } from 'react'

const MINUTE = 60_000

/** Hora actual (ISO) que se actualiza al empezar cada minuto, para saber qué reunión está en curso. */
export function useMinuteNow() {
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => {
    let interval: number | undefined
    const tick = () => setNow(new Date().toISOString())
    const timeout = window.setTimeout(() => {
      tick()
      interval = window.setInterval(tick, MINUTE)
    }, MINUTE - (Date.now() % MINUTE))
    return () => {
      window.clearTimeout(timeout)
      window.clearInterval(interval)
    }
  }, [])
  return now
}
