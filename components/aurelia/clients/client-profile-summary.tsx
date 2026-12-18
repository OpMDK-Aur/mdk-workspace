'use client'

import { ListPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { isClosedLost, opportunityStatusLabel, type OnboardingStage } from '@/lib/aurelia/onboarding-shared'
import type { ControllerAlert } from '@/lib/aurelia/controller-shared'
import type { DirectoryRow, SignalKey } from '@/lib/aurelia/client-directory'
import { SEVERITY_CLASS, formatDateTime, windowLabel } from '../controller/controller-ui'
import { SignalIcon } from './client-signals'
import { MessageAnalysisControl, type MessageAnalysis } from './message-analysis'
import { OnboardingStepper, onboardingSummary } from './onboarding-progress'
import { Assignee } from './assignee'
import { formatDays } from '@/lib/aurelia/onboarding-duration'

const SIGNAL_FOR_ALERT: Partial<Record<ControllerAlert['code'], SignalKey>> = {
  whatsapp_desconectado: 'channel',
  sofia_desactivada: 'agents',
  lucas_inactivo: 'agents',
  lucas_sin_ejecucion: 'agents',
  errores_envio: 'errors',
  whatsapp_web_externo: 'waweb',
}

const TASK_TITLE: Partial<Record<ControllerAlert['code'], string>> = {
  whatsapp_desconectado: 'Reconectar WhatsApp',
  errores_envio: 'Revisar errores de envío',
  whatsapp_web_externo: 'Pasar al cliente de WhatsApp Web a Aurelia',
  sofia_desactivada: 'Reactivar Sofía',
  sofia_sin_actividad: 'Revisar por qué Sofía no responde',
  sin_mensajes: 'Revisar cliente sin mensajes',
  lucas_inactivo: 'Reactivar Lucas',
  lucas_sin_ejecucion: 'Revisar ejecuciones de Lucas',
  sin_sofia: 'Configurar Sofía',
}

const yesNo = (value: boolean) => (value ? 'Sí' : 'No')

function Fields({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <dl className="flex flex-col">
      {items.map(([label, value]) => (
        <div key={label} className="flex items-baseline justify-between gap-4 border-b py-2 text-sm last:border-b-0">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

type Props = {
  row: DirectoryRow
  stages: OnboardingStage[]
  configLoaded: boolean
  analysis: MessageAnalysis
  onCreateTask: ((titulo: string, descripcion: string) => void) | null
  /** Fechas de inicio y cierre del onboarding (se guardan en MDK, no dependen del CRM). */
  dates?: React.ReactNode
  /** Selector VPO / NPO junto al título. */
  process?: React.ReactNode
}

export function ClientProfileSummary({ row, stages, configLoaded, analysis, onCreateTask, dates, process }: Props) {
  const { config, activity, alerts, onboarding } = row
  const summary = onboardingSummary(onboarding, stages)
  const status = onboarding.match?.status ?? null
  const statusLabel = opportunityStatusLabel(status)
  const lost = isClosedLost(status)

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CardTitle className="text-base font-medium">Onboarding</CardTitle>
            {process}
            <Assignee row={row} />
            {row.onboardingDuration && (
              <span className="text-xs text-muted-foreground" title="De la primera reunión al cierre del onboarding">
                {`Duró ${formatDays(row.onboardingDuration.days)}`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {statusLabel && (
              <span className={cn('rounded-md border px-2 py-0.5 text-xs font-medium', lost ? 'border-destructive/30 bg-destructive/10 text-destructive' : 'bg-muted text-foreground')}>
                Oportunidad {statusLabel.toLowerCase()}
              </span>
            )}
            {summary && <span className={cn('text-xs', onboarding.stalled ? 'font-medium text-status-amarillo' : 'text-muted-foreground')}>{summary}</span>}
            {onboarding.stalled && onCreateTask && (
              <Button variant="outline" size="sm" onClick={() => onCreateTask(`Destrabar onboarding (${onboarding.match?.stage?.name ?? 'etapa actual'})`, summary ?? '')}>
                <ListPlus className="size-4" aria-hidden="true" />
                Crear tarea
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <OnboardingStepper onboarding={onboarding} stages={stages} editable />
          {dates && <div className="border-t pt-4">{dates}</div>}
        </CardContent>
      </Card>

      <section aria-labelledby="profile-alerts-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="profile-alerts-title" className="text-base font-medium">Alertas</h2>
          <MessageAnalysisControl analysis={analysis} compact />
        </div>
        {!configLoaded ? (
          <p className="text-sm text-muted-foreground">No se pudo cargar el estado de los agentes.</p>
        ) : alerts.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            Sin alertas{activity ? '' : ' de configuración. Analizá los mensajes para revisar errores de envío y uso de WhatsApp Web'}.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {alerts.map((item) => {
              const signal = SIGNAL_FOR_ALERT[item.code]
              return (
                <li key={item.code} className={cn('flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3', SEVERITY_CLASS[item.severity])}>
                  <div className="flex min-w-0 items-center gap-3">
                    {signal && <SignalIcon signal={{ key: signal }} />}
                    <div className="flex min-w-0 flex-col">
                      <span className="text-sm font-semibold">{item.title}</span>
                      <span className="text-sm leading-relaxed text-foreground">{item.detail}</span>
                    </div>
                  </div>
                  {onCreateTask && (
                    <Button variant="outline" size="sm" className="bg-card" onClick={() => onCreateTask(TASK_TITLE[item.code] ?? item.title, item.detail)}>
                      <ListPlus className="size-4" aria-hidden="true" />
                      Crear tarea
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {configLoaded && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardHeader><CardTitle className="text-sm font-semibold">Sofía</CardTitle></CardHeader>
            <CardContent>
              <Fields items={[
                ['Agentes', config.sofia.total],
                ['Activos', config.sofia.active],
                ['Archivados', config.sofia.archived],
                ['Última configuración', formatDateTime(config.sofia.lastConfigAt)],
              ]} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm font-semibold">Lucas</CardTitle></CardHeader>
            <CardContent>
              <Fields items={[
                ['Activo', config.lucas.configured ? yesNo(config.lucas.active) : 'No configurado'],
                ['Smart tags', `${yesNo(config.lucas.tags)} · ${formatDateTime(config.lucas.tagsAt)}`],
                ['Movimiento de opps', `${yesNo(config.lucas.opportunitiesMove)} · ${formatDateTime(config.lucas.opportunitiesAt)}`],
                ['Scoring', `${yesNo(config.lucas.qualify)} · ${formatDateTime(config.lucas.qualifyAt)}`],
                ['Crea oportunidades', yesNo(config.lucas.autoOpportunities)],
              ]} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm font-semibold">WhatsApp Web</CardTitle></CardHeader>
            <CardContent>
              <Fields items={[
                ['Dispositivos', config.devices.total],
                ['Conectados', config.devices.open],
                ...Object.entries(config.devices.states).map(([state, count]): [string, React.ReactNode] => [`Estado "${state}"`, count]),
              ]} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-sm font-semibold">{analysis.ready ? `Mensajes · últimas ${windowLabel(analysis.ready.hours)}` : 'Mensajes'}</CardTitle></CardHeader>
            <CardContent>
              {activity ? (
                <Fields items={[
                  ['Recibidos', activity.inbound],
                  ['Enviados por Sofía', activity.sofiaSent],
                  ['Desde WhatsApp Web', activity.external],
                  ['Con error de envío', activity.failed],
                  ['Oportunidades automáticas', activity.autoOpportunities],
                  ['Último recibido', formatDateTime(activity.lastInboundAt)],
                ]} />
              ) : (
                <p className="text-sm text-muted-foreground">Analizá los mensajes para ver la actividad.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
