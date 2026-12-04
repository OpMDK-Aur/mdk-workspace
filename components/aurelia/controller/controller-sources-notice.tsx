import { AlertTriangle } from 'lucide-react'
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

type SourcesProps = { config: ControllerConfigData; activity: ControllerActivityData | null }

const allSources = ({ config, activity }: SourcesProps): [string, SourceStatus][] => [
  ...Object.entries(config.sources),
  ...(activity?.available ? Object.entries(activity.sources) : []),
]

/** Fuentes que llegaron incompletas por el límite de lectura. */
export const truncatedSources = (props: SourcesProps) => allSources(props).filter(([, status]) => status.truncated)

/** Errores de lectura: siempre visibles porque las señales de la tabla quedan incompletas. */
export function ControllerSourceErrors(props: SourcesProps) {
  const errors = allSources(props).filter(([, status]) => !status.ok)
  const { activity } = props
  if (errors.length === 0 && !(activity && !activity.available)) return null
  return (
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
  )
}

/** Detalle de qué se leyó y con qué alcance; se muestra a pedido. */
export function ControllerSourcesDetails({ config, activity, analyzing }: SourcesProps & { analyzing: boolean }) {
  const truncated = truncatedSources({ config, activity })
  return (
    <div className="flex flex-col gap-2 text-xs leading-relaxed text-muted-foreground">
      <p className="text-pretty">
        {analyzing
          ? 'Recorriendo los mensajes de la ventana en lotes de 1.000, de a uno por vez.'
          : activity?.available
            ? `Mensajes analizados: ${activity.scannedMessages.toLocaleString('es-AR')} de las últimas ${windowLabel(activity.hours)} (${formatDateTime(activity.generatedAt)}).`
            : 'La configuración de agentes y WhatsApp ya está cargada. Los errores de envío, WhatsApp Web y el uso se calculan al tocar "Analizar mensajes".'}
      </p>
      {truncated.length > 0 && (
        <p className="text-pretty text-status-amarillo">
          {`Se alcanzó el límite de lectura en: ${truncated.map(([key]) => SOURCE_LABELS[key] ?? key).join(', ')}${activity?.available && activity.coveredFrom && activity.sources.messages.truncated ? `; los mensajes cubren desde ${formatDateTime(activity.coveredFrom)}` : ''}.`}
        </p>
      )}
      {activity?.available && Object.keys(activity.statusCounts).length > 0 ? (
        <p className="text-pretty">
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
