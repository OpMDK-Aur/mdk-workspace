import 'server-only'

/** Cuánto se reutiliza una lectura completa del CRM antes de volver a consultarlo. */
export const CRM_CACHE_TTL_MS = 3 * 60_000

type Entry = { at: number; promise: Promise<unknown> }

// Vive en la memoria de cada instancia del servidor: varias visitas, pestañas o
// personas dentro del TTL comparten una sola lectura, y las simultáneas
// esperan la misma promesa en lugar de lanzar otra.
const store = new Map<string, Entry>()

export function cachedLoad<T>(key: string, load: () => Promise<T>, { ttlMs = CRM_CACHE_TTL_MS, shouldCache = () => true }: { ttlMs?: number; shouldCache?: (value: T) => boolean } = {}): Promise<T> {
  const hit = store.get(key)
  if (hit && Date.now() - hit.at < ttlMs) {
    console.info(`[Aurelia] ${key}: desde caché (${Math.round((Date.now() - hit.at) / 1000)} s)`)
    return hit.promise as Promise<T>
  }

  const started = performance.now()
  const forget = () => { if (store.get(key)?.promise === promise) store.delete(key) }
  const promise: Promise<T> = load().then(
    (value) => {
      console.info(`[Aurelia] ${key}: ${Math.round(performance.now() - started)} ms`)
      if (!shouldCache(value)) forget()
      return value
    },
    (error) => {
      forget()
      throw error
    },
  )
  store.set(key, { at: Date.now(), promise })
  return promise
}

/** Descarta una lectura en caché de esta instancia (por ejemplo, después de escribir en el CRM). */
export function forgetCached(key: string) {
  store.delete(key)
}

/** Mide una lectura puntual y deja en el log su duración y cuántas filas trajo. */
export async function timed<T>(label: string, run: () => Promise<T>, rows: (value: T) => number): Promise<T> {
  const started = performance.now()
  const value = await run()
  console.info(`[Aurelia]   ${label}: ${rows(value).toLocaleString('es-AR')} filas en ${Math.round(performance.now() - started)} ms`)
  return value
}
