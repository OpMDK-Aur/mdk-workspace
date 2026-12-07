'use client'

import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { OnboardingStage } from '@/lib/aurelia/onboarding-shared'

export function stagesSummary(selected: string[], stages: OnboardingStage[]) {
  if (selected.length === 0) return 'Todas las etapas'
  if (selected.length === 1) return stages.find((stage) => stage.id === selected[0])?.name ?? '1 etapa'
  const missing = stages.filter((stage) => !selected.includes(stage.id))
  if (missing.length === 1) return `Todas menos ${missing[0].name}`
  return `${selected.length} etapas`
}

/** Elegir varias etapas; sin ninguna marcada no se filtra. */
export function StageMultiSelect({ stages, selected, onChange }: { stages: OnboardingStage[]; selected: string[]; onChange: (stageIds: string[]) => void }) {
  const id = useId()
  const allIds = stages.map((stage) => stage.id)
  const toggle = (stageId: string, checked: boolean) => {
    // Sin selección se ven todas marcadas: destildar una deja marcadas las demás.
    const current = selected.length === 0 ? allIds : selected
    const next = checked ? [...current, stageId] : current.filter((item) => item !== stageId)
    // Todas (o ninguna) marcadas equivale a no filtrar.
    onChange(next.length === allIds.length ? [] : allIds.filter((item) => next.includes(item)))
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 w-full justify-between font-normal" aria-label={`Etapas de onboarding: ${stagesSummary(selected, stages)}`}>
          <span className="truncate">{stagesSummary(selected, stages)}</span>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-64 flex-col gap-1 p-2">
        {stages.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">No hay etapas cargadas.</p>
        ) : (
          <>
            <ul className="flex max-h-64 flex-col overflow-y-auto">
              {stages.map((stage) => {
                const checked = selected.length === 0 || selected.includes(stage.id)
                return (
                  <li key={stage.id}>
                    <Label htmlFor={`${id}-${stage.id}`} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm font-normal hover:bg-muted">
                      <Checkbox
                        id={`${id}-${stage.id}`}
                        checked={checked}
                        onCheckedChange={(value) => toggle(stage.id, value === true)}
                      />
                      {stage.name}
                    </Label>
                  </li>
                )
              })}
            </ul>
            <div className="flex items-center justify-between gap-2 border-t px-2 pt-2">
              <p className="text-xs text-muted-foreground">Destildá las que querés excluir.</p>
              <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => onChange([])} disabled={selected.length === 0}>Todas</Button>
            </div>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}
