'use client'

import { useId, useState, useTransition } from 'react'
import { Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { saveOnboardingFollowup } from '@/app/actions/aurelia-followup'
import { NPS_MAX, NPS_MIN, emptyFollowup, formatDay, latestSurvey, npsCategory, type OnboardingFollowup, type Survey } from '@/lib/aurelia/followup-shared'
import { cn } from '@/lib/utils'
import { NPS_LABELS, NpsScoreBadge } from '../nps-score-badge'

const ORDINALS = ['Primera', 'Segunda', 'Tercera', 'Cuarta']
const SCORES = Array.from({ length: NPS_MAX - NPS_MIN + 1 }, (_, index) => NPS_MIN + index)

type Client = { id: string; name: string }

function SurveyForm({ index, survey, onCancel, onSave, pending }: { index: number; survey: Survey; onCancel: () => void; onSave: (next: Survey) => void; pending: boolean }) {
  const id = useId()
  const [fecha, setFecha] = useState(survey.fecha ?? '')
  const [nota, setNota] = useState<number | null>(survey.nota)
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        onSave({ fecha: fecha || null, nota })
      }}
    >
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-fecha`}>Fecha</Label>
          <Input id={`${id}-fecha`} type="date" value={fecha} onChange={(event) => setFecha(event.target.value)} className="w-44" />
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Nota</legend>
          <div className="flex gap-1.5" role="radiogroup" aria-label={`Nota de la ${ORDINALS[index].toLowerCase()} encuesta`}>
            {SCORES.map((score) => (
              <button
                key={score}
                type="button"
                role="radio"
                aria-checked={nota === score}
                onClick={() => setNota(nota === score ? null : score)}
                className={cn(
                  'flex size-9 items-center justify-center rounded-md border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  nota === score ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted',
                )}
              >
                {score}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="text-xs text-muted-foreground">
        {nota === null ? 'Sin nota: tocá un número para cargarla.' : `${NPS_LABELS[npsCategory(nota)]} · tocá el número de nuevo para quitarla.`}
      </p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending && <Spinner />}
          Guardar
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}

/** Encuestas NPS del cliente: resumen y las cuatro encuestas, editables una por una. */
export function ClientSurveys({ client, followup, ready, onChanged }: { client: Client; followup: OnboardingFollowup | undefined; ready: boolean; onChanged: () => Promise<unknown> }) {
  const [editing, setEditing] = useState<number | null>(null)
  const [pending, startTransition] = useTransition()
  const current = followup ?? emptyFollowup(client.id, client.name)
  const answered = current.encuestas.filter((survey) => survey.nota !== null)
  const latest = latestSurvey(current)
  const average = answered.length ? answered.reduce((sum, survey) => sum + (survey.nota ?? 0), 0) / answered.length : null

  const save = (index: number, next: Survey) => {
    startTransition(async () => {
      // Se manda el seguimiento completo con solo esta encuesta cambiada, así las demás notas y fechas se conservan.
      const encuestas = current.encuestas.map((survey, position) => (position === index ? next : survey))
      const result = await saveOnboardingFollowup({ clientId: client.id, clientName: client.name, primeraReunion: current.primeraReunion, cierreOnboarding: current.cierreOnboarding, encuestas })
      if (result.error) {
        toast.error(result.error)
        return
      }
      await onChanged()
      setEditing(null)
      toast.success(`${ORDINALS[index]} encuesta guardada`)
    })
  }

  if (!ready) return <p className="text-sm text-muted-foreground">Cargando encuestas...</p>

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-medium">Satisfacción</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="flex flex-wrap gap-x-10 gap-y-4">
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">Última nota</dt>
              <dd className="flex items-center gap-2 text-sm font-medium">
                <NpsScoreBadge nota={latest?.nota ?? null} />
                {latest?.nota !== undefined && latest?.nota !== null ? NPS_LABELS[npsCategory(latest.nota)] : 'Sin respuesta'}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">Promedio</dt>
              <dd className="text-2xl font-semibold tabular-nums">{average === null ? '—' : average.toLocaleString('es-AR', { maximumFractionDigits: 1 })}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">Respondidas</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {answered.length}
                <span className="text-sm font-normal text-muted-foreground"> de {current.encuestas.length}</span>
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <ol className="flex flex-col gap-2" aria-label="Encuestas">
        {current.encuestas.map((survey, index) => (
          <li key={index} className={cn('rounded-lg border bg-card p-4', latest?.index === index && 'border-primary/40')}>
            {editing === index ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm font-medium">{ORDINALS[index]} encuesta</p>
                <SurveyForm index={index} survey={survey} pending={pending} onCancel={() => setEditing(null)} onSave={(next) => save(index, next)} />
              </div>
            ) : (
              <div className="flex items-center gap-4">
                <NpsScoreBadge nota={survey.nota} className="size-9 text-sm" />
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium">
                    {ORDINALS[index]} encuesta
                    {latest?.index === index && <span className="ml-2 text-xs font-normal text-primary">Última</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {survey.nota === null ? 'Sin nota' : NPS_LABELS[npsCategory(survey.nota)]} · {survey.fecha ? formatDay(survey.fecha) : 'Sin fecha'}
                  </span>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setEditing(index)} disabled={editing !== null || pending}>
                  <Pencil className="size-4" aria-hidden="true" />
                  {survey.nota === null && !survey.fecha ? 'Cargar' : 'Editar'}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">Notas de 1 a 5: 5 es promotor, 4 pasivo y de 1 a 3 detractor. Son las mismas que se ven en la tabla de onboarding.</p>
    </div>
  )
}
