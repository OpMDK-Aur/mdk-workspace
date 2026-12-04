'use client'

import { useState, useTransition } from 'react'
import { Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { setSubscriptionState } from '@/app/actions/aurelia-followup'
import { SUBSCRIPTION_STATES, derivedSubscriptionState, formatDay, subscriptionStateLabel, type OnboardingFollowup, type SubscriptionState } from '@/lib/aurelia/followup-shared'
import type { AureliaClient } from '@/lib/aurelia/metrics'
import { cn } from '@/lib/utils'

const AUTO = 'auto'

/** Estado de suscripción que se muestra: el del equipo si eligió uno, si no el de Aurelia. */
export function effectiveSubscription(client: AureliaClient, followup: OnboardingFollowup | undefined) {
  const manual = followup?.estadoSuscripcion ?? null
  const state = manual ?? derivedSubscriptionState(client.status)
  return {
    state,
    manual,
    label: subscriptionStateLabel(state),
    /** Solo cuenta si el cliente pidió la cancelación. */
    cancelAt: state === 'solicita_cancelacion' ? followup?.fechaCancelacion ?? null : null,
  }
}

export const SUBSCRIPTION_TONE: Record<SubscriptionState, string> = {
  activo: '',
  trial: '',
  en_configuracion: 'border-chart-3/40 bg-chart-3/10 text-chart-3',
  inactivo: 'text-muted-foreground',
  solicita_cancelacion: 'border-destructive/40 bg-destructive/10 text-destructive',
  solicita_bajar_plan: 'border-status-amarillo/40 bg-status-amarillo/10 text-status-amarillo',
  solicita_subir_plan: 'border-status-verde/40 bg-status-verde/10 text-status-verde',
}

type Props = { client: AureliaClient; followup: OnboardingFollowup | undefined; ready: boolean; onChanged: () => Promise<unknown> }

function useSave({ client, followup, onChanged }: Props) {
  const [pending, startTransition] = useTransition()
  const save = (estado: SubscriptionState | null, fechaCancelacion: string | null, done?: () => void) =>
    startTransition(async () => {
      const result = await setSubscriptionState({ clientId: client.id, clientName: client.name, estado, fechaCancelacion })
      if (result.error) {
        toast.error(result.error)
        return
      }
      await onChanged()
      done?.()
    })
  return { pending, save, current: followup?.fechaCancelacion ?? null }
}

/** Campos editables para la grilla de la pestaña Suscripción (van dentro del <dl>). */
export function SubscriptionStateFields(props: Props) {
  const { client, followup, ready } = props
  const { pending, save, current } = useSave(props)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(current ?? '')
  const { state, manual } = effectiveSubscription(client, followup)
  const derived = derivedSubscriptionState(client.status)
  const disabled = !ready || pending

  return (
    <>
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground" id={`estado-suscripcion-${client.id}`}>Estado de suscripción</dt>
        <dd>
          <Select
            value={manual ?? AUTO}
            disabled={disabled}
            onValueChange={(value) => {
              const next = value === AUTO ? null : (value as SubscriptionState)
              save(next, current, () => toast.success(`Estado de suscripción: ${subscriptionStateLabel(next ?? derived)}`))
            }}
          >
            <SelectTrigger aria-labelledby={`estado-suscripcion-${client.id}`} className={cn('-ml-2 h-8 w-auto gap-2 border-transparent px-2 text-sm font-medium shadow-none hover:bg-muted', SUBSCRIPTION_TONE[state])}>
              <SelectValue />
              {pending && <Spinner />}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={AUTO}>{`Según Aurelia (${subscriptionStateLabel(derived)})`}</SelectItem>
              <SelectSeparator />
              {SUBSCRIPTION_STATES.map((option) => (
                <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </dd>
      </div>

      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-muted-foreground">Cancelación</dt>
        <dd>
          <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setDraft(current ?? '') }}>
            <PopoverTrigger asChild>
              <button
                type="button"
                disabled={disabled}
                className={cn('group -ml-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-medium tabular-nums hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60', !current && 'text-muted-foreground')}
              >
                {current ? formatDay(current) : 'Cargar'}
                <Pencil className="size-3 opacity-0 transition-opacity group-hover:opacity-60" aria-hidden="true" />
                <span className="sr-only">Fecha de cancelación</span>
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64">
              <form className="flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); save(manual, draft || null, () => setOpen(false)) }}>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`cancelacion-${client.id}`}>Fecha de cancelación</Label>
                  <Input id={`cancelacion-${client.id}`} type="date" value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus />
                  <p className="text-xs text-muted-foreground">Se muestra en la cabecera mientras el estado sea &quot;Solicita cancelación&quot;.</p>
                </div>
                <div className="flex justify-between gap-2">
                  <Button type="button" variant="ghost" size="sm" disabled={pending || !current} onClick={() => save(manual, null, () => setOpen(false))}>Borrar</Button>
                  <Button type="submit" size="sm" disabled={pending}>{pending && <Spinner />}Guardar</Button>
                </div>
              </form>
            </PopoverContent>
          </Popover>
        </dd>
      </div>
    </>
  )
}
