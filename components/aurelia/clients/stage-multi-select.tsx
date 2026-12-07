'use client'

import { useId } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { OnboardingStage } from '@/lib/aurelia/onboarding-shared'

type Option<T extends string> = { id: T; label: string }

export function multiSummary<T extends string>(selected: T[], options: Option<T>[], { all, plural }: { all: string; plural: string }) {
  if (selected.length === 0) return all
  if (selected.length === 1) return options.find((option) => option.id === selected[0])?.label ?? `1 ${plural}`
  const missing = options.filter((option) => !selected.includes(option.id))
  if (missing.length === 1) return `Todos menos ${missing[0].label}`
  return `${selected.length} ${plural}`
}

/** Elegir varias opciones; sin ninguna marcada (o con todas) no se filtra. */
export function MultiSelect<T extends string>({
  id: idProp,
  options,
  selected,
  onChange,
  all,
  plural,
  label,
}: {
  id?: string
  options: Option<T>[]
  selected: T[]
  onChange: (selected: T[]) => void
  all: string
  plural: string
  label: string
}) {
  const fallbackId = useId()
  const id = idProp ?? fallbackId
  const allIds = options.map((option) => option.id)
  const summary = multiSummary(selected, options, { all, plural })
  const toggle = (value: T, checked: boolean) => {
    // Sin selección se ven todas marcadas: destildar una deja marcadas las demás.
    const current = selected.length === 0 ? allIds : selected
    const next = checked ? [...current, value] : current.filter((item) => item !== value)
    onChange(next.length === allIds.length ? [] : allIds.filter((item) => next.includes(item)))
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button id={id} variant="outline" className="h-9 w-full justify-between font-normal" aria-label={`${label}: ${summary}`}>
          <span className="truncate">{summary}</span>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-64 flex-col gap-1 p-2">
        {options.length === 0 ? (
          <p className="p-2 text-sm text-muted-foreground">No hay opciones cargadas.</p>
        ) : (
          <>
            <ul className="flex max-h-64 flex-col overflow-y-auto">
              {options.map((option) => (
                <li key={option.id}>
                  <Label htmlFor={`${id}-${option.id}`} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm font-normal hover:bg-muted">
                    <Checkbox
                      id={`${id}-${option.id}`}
                      checked={selected.length === 0 || selected.includes(option.id)}
                      onCheckedChange={(value) => toggle(option.id, value === true)}
                    />
                    {option.label}
                  </Label>
                </li>
              ))}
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

const stageOptions = (stages: OnboardingStage[]) => stages.map((stage) => ({ id: stage.id, label: stage.name }))

export const stagesSummary = (selected: string[], stages: OnboardingStage[]) =>
  multiSummary(selected, stageOptions(stages), { all: 'Todas las etapas', plural: 'etapas' })

export function StageMultiSelect({ stages, selected, onChange }: { stages: OnboardingStage[]; selected: string[]; onChange: (stageIds: string[]) => void }) {
  return <MultiSelect options={stageOptions(stages)} selected={selected} onChange={onChange} all="Todas las etapas" plural="etapas" label="Etapas de onboarding" />
}
