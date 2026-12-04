'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Spinner } from '@/components/ui/spinner'
import { setOnboardingStage } from '@/app/actions/aurelia-onboarding'
import { cn } from '@/lib/utils'
import { formatDate } from '@/lib/aurelia/metrics'
import { STALLED_AFTER_DAYS, isClosedLost, opportunityStatusLabel, type OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import type { ClientOnboarding } from '@/lib/aurelia/client-directory'

const days = (value: number | null) => (value === null ? '—' : value === 1 ? '1 día' : `${value} días`)

export function OnboardingProgress({ onboarding, stages }: { onboarding: ClientOnboarding; stages: OnboardingStage[] }) {
  if (onboarding.state === 'none') return <span className="text-xs text-muted-foreground">Sin oportunidad de onboarding</span>

  const current = onboarding.stageIndex
  const stageName = onboarding.match?.stage?.name ?? 'Etapa desconocida'
  const lost = isClosedLost(onboarding.match?.status ?? null)
  const completed = onboarding.state === 'completed' && !lost

  return (
    <div className="flex min-w-40 flex-col gap-1.5" title={current !== null ? `Etapa ${current + 1} de ${stages.length}: ${stageName}` : stageName}>
      <div className="flex gap-0.5" aria-hidden="true">
        {stages.map((stage, index) => (
          <span
            key={stage.id}
            className={cn('h-1.5 flex-1 rounded-full', current !== null && index <= current ? (lost ? 'bg-muted-foreground/40' : 'bg-primary') : 'bg-muted', current === index && !completed && !lost && 'ring-2 ring-primary/25')}
          />
        ))}
      </div>
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className={cn('truncate', completed || lost ? 'text-muted-foreground' : 'text-foreground')}>{stageName}</span>
        {lost ? (
          <span className="shrink-0 font-medium text-destructive">{opportunityStatusLabel(onboarding.match?.status ?? null)}</span>
        ) : !completed && (
          <span className={cn('shrink-0 tabular-nums', onboarding.stalled ? 'font-medium text-status-amarillo' : 'text-muted-foreground')}>
            {onboarding.stalled ? 'Trabado · ' : ''}
            {days(onboarding.daysInStage)}
          </span>
        )}
      </div>
    </div>
  )
}

export function OnboardingStepper({ onboarding, stages, editable = false }: { onboarding: ClientOnboarding; stages: OnboardingStage[]; editable?: boolean }) {
  const router = useRouter()
  const [target, setTarget] = useState<OnboardingStage | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  if (onboarding.state === 'none') {
    return <p className="text-sm text-muted-foreground">No encontré una oportunidad para este cliente en el embudo de onboarding de la cuenta AURELIA.</p>
  }
  const current = onboarding.stageIndex
  const opportunityId = onboarding.match?.id ?? null
  const canEdit = editable && opportunityId !== null && savingId === null

  const confirm = async () => {
    if (!target || !opportunityId) return
    const stage = target
    setTarget(null)
    setSavingId(stage.id)
    const result = await setOnboardingStage(opportunityId, stage.id)
    if (result.error) {
      toast.error(result.error)
      setSavingId(null)
      return
    }
    toast.success(`Etapa cambiada a ${stage.name}.`)
    startTransition(() => {
      router.refresh()
      setSavingId(null)
    })
  }

  return (
    <>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {stages.map((stage, index) => {
          const state = current === null ? 'pending' : index < current ? 'done' : index === current ? 'current' : 'pending'
          const label = state === 'done' ? 'Completada' : state === 'pending' ? 'Pendiente' : onboarding.state === 'completed' ? 'Completado' : `Hace ${days(onboarding.daysInStage)}`
          const tile = cn(
            'flex h-full w-full flex-col gap-0.5 rounded-lg border px-3 py-2 text-left text-xs',
            state === 'current' && 'border-primary bg-primary/10',
            state === 'done' && 'border-primary/30 text-muted-foreground',
            state === 'pending' && 'text-muted-foreground',
          )
          const content = (
            <>
              <span className="flex items-center justify-between gap-2 text-sm font-medium text-foreground">
                {stage.name}
                {savingId === stage.id && <Spinner className="size-3.5" />}
              </span>
              {savingId === stage.id ? 'Guardando…' : label}
            </>
          )
          return (
            <li key={stage.id} aria-current={state === 'current' ? 'step' : undefined}>
              {editable && state !== 'current' ? (
                <button
                  type="button"
                  onClick={() => setTarget(stage)}
                  disabled={!canEdit}
                  className={cn(tile, 'transition-colors hover:border-primary/60 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-70')}
                  aria-label={`Mover a ${stage.name}`}
                >
                  {content}
                </button>
              ) : (
                <div className={tile}>{content}</div>
              )}
            </li>
          )
        })}
      </ol>

      <AlertDialog open={target !== null} onOpenChange={(open) => !open && setTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Mover a {target?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se cambia la etapa de onboarding del cliente en el CRM de Aurelia
              {onboarding.match?.stage?.name ? ` (hoy está en ${onboarding.match.stage.name})` : ''}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirm()}>Cambiar etapa</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function onboardingSummary(onboarding: ClientOnboarding, stages: OnboardingStage[]) {
  if (onboarding.state === 'none') return null
  const position = onboarding.stageIndex !== null ? `Etapa ${onboarding.stageIndex + 1} de ${stages.length}` : 'Etapa desconocida'
  const since = onboarding.match?.stageAt ? ` · desde ${formatDate(onboarding.match.stageAt)}` : ''
  const stalled = onboarding.stalled ? ` · más de ${STALLED_AFTER_DAYS} días en la misma etapa` : ''
  return `${position}${since}${stalled}`
}
