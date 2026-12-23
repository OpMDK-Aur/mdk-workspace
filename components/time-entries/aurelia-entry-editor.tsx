'use client'

import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { SearchCombobox } from '@/components/time-tracking/search-combobox'
import { useAureliaClientOptions } from '@/components/aurelia/use-aurelia-time'
import { AURELIA_TASK_TYPE_GROUPS, formatDuration, todayInArgentina, type AureliaTimeEntry } from '@/lib/aurelia/time-shared'

const hourOf = (value: string) => new Date(value).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Argentina/Buenos_Aires' })
const minutesOf = (hour: string) => {
  const [h, m] = hour.split(':').map(Number)
  return h * 60 + m
}

export type EntryUpdate = { clientId: string; clientName: string; descripcion?: string; tipoTarea: string; fecha: string; inicio: string; fin: string }

/** Formulario para corregir una entrada terminada de Aurelia. */
export function AureliaEntryEditor({ entry, pending, onClose, onSave }: { entry: AureliaTimeEntry; pending: boolean; onClose: () => void; onSave: (input: EntryUpdate) => Promise<boolean> }) {
  const { data: clientOptions, isLoading: clientsLoading } = useAureliaClientOptions()
  const [clientId, setClientId] = useState(entry.clientId)
  const [tipoTarea, setTipoTarea] = useState(entry.tipoTarea ?? '')
  const [descripcion, setDescripcion] = useState(entry.descripcion ?? '')
  const [fecha, setFecha] = useState(entry.fecha)
  const [inicio, setInicio] = useState(hourOf(entry.iniciadoEn))
  const [fin, setFin] = useState(entry.finalizadoEn ? hourOf(entry.finalizadoEn) : '')

  // El cliente actual puede no estar en la lista del CRM (renombrado o borrado): se conserva igual.
  const options = useMemo(() => {
    const list = clientOptions ?? []
    return list.some((option) => option.id === entry.clientId) ? list : [{ id: entry.clientId, label: entry.clientName ?? 'Cliente actual', email: null }, ...list]
  }, [clientOptions, entry.clientId, entry.clientName])
  const clientName = options.find((option) => option.id === clientId)?.label ?? entry.clientName ?? ''

  const durationMinutes = inicio && fin ? minutesOf(fin) - minutesOf(inicio) : 0
  const error = !tipoTarea ? 'Elegí el tipo de tarea.' : durationMinutes <= 0 ? 'La hora de fin tiene que ser posterior a la de inicio.' : null

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (error) return
    if (await onSave({ clientId, clientName, descripcion, tipoTarea, fecha, inicio, fin })) onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar entrada</DialogTitle>
          <DialogDescription>Corregí el cliente, la tarea o el horario. El horario es de Argentina.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label>Cliente</Label>
            <SearchCombobox
              options={options}
              value={clientId}
              onChange={(value) => value && setClientId(value)}
              placeholder={clientsLoading ? 'Cargando...' : 'Cliente de Aurelia'}
              searchPlaceholder="Buscar cliente del CRM..."
              emptyText="Sin resultados"
              className="w-full"
              renderOption={(option) => <span className="truncate">{option.label}</span>}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="aurelia-edit-task">Tipo de tarea</Label>
            <Select value={tipoTarea} onValueChange={setTipoTarea}>
              <SelectTrigger id="aurelia-edit-task" className="w-full">
                <SelectValue placeholder="Elegí el tipo de tarea" />
              </SelectTrigger>
              <SelectContent>
                {AURELIA_TASK_TYPE_GROUPS.map((group) => (
                  <SelectGroup key={group.prefix}>
                    <SelectLabel>{group.label}</SelectLabel>
                    {group.types.map((type) => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="aurelia-edit-description">Descripción</Label>
            <Textarea id="aurelia-edit-description" value={descripcion} onChange={(event) => setDescripcion(event.target.value)} maxLength={500} rows={2} />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="aurelia-edit-date">Fecha</Label>
              <Input id="aurelia-edit-date" type="date" value={fecha} max={todayInArgentina()} onChange={(event) => event.target.value && setFecha(event.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="aurelia-edit-start">Inicio</Label>
              <Input id="aurelia-edit-start" type="time" value={inicio} onChange={(event) => setInicio(event.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="aurelia-edit-end">Fin</Label>
              <Input id="aurelia-edit-end" type="time" value={fin} onChange={(event) => setFin(event.target.value)} required aria-invalid={durationMinutes <= 0 || undefined} />
            </div>
          </div>
          <p className={error ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'} role={error ? 'alert' : undefined}>
            {error ?? `Duración: ${formatDuration(durationMinutes * 60)}`}
          </p>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
            <Button type="submit" disabled={pending || Boolean(error)}>Guardar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
