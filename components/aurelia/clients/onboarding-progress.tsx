import { cn } from '@/lib/utils'
import { formatDate } from '@/lib/aurelia/metrics'
import { STALLED_AFTER_DAYS, type OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import type { ClientOnboarding } from '@/lib/aurelia/client-directory'

const days = (value: number | null) => (value === null ? '—' : value === 1 ? '1 día' : `${value} días`)

export function OnboardingProgress({ onboarding, stages }: { onboarding: ClientOnboarding; stages: OnboardingStage[] }) {
  if (onboarding.state === 'none') return <span className="text-xs text-muted-foreground">Sin oportunidad de onboarding</span>

  const current = onboarding.stageIndex
  const stageName = onboarding.match?.stage?.name ?? 'Etapa desconocida'
  const completed = onboarding.state === 'completed'

  return (
    <div className="flex min-w-40 flex-col gap-1.5" title={current !== null ? `Etapa ${current + 1} de ${stages.length}: ${stageName}` : stageName}>
      <div className="flex gap-0.5" aria-hidden="true">
        {stages.map((stage, index) => (
          <span
            key={stage.id}
            className={cn('h-1.5 flex-1 rounded-full', current !== null && index <= current ? 'bg-primary' : 'bg-muted', current === index && !completed && 'ring-2 ring-primary/25')}
          />
        ))}
      </div>
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <span className={cn('truncate', completed ? 'text-muted-foreground' : 'text-foreground')}>{stageName}</span>
        {!completed && (
          <span className={cn('shrink-0 tabular-nums', onboarding.stalled ? 'font-medium text-status-amarillo' : 'text-muted-foreground')}>
            {onboarding.stalled ? 'Trabado · ' : ''}
            {days(onboarding.daysInStage)}
          </span>
        )}
      </div>
    </div>
  )
}

export function OnboardingStepper({ onboarding, stages }: { onboarding: ClientOnboarding; stages: OnboardingStage[] }) {
  if (onboarding.state === 'none') {
    return <p className="text-sm text-muted-foreground">No encontré una oportunidad para este cliente en el embudo de onboarding de la cuenta AURELIA.</p>
  }
  const current = onboarding.stageIndex
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {stages.map((stage, index) => {
        const state = current === null ? 'pending' : index < current ? 'done' : index === current ? 'current' : 'pending'
        return (
          <li
            key={stage.id}
            aria-current={state === 'current' ? 'step' : undefined}
            className={cn(
              'flex flex-col gap-0.5 rounded-lg border px-3 py-2 text-xs',
              state === 'current' && 'border-primary bg-primary/10',
              state === 'done' && 'border-primary/30 text-muted-foreground',
              state === 'pending' && 'text-muted-foreground',
            )}
          >
            <span className="text-sm font-medium text-foreground">{stage.name}</span>
            {state === 'done' ? 'Completada' : state === 'pending' ? 'Pendiente' : onboarding.state === 'completed' ? 'Completado' : `Hace ${days(onboarding.daysInStage)}`}
          </li>
        )
      })}
    </ol>
  )
}

export function onboardingSummary(onboarding: ClientOnboarding, stages: OnboardingStage[]) {
  if (onboarding.state === 'none') return null
  const position = onboarding.stageIndex !== null ? `Etapa ${onboarding.stageIndex + 1} de ${stages.length}` : 'Etapa desconocida'
  const since = onboarding.match?.stageAt ? ` · desde ${formatDate(onboarding.match.stageAt)}` : ''
  const stalled = onboarding.stalled ? ` · más de ${STALLED_AFTER_DAYS} días en la misma etapa` : ''
  return `${position}${since}${stalled}`
}
