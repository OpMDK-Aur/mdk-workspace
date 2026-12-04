'use client'

import { useTransition } from 'react'
import { toast } from 'sonner'
import { Spinner } from '@/components/ui/spinner'
import { setOnboardingProcess } from '@/app/actions/aurelia-followup'
import { ONBOARDING_PROCESSES, onboardingProcessInfo, type OnboardingProcess } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'

const TONE: Record<OnboardingProcess, string> = {
  vpo: 'border-border bg-muted text-muted-foreground',
  npo: 'border-primary/40 bg-primary/10 text-primary',
}

/** Etiqueta de solo lectura (lista y tarjetas del directorio). */
export function OnboardingProcessBadge({ process, className }: { process: OnboardingProcess | null; className?: string }) {
  if (!process) return null
  const info = onboardingProcessInfo(process)
  return (
    <span title={info.description} className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-semibold leading-none tracking-wide', TONE[process], className)}>
      {info.label}
      <span className="sr-only"> ({info.description})</span>
    </span>
  )
}

/**
 * Selector VPO / NPO de la ficha. Tocar el que está marcado lo desmarca.
 */
export function OnboardingProcessControl({ client, process, ready, onChanged }: { client: { id: string; name: string }; process: OnboardingProcess | null; ready: boolean; onChanged: () => Promise<unknown> }) {
  const [pending, startTransition] = useTransition()

  const choose = (next: OnboardingProcess | null) =>
    startTransition(async () => {
      const result = await setOnboardingProcess({ clientId: client.id, clientName: client.name, proceso: next })
      if (result.error) {
        toast.error(result.error)
        return
      }
      await onChanged()
      toast.success(next ? `Marcado como ${onboardingProcessInfo(next).label}: ${onboardingProcessInfo(next).description.toLowerCase()}` : 'Proceso de onboarding sin definir')
    })

  return (
    <div className="flex items-center gap-2">
      <div role="radiogroup" aria-label="Proceso de onboarding" className="inline-flex rounded-md border p-0.5">
        {ONBOARDING_PROCESSES.map((option) => {
          const selected = process === option.id
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              title={option.description}
              disabled={!ready || pending}
              onClick={() => choose(selected ? null : option.id)}
              className={cn(
                'rounded px-2.5 py-1 text-xs font-semibold tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60',
                selected ? (option.id === 'npo' ? 'bg-primary text-primary-foreground' : 'bg-foreground text-background') : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {option.label}
              <span className="sr-only"> ({option.description})</span>
            </button>
          )
        })}
      </div>
      {pending && <Spinner />}
    </div>
  )
}
