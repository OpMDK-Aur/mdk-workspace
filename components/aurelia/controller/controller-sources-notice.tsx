import { AlertTriangle, Info } from 'lucide-react'
import { ERROR_STATUSES, type ControllerActivityData, type ControllerConfigData, type SourceStatus } from '@/lib/aurelia/controller-shared'
import { formatDateTime, windowLabel } from './controller-ui'

const SOURCE_LABELS: Record<string, string> = {
  sofia: 'Agentes Sofía (agent_conversationals)',
  lucas: 'Agente Lucas (agent_conversation_analysis)',
  lucasResults: 'Ejecuciones de Lucas (agent_conversation_analysis_result)',
  lucasOpportunities: 'Creación automática de oportunidades (agent_conversation_analysis_opportunities)',
  devices: 'Dispositivos WhatsApp Web (gowa_devices)',
  messages: 'Mensajes (messages)',
  opportunities: 'Oportunidades automáticas (opportunities)',
}

export function ControllerSourcesNotice({ config, activity, analyzing }: { config: ControllerConfigData; activity: ControllerActivityData | null; analyzing: boolean }) {
  const sources: [string, SourceStatus][] = [...Object.entries(config.sources), ...(activity?.available ? Object.entries(activity.sources) : [])]
  const errors = sources.filter(([, status]) => !status.ok)
  const truncated = sources.filter(([, status]) => status.truncated)

  return (
    <div className="flex flex-col gap-2">
      {errors.length > 0 || (activity && !activity.available) ? (
        <div role="alert" className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <ul className="flex flex-col gap-1">
            {activity && !activity.available ? <li>{activity.message}</li> : null}
            {errors.map(([key, status]) => (
              <li key={key}>
                <span className="font-medium">{SOURCE_LABELS[key] ?? key}:</span> {status.error}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span className="text-pretty">
          {analyzing
            ? 'Recorriendo los mensajes de la ventana en lotes de 1.000, de a uno por vez.'
            : activity?.available
              ? `Mensajes analizados: ${activity.scannedMessages.toLocaleString('es-AR')} de las últimas ${windowLabel(activity.hours)} (${formatDateTime(activity.generatedAt)}).`
              : 'La configuración de agentes y WhatsApp ya está cargada. Las alertas de errores de envío, WhatsApp Web y uso se calculan al analizar los mensajes.'}
          {truncated.length > 0
            ? ` Se alcanzó el límite de lectura en: ${truncated.map(([key]) => SOURCE_LABELS[key] ?? key).join(', ')}${activity?.available && activity.coveredFrom && activity.sources.messages.truncated ? `; los mensajes cubren desde ${formatDateTime(activity.coveredFrom)}` : ''}.`
            : ''}
        </span>
      </p>
      {activity?.available && Object.keys(activity.statusCounts).length > 0 ? (
        <p className="pl-6 text-xs text-muted-foreground">
          Estados de mensajes vistos:{' '}
          {Object.entries(activity.statusCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([status, count]) => `${status} (${count.toLocaleString('es-AR')})`)
            .join(', ')}
          . Cuentan como error: {ERROR_STATUSES.join(', ')}.
        </p>
      ) : null}
    </div>
  )
}
