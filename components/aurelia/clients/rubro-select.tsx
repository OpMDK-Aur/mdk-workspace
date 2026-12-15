'use client'

import { useMemo, useState } from 'react'
import { Briefcase, Check, ChevronDown, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { createClientRubro, setClientRubro } from '@/app/actions/aurelia-followup'
import { MAX_RUBRO_CHARS, allRubros, cleanRubroName, emptyFollowup, sameRubro, type AureliaFollowupData, type OnboardingFollowup } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'
import { useAureliaFollowup } from '../use-aurelia-followup'

type Ready = Extract<AureliaFollowupData, { available: true }>

/** Seguimiento con el rubro del cliente cambiado (y el rubro nuevo en la lista, si se creó). */
function withRubro(data: Ready, client: { id: string; name: string }, rubro: string | null, created?: string) {
  const patch = (item: OnboardingFollowup) => ({ ...item, rubro })
  const exists = data.followups.some((item) => item.clientId === client.id)
  return {
    ...data,
    followups: exists ? data.followups.map((item) => (item.clientId === client.id ? patch(item) : item)) : [...data.followups, patch(emptyFollowup(client.id, client.name))],
    rubros: created ? [...(data.rubros ?? []), created] : data.rubros,
  }
}

/**
 * Rubro del cliente: se busca en la lista y, si no está, se crea desde el mismo
 * listado y queda disponible para todos los clientes. Se ve al instante y vuelve
 * atrás si no se pudo guardar.
 */
export function RubroSelect({ client, rubro, size = 'default', className }: { client: { id: string; name: string }; rubro: string | null; size?: 'sm' | 'default'; className?: string }) {
  const followup = useAureliaFollowup()
  const ready = followup.data?.available ? followup.data : null
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  const options = useMemo(() => {
    const list = allRubros(ready?.rubros)
    return rubro && !list.some((item) => sameRubro(item, rubro)) ? [rubro, ...list] : list
  }, [ready?.rubros, rubro])
  const typed = cleanRubroName(search)
  const canCreate = typed !== null && !options.some((item) => sameRubro(item, typed))

  const save = async (next: string | null, create = false) => {
    setOpen(false)
    setSearch('')
    if (!ready || (!create && next === rubro)) return
    const optimistic = withRubro(ready, client, next, create && next ? next : undefined)
    try {
      await followup.mutate(
        async () => {
          if (create && next) {
            const result = await createClientRubro({ clientId: client.id, clientName: client.name, nombre: next })
            if (result.error) throw new Error(result.error)
            return withRubro(ready, client, result.rubro, result.rubro ?? undefined)
          }
          const result = await setClientRubro({ clientId: client.id, clientName: client.name, rubro: next })
          if (result.error) throw new Error(result.error)
          return optimistic
        },
        { optimisticData: optimistic, rollbackOnError: true, revalidate: true },
      )
      toast.success(create ? `Rubro "${next}" creado y asignado a ${client.name}` : next ? `${client.name}: rubro ${next}` : `${client.name}: sin rubro`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo guardar el rubro.')
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setSearch('') }}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={!ready}
          onClick={(event) => event.stopPropagation()}
          aria-label={`Rubro de ${client.name}: ${rubro ?? 'sin cargar'}. Cambiar rubro`}
          className={cn('min-w-0 justify-between gap-1.5 font-normal', size === 'sm' ? 'h-7 px-2 text-xs' : 'h-9 w-56', !rubro && 'text-muted-foreground', className)}
        >
          <Briefcase className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1 truncate text-left">{rubro ?? 'Rubro'}</span>
          <ChevronDown className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-0" align="start" onClick={(event) => event.stopPropagation()}>
        <Command>
          <CommandInput
            value={search}
            onValueChange={(value) => setSearch(value.slice(0, MAX_RUBRO_CHARS))}
            placeholder="Buscar o crear rubro"
            aria-label="Buscar o crear rubro"
            onKeyDown={(event) => {
              // Enter sin coincidencias crea el rubro; durante la composición (IME) es para confirmar el texto.
              if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return
              const matches = options.some((item) => item.toLowerCase().includes(search.trim().toLowerCase()))
              if (canCreate && !matches) {
                event.preventDefault()
                void save(typed, true)
              }
            }}
          />
          <CommandList>
            <CommandEmpty>{canCreate ? 'No está en la lista.' : 'Escribí el nombre del rubro.'}</CommandEmpty>
            {canCreate && (
              <>
                <CommandGroup forceMount>
                  <CommandItem forceMount value={`__crear__ ${typed}`} onSelect={() => void save(typed, true)}>
                    <Plus className="size-4" aria-hidden="true" />
                    <span className="truncate">{`Crear "${typed}"`}</span>
                  </CommandItem>
                </CommandGroup>
                <CommandSeparator />
              </>
            )}
            <CommandGroup>
              <CommandItem value="__sin_rubro__" onSelect={() => void save(null)}>
                <Check className={cn('size-4', rubro ? 'opacity-0' : 'opacity-100')} aria-hidden="true" />
                Sin rubro
              </CommandItem>
              {options.map((item) => (
                <CommandItem key={item} value={item} onSelect={() => void save(item)}>
                  <Check className={cn('size-4', rubro && sameRubro(item, rubro) ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                  <span className="truncate">{item}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
