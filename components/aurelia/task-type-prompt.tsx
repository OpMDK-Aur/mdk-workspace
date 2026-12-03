'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { AURELIA_TASK_TYPE_GROUPS } from '@/lib/aurelia/time-shared'

type Request = { clientName: string; resolve: (value: string | null) => void }

let current: Request | null = null
let mounted = 0
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((listener) => listener())
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function settle(value: string | null) {
  const request = current
  current = null
  emit()
  request?.resolve(value)
}

/**
 * Pide el tipo de tarea antes de iniciar o cargar tiempo. Resuelve con el tipo
 * elegido, o null si se cancela o no hay ningún selector montado.
 */
export function requestTaskType(clientName: string): Promise<string | null> {
  if (mounted === 0) return Promise.resolve(null)
  current?.resolve(null)
  return new Promise((resolve) => {
    current = { clientName, resolve }
    emit()
  })
}

/** Se monta una sola vez, junto a la barra del timer de Aurelia. */
export function AureliaTaskTypePrompt() {
  const request = useSyncExternalStore(subscribe, () => current, () => null)

  useEffect(() => {
    mounted += 1
    return () => {
      mounted -= 1
      if (mounted === 0) settle(null)
    }
  }, [])

  return (
    <Dialog open={request !== null} onOpenChange={(open) => { if (!open) settle(null) }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tipo de tarea</DialogTitle>
          <DialogDescription>{request ? `¿Qué tipo de tarea vas a hacer en ${request.clientName}?` : ''}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto">
          {AURELIA_TASK_TYPE_GROUPS.map((group) => (
            <div key={group.prefix} role="group" aria-labelledby={`tipo-${group.prefix}`} className="flex flex-col gap-1.5">
              <p id={`tipo-${group.prefix}`} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{group.label}</p>
              {group.types.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => settle(type)}
                  className="rounded-md border bg-card px-3 py-2 text-left text-sm text-foreground transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {type}
                </button>
              ))}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
