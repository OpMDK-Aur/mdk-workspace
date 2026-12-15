'use client'

import { Briefcase } from 'lucide-react'
import { toast } from 'sonner'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { setClientRubro } from '@/app/actions/aurelia-followup'
import { RUBROS, emptyFollowup, type OnboardingFollowup } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'
import { useAureliaFollowup } from '../use-aurelia-followup'

const NONE = '__sin_rubro__'

/**
 * Rubro del cliente, para elegir de `RUBROS`. Se ve al instante y vuelve atrás si no se pudo guardar.
 * Un rubro que ya no está en la lista se sigue mostrando como opción.
 */
export function RubroSelect({ client, rubro, size = 'default', className }: { client: { id: string; name: string }; rubro: string | null; size?: 'sm' | 'default'; className?: string }) {
  const followup = useAureliaFollowup()
  const followupReady = followup.data?.available ? followup.data : null
  const legacy = rubro && !(RUBROS as readonly string[]).includes(rubro) ? rubro : null

  const choose = async (value: string) => {
    if (!followupReady) return
    const next = value === NONE ? null : value
    if (next === rubro) return
    const patch = (item: OnboardingFollowup) => ({ ...item, rubro: next })
    const exists = followupReady.followups.some((item) => item.clientId === client.id)
    const optimistic = {
      ...followupReady,
      followups: exists
        ? followupReady.followups.map((item) => (item.clientId === client.id ? patch(item) : item))
        : [...followupReady.followups, patch(emptyFollowup(client.id, client.name))],
    }
    try {
      await followup.mutate(
        async () => {
          const result = await setClientRubro({ clientId: client.id, clientName: client.name, rubro: next })
          if (result.error) throw new Error(result.error)
          return optimistic
        },
        { optimisticData: optimistic, rollbackOnError: true, revalidate: true },
      )
      toast.success(next ? `${client.name}: rubro ${next}` : `${client.name}: sin rubro`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el rubro.')
    }
  }

  return (
    <Select value={rubro ?? NONE} onValueChange={choose} disabled={!followupReady}>
      <SelectTrigger
        size={size}
        onClick={(event) => event.stopPropagation()}
        aria-label={`Rubro de ${client.name}: ${rubro ?? 'sin cargar'}. Cambiar rubro`}
        className={cn('min-w-0 gap-1.5', size === 'sm' ? 'h-7 px-2 text-xs' : 'w-56', !rubro && 'text-muted-foreground', className)}
      >
        <Briefcase className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <SelectValue placeholder="Rubro" />
      </SelectTrigger>
      <SelectContent onClick={(event) => event.stopPropagation()}>
        <SelectItem value={NONE}>Sin rubro</SelectItem>
        <SelectSeparator />
        {legacy && <SelectItem value={legacy}>{`${legacy} (ya no está en la lista)`}</SelectItem>}
        {RUBROS.map((item) => (
          <SelectItem key={item} value={item}>{item}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
