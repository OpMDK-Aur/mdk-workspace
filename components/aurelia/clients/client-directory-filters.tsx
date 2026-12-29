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
import { ONBOARDING_PROCESSES, ONBOARDING_STATUSES, SUBSCRIPTION_STATES, onboardingStatusLabel, subscriptionStateLabel } from '@/lib/aurelia/followup-shared'
import type { OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import type { ClientHealth } from '@/lib/aurelia/controller-shared'
import { MultiSelect, StageMultiSelect, stagesSummary } from './stage-multi-select'
import {
  ADVANCED_FILTER_KEYS,
  DEFAULT_FILTERS,
  UNASSIGNED,
  isFilterApplied,
  type AdvancedFilterKey,
  type DirectoryFilters,
  type NpsFilter,
  type OnboardingFilter,
  type OnboardingStatusFilter,
  type ProcessFilter,
  type StatusFilter,
} from '@/lib/aurelia/client-directory'
import { cn } from '@/lib/utils'
import { HEALTH_LABEL } from '../controller/controller-ui'

const SUBSCRIPTION_OPTIONS = SUBSCRIPTION_STATES.map((state) => ({ id: state.id, label: state.label }))
const HEALTH_OPTIONS: ClientHealth[] = ['critical', 'warning', 'setup', 'ok']
const HEALTH_DOT: Record<ClientHealth, string> = { critical: 'bg-status-rojo', warning: 'bg-status-amarillo', setup: 'bg-chart-3', ok: 'bg-status-verde' }

const ONBOARDING_OPTIONS: Array<{ value: OnboardingFilter; label: string } | 'separator'> = [
  { value: 'all', label: 'Todos' },
  { value: 'in', label: 'Con oportunidad abierta' },
  { value: 'out', label: 'Sin oportunidad abierta' },
  'separator',
  { value: 'none', label: 'Sin oportunidad de onboarding' },
]

const NPS_OPTIONS: Array<{ value: Exclude<NpsFilter, 'all'>; label: string }> = [
  { value: 'promotor', label: 'Promotores (5)' },
  { value: 'pasivo', label: 'Pasivos (4)' },
  { value: 'detractor', label: 'Detractores (1 a 3)' },
  { value: 'none', label: 'Sin NPS' },
]

type Props = {
  filters: DirectoryFilters
  onChange: (filters: DirectoryFilters) => void
  stages: OnboardingStage[]
  /** Responsables presentes en los datos (ver `assigneeOptions`). */
  assignees: { id: string; label: string }[]
  currency: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

const shortDate = (value: string) => formatDate(`${value}T12:00:00`)

function appliedLabel(key: AdvancedFilterKey, filters: DirectoryFilters, stages: OnboardingStage[], currency: string) {
  switch (key) {
    case 'health':
      return `Estado: ${filters.health === 'all' ? 'todos' : HEALTH_LABEL[filters.health]}`
    case 'subscriptions':
      return `Suscripción: ${filters.subscriptions.length > 2 ? `${filters.subscriptions.length} estados` : filters.subscriptions.map(subscriptionStateLabel).join(' o ')}`
    case 'nps':
      return `NPS: ${NPS_OPTIONS.find((option) => option.value === filters.nps)?.label ?? 'todos'}`
    case 'onboardingStatus':
      return filters.onboardingStatus === 'all' ? 'Onboarding: todos' : filters.onboardingStatus === 'unset' ? 'Onboarding: sin definir' : onboardingStatusLabel(filters.onboardingStatus)
    case 'onboarding': {
      const option = ONBOARDING_OPTIONS.find((item) => item !== 'separator' && item.value === filters.onboarding)
      return `CRM: ${option && option !== 'separator' ? option.label.toLowerCase() : filters.onboarding}`
    }
    case 'process':
      return filters.process === 'none' ? 'Sin VPO / NPO' : `Proceso: ${filters.process.toUpperCase()}`
    case 'stageIds':
      return `Etapas: ${stagesSummary(filters.stageIds, stages)}`
    case 'assignees':
      return `Responsable: ${filters.assignees.map((name) => (name === UNASSIGNED ? 'sin asignar' : name)).join(' o ')}`
    case 'minAmount':
      return `Plan ≥ ${currency} ${filters.minAmount}`
    case 'maxAmount':
      return `Plan ≤ ${currency} ${filters.maxAmount}`
    case 'createdFrom':
      return `Registro desde ${shortDate(filters.createdFrom)}`
    case 'createdTo':
      return `Registro hasta ${shortDate(filters.createdTo)}`
    case 'activatedFrom':
      return `Activación desde ${shortDate(filters.activatedFrom)}`
    case 'activatedTo':
      return `Activación hasta ${shortDate(filters.activatedTo)}`
    case 'churnedFrom':
      return `Baja desde ${shortDate(filters.churnedFrom)}`
    case 'churnedTo':
      return `Baja hasta ${shortDate(filters.churnedTo)}`
  }
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={htmlFor} className="text-xs font-normal text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}

function DateRange({ label, from, to, onFrom, onTo }: { label: string; from: string; to: string; onFrom: (value: string) => void; onTo: (value: string) => void }) {
  const id = useId()
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-xs text-muted-foreground">{label}</legend>
      <div className="grid grid-cols-2 gap-2">
        <Label htmlFor={`${id}-from`} className="sr-only">{`${label} desde`}</Label>
        <Input id={`${id}-from`} type="date" value={from} max={to || undefined} onChange={(event) => onFrom(event.target.value)} className="h-9" />
        <Label htmlFor={`${id}-to`} className="sr-only">{`${label} hasta`}</Label>
        <Input id={`${id}-to`} type="date" value={to} min={from || undefined} onChange={(event) => onTo(event.target.value)} className="h-9" />
      </div>
    </fieldset>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  )
}

export function ClientDirectoryFilters({ filters, onChange, stages, assignees, currency, open, onOpenChange }: Props) {
  const id = useId()
  const set = <K extends keyof DirectoryFilters>(key: K, value: DirectoryFilters[K]) => onChange({ ...filters, [key]: value })
  const applied = ADVANCED_FILTER_KEYS.filter((key) => isFilterApplied(filters, key))
  const clearAdvanced = () => onChange({ ...filters, ...Object.fromEntries(ADVANCED_FILTER_KEYS.map((key) => [key, DEFAULT_FILTERS[key]])) })

  const changeSubscriptions = (subscriptions: DirectoryFilters['subscriptions']) => {
    // Los estados elegidos se buscan entre todos: si no, "Inactivo" o "Trial" quedarían ocultos por los otros filtros.
    onChange(subscriptions.length === 0 ? { ...filters, subscriptions } : { ...filters, subscriptions, status: 'all', excludeTrial: false })
  }

  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={filters.search} onChange={(event) => set('search', event.target.value)} placeholder="Buscar por nombre o email" className="h-9 pl-9" aria-label="Buscar por nombre o email" />
        </div>

        <Select value={filters.status} onValueChange={(value) => set('status', value as StatusFilter)}>
          <SelectTrigger className="h-9 w-40" aria-label="Activos o bajas">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">Solo activos</SelectItem>
            <SelectItem value="churned">Solo bajas</SelectItem>
            <SelectItem value="all">Activos y bajas</SelectItem>
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2 px-1">
          <Switch id="clients-exclude-trial" checked={filters.excludeTrial} onCheckedChange={(checked) => set('excludeTrial', checked)} />
          <Label htmlFor="clients-exclude-trial" className="text-sm font-normal">Excluir trial</Label>
        </div>

        <CollapsibleTrigger asChild>
          <Button variant={open ? 'secondary' : 'outline'} size="sm" className="h-9">
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filtros
            {applied.length > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums">{applied.length}</span>}
          </Button>
        </CollapsibleTrigger>
      </div>

      <CollapsibleContent>
        <div className="flex flex-col gap-5 rounded-lg border bg-card p-4">
          <Group title="Cliente">
            <Field label="Estado del cliente" htmlFor={`${id}-health`}>
              <Select value={filters.health} onValueChange={(value) => set('health', value as DirectoryFilters['health'])}>
                <SelectTrigger id={`${id}-health`} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectSeparator />
                  {HEALTH_OPTIONS.map((health) => (
                    <SelectItem key={health} value={health}>
                      <span className={cn('size-2 rounded-full', HEALTH_DOT[health])} aria-hidden="true" />
                      {HEALTH_LABEL[health]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Onboarding" htmlFor={`${id}-onboarding-status`}>
              <Select value={filters.onboardingStatus} onValueChange={(value) => set('onboardingStatus', value as OnboardingStatusFilter)}>
                <SelectTrigger id={`${id}-onboarding-status`} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectSeparator />
                  {ONBOARDING_STATUSES.map((status) => (
                    <SelectItem key={status.id} value={status.id}>
                      {status.label}
                      <span className="text-muted-foreground">{`· ${status.description}`}</span>
                    </SelectItem>
                  ))}
                  <SelectItem value="unset">
                    Sin definir
                    <span className="text-muted-foreground">· sin VPO / NPO</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Estado de suscripción" htmlFor={`${id}-subscription`}>
              <MultiSelect id={`${id}-subscription`} options={SUBSCRIPTION_OPTIONS} selected={filters.subscriptions} onChange={changeSubscriptions} all="Todas" plural="estados" label="Estado de suscripción" />
            </Field>
            <Field label="Último NPS" htmlFor={`${id}-nps`}>
              <Select value={filters.nps} onValueChange={(value) => set('nps', value as NpsFilter)}>
                <SelectTrigger id={`${id}-nps`} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectSeparator />
                  {NPS_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </Group>

          <Group title="Onboarding">
            <Field label="Pipeline del CRM" htmlFor={`${id}-onboarding`}>
              <Select value={filters.onboarding} onValueChange={(value) => set('onboarding', value as OnboardingFilter)}>
                <SelectTrigger id={`${id}-onboarding`} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ONBOARDING_OPTIONS.map((option, index) =>
                    option === 'separator' ? <SelectSeparator key={`separator-${index}`} /> : <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>,
                  )}
                </SelectContent>
              </Select>
            </Field>
            <Field label="VPO / NPO" htmlFor={`${id}-process`}>
              <Select value={filters.process} onValueChange={(value) => set('process', value as ProcessFilter)}>
                <SelectTrigger id={`${id}-process`} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectSeparator />
                  {ONBOARDING_PROCESSES.map((item) => (
                    <SelectItem key={item.id} value={item.id}>{`${item.label} · ${item.description.toLowerCase()}`}</SelectItem>
                  ))}
                  <SelectItem value="none">Sin VPO / NPO</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Responsable">
              <MultiSelect options={assignees} selected={filters.assignees} onChange={(selected) => set('assignees', selected)} all="Todos" plural="responsables" label="Responsable" />
            </Field>
            <Field label="Etapas de onboarding">
              <StageMultiSelect stages={stages} selected={filters.stageIds} onChange={(stageIds) => set('stageIds', stageIds)} />
            </Field>
          </Group>

          <Group title="Plan y fechas">
            <fieldset className="flex min-w-0 flex-col gap-1.5">
              <legend className="mb-1.5 text-xs text-muted-foreground">{`Monto del plan (${currency} / mes)`}</legend>
              <div className="grid grid-cols-2 gap-2">
                <Input type="number" inputMode="decimal" min={0} value={filters.minAmount} onChange={(event) => set('minAmount', event.target.value)} placeholder="Mín." aria-label="Monto mínimo" className="h-9" />
                <Input type="number" inputMode="decimal" min={0} value={filters.maxAmount} onChange={(event) => set('maxAmount', event.target.value)} placeholder="Máx." aria-label="Monto máximo" className="h-9" />
              </div>
            </fieldset>
            <DateRange label="Fecha de registro" from={filters.createdFrom} to={filters.createdTo} onFrom={(value) => set('createdFrom', value)} onTo={(value) => set('createdTo', value)} />
            <DateRange label="Fecha de activación" from={filters.activatedFrom} to={filters.activatedTo} onFrom={(value) => set('activatedFrom', value)} onTo={(value) => set('activatedTo', value)} />
            <DateRange label="Fecha de baja" from={filters.churnedFrom} to={filters.churnedTo} onFrom={(value) => set('churnedFrom', value)} onTo={(value) => set('churnedTo', value)} />
          </Group>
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
