'use client'

import { useId } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { formatDate } from '@/lib/aurelia/metrics'
import { ONBOARDING_PROCESSES, SUBSCRIPTION_STATES } from '@/lib/aurelia/followup-shared'
import type { OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import type { ClientHealth } from '@/lib/aurelia/controller-shared'
import { ADVANCED_FILTER_KEYS, DEFAULT_FILTERS, type AdvancedFilterKey, type DirectoryFilters, type NpsFilter, type OnboardingFilter, type ProcessFilter, type StatusFilter } from '@/lib/aurelia/client-directory'
import { cn } from '@/lib/utils'
import { HEALTH_LABEL } from '../controller/controller-ui'

const HEALTH_OPTIONS: ClientHealth[] = ['critical', 'warning', 'setup', 'ok']
const HEALTH_DOT: Record<ClientHealth, string> = { critical: 'bg-status-rojo', warning: 'bg-status-amarillo', setup: 'bg-chart-3', ok: 'bg-status-verde' }

const ANY_STAGE = '__any__'

type Props = {
  filters: DirectoryFilters
  onChange: (filters: DirectoryFilters) => void
  stages: OnboardingStage[]
  currency: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

const shortDate = (value: string) => formatDate(`${value}T12:00:00`)

function appliedLabel(key: AdvancedFilterKey, filters: DirectoryFilters, stages: OnboardingStage[], currency: string) {
  const value = filters[key]
  switch (key) {
    case 'minAmount':
      return `Plan ≥ ${currency} ${value}`
    case 'maxAmount':
      return `Plan ≤ ${currency} ${value}`
    case 'createdFrom':
      return `Alta desde ${shortDate(value)}`
    case 'createdTo':
      return `Alta hasta ${shortDate(value)}`
    case 'activatedFrom':
      return `Activación desde ${shortDate(value)}`
    case 'activatedTo':
      return `Activación hasta ${shortDate(value)}`
    case 'churnedFrom':
      return `Baja desde ${shortDate(value)}`
    case 'churnedTo':
      return `Baja hasta ${shortDate(value)}`
    case 'stageId':
      return `Etapa: ${stages.find((stage) => stage.id === value)?.name ?? 'desconocida'}`
  }
}

function DateRange({ label, from, to, onFrom, onTo }: { label: string; from: string; to: string; onFrom: (value: string) => void; onTo: (value: string) => void }) {
  const id = useId()
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-xs text-muted-foreground">{label}</legend>
      <div className="flex items-center gap-2">
        <Label htmlFor={`${id}-from`} className="sr-only">{`${label} desde`}</Label>
        <Input id={`${id}-from`} type="date" value={from} max={to || undefined} onChange={(event) => onFrom(event.target.value)} className="h-9" />
        <Label htmlFor={`${id}-to`} className="sr-only">{`${label} hasta`}</Label>
        <Input id={`${id}-to`} type="date" value={to} min={from || undefined} onChange={(event) => onTo(event.target.value)} className="h-9" />
      </div>
    </fieldset>
  )
}

export function ClientDirectoryFilters({ filters, onChange, stages, currency, open, onOpenChange }: Props) {
  const set = <K extends keyof DirectoryFilters>(key: K, value: DirectoryFilters[K]) => onChange({ ...filters, [key]: value })
  const applied = ADVANCED_FILTER_KEYS.filter((key) => filters[key] !== '')
  const clearAdvanced = () => onChange({ ...filters, ...Object.fromEntries(ADVANCED_FILTER_KEYS.map((key) => [key, ''])) })

  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={filters.search} onChange={(event) => set('search', event.target.value)} placeholder="Buscar por nombre o email" className="h-9 pl-9" aria-label="Buscar por nombre o email" />
        </div>

        <Select value={filters.status} onValueChange={(value) => set('status', value as StatusFilter)}>
          <SelectTrigger className="h-9 w-40" aria-label="Estado de la suscripción">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Solo activos</SelectItem>
            <SelectItem value="churned">Solo bajas</SelectItem>
            <SelectItem value="all">Activos y bajas</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filters.health} onValueChange={(value) => set('health', value as DirectoryFilters['health'])}>
          <SelectTrigger className="h-9 w-48" aria-label="Estado del cliente">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Estado: todos</SelectItem>
            <SelectSeparator />
            {HEALTH_OPTIONS.map((health) => (
              <SelectItem key={health} value={health}>
                <span className={cn('size-2 rounded-full', HEALTH_DOT[health])} aria-hidden="true" />
                {HEALTH_LABEL[health]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={filters.subscription}
          onValueChange={(value) => {
            const subscription = value as DirectoryFilters['subscription']
            // Un estado puntual se busca entre todos: si no, "Inactivo" o "Trial" quedarían ocultos por los otros filtros.
            onChange(subscription === 'all' ? { ...filters, subscription } : { ...filters, subscription, status: 'all', excludeTrial: false })
          }}
        >
          <SelectTrigger className="h-9 w-52" aria-label="Estado de la suscripción en el equipo">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Suscripción: todas</SelectItem>
            <SelectSeparator />
            {SUBSCRIPTION_STATES.map((state) => (
              <SelectItem key={state.id} value={state.id}>{state.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filters.onboarding} onValueChange={(value) => set('onboarding', value as OnboardingFilter)}>
          <SelectTrigger className="h-9 w-56" aria-label="Onboarding">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Onboarding: todos</SelectItem>
            <SelectItem value="in">En onboarding</SelectItem>
            <SelectItem value="out">No están en onboarding</SelectItem>
            <SelectSeparator />
            <SelectItem value="completed">Onboarding completado</SelectItem>
            <SelectItem value="none">Sin oportunidad de onboarding</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filters.process} onValueChange={(value) => set('process', value as ProcessFilter)}>
          <SelectTrigger className="h-9 w-40" aria-label="Proceso de onboarding (VPO / NPO)">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">VPO / NPO: todos</SelectItem>
            <SelectSeparator />
            {ONBOARDING_PROCESSES.map((item) => (
              <SelectItem key={item.id} value={item.id}>{`${item.label} · ${item.description.replace(' de onboarding', '').toLowerCase()}`}</SelectItem>
            ))}
            <SelectItem value="none">Sin VPO / NPO</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filters.nps} onValueChange={(value) => set('nps', value as NpsFilter)}>
          <SelectTrigger className="h-9 w-44" aria-label="Último NPS">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">NPS: todos</SelectItem>
            <SelectSeparator />
            <SelectItem value="promotor">Promotores (5)</SelectItem>
            <SelectItem value="pasivo">Pasivos (4)</SelectItem>
            <SelectItem value="detractor">Detractores (1 a 3)</SelectItem>
            <SelectItem value="none">Sin NPS</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2 px-1">
          <Switch id="clients-exclude-trial" checked={filters.excludeTrial} onCheckedChange={(checked) => set('excludeTrial', checked)} />
          <Label htmlFor="clients-exclude-trial" className="text-sm font-normal">Excluir trial</Label>
        </div>

        <CollapsibleTrigger asChild>
          <Button variant="outline" size="sm" className="h-9">
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Más filtros
            {applied.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">{applied.length}</span>}
          </Button>
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent>
        <div className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2 xl:grid-cols-5">
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs text-muted-foreground">{`Monto del plan (${currency} / mes)`}</legend>
            <div className="flex items-center gap-2">
              <Input type="number" inputMode="decimal" min={0} value={filters.minAmount} onChange={(event) => set('minAmount', event.target.value)} placeholder="Mín." aria-label="Monto mínimo" className="h-9" />
              <Input type="number" inputMode="decimal" min={0} value={filters.maxAmount} onChange={(event) => set('maxAmount', event.target.value)} placeholder="Máx." aria-label="Monto máximo" className="h-9" />
            </div>
          </fieldset>
          <DateRange label="Fecha de alta" from={filters.createdFrom} to={filters.createdTo} onFrom={(value) => set('createdFrom', value)} onTo={(value) => set('createdTo', value)} />
          <DateRange label="Fecha de activación" from={filters.activatedFrom} to={filters.activatedTo} onFrom={(value) => set('activatedFrom', value)} onTo={(value) => set('activatedTo', value)} />
          <DateRange label="Fecha de baja" from={filters.churnedFrom} to={filters.churnedTo} onFrom={(value) => set('churnedFrom', value)} onTo={(value) => set('churnedTo', value)} />
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-xs text-muted-foreground">Etapa de onboarding</legend>
            <Select value={filters.stageId || ANY_STAGE} onValueChange={(value) => set('stageId', value === ANY_STAGE ? '' : value)}>
              <SelectTrigger className="h-9" aria-label="Etapa de onboarding">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY_STAGE}>Todas las etapas</SelectItem>
                {stages.map((stage) => (
                  <SelectItem key={stage.id} value={stage.id}>{stage.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </fieldset>
        </div>
      </CollapsibleContent>

      {applied.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Filtros aplicados">
          {applied.map((key) => {
            const label = appliedLabel(key, filters, stages, currency)
            return (
              <Button key={key} variant="secondary" size="sm" className="h-7 gap-1 rounded-full pr-2 text-xs" onClick={() => set(key, DEFAULT_FILTERS[key])} aria-label={`Quitar filtro ${label}`}>
                {label}
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            )
          })}
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={clearAdvanced}>Limpiar todo</Button>
        </div>
      )}
    </Collapsible>
  )
}
