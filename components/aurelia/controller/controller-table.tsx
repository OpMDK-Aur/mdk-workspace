'use client'

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { STATUS_LABELS, type AureliaClient } from '@/lib/aurelia/metrics'
import type { ClientActivity, ClientConfig, ClientHealth, ControllerAlert } from '@/lib/aurelia/controller-shared'
import type { CrmLinkTemplates } from '@/lib/aurelia/crm-links'
import { AlertPill, HealthBadge, formatRelative } from './controller-ui'
import { ControllerCrmLinks } from './controller-crm-links'

export type ControllerRow = { client: AureliaClient; config: ClientConfig; activity: ClientActivity | null; alerts: ControllerAlert[]; health: ClientHealth; supportContactId: string | null }

const MAX_PILLS = 3

function SofiaCell({ config }: { config: ClientConfig }) {
  const { sofia } = config
  if (sofia.total === 0) return <span className="text-muted-foreground">Sin agente</span>
  return (
    <div className="flex flex-col">
      <span>{sofia.active > 0 ? `${sofia.active} activo${sofia.active === 1 ? '' : 's'}` : 'Inactiva'}</span>
      <span className="text-xs text-muted-foreground">Config. {formatRelative(sofia.lastConfigAt)}</span>
    </div>
  )
}

function LucasCell({ config }: { config: ClientConfig }) {
  const { lucas } = config
  if (!lucas.configured) return <span className="text-muted-foreground">Sin configurar</span>
  if (!lucas.active) return <span>Inactivo</span>
  const modules = [lucas.tags && 'Tags', lucas.opportunitiesMove && 'Mov.', lucas.qualify && 'Scoring', lucas.autoOpportunities && 'Crea opps'].filter(Boolean)
  return (
    <div className="flex flex-col">
      <span>{modules.length > 0 ? modules.join(' · ') : 'Activo sin módulos'}</span>
      <span className="text-xs text-muted-foreground">Últ. ejecución {formatRelative([lucas.tagsAt, lucas.opportunitiesAt, lucas.qualifyAt].filter(Boolean).sort().at(-1) ?? null)}</span>
    </div>
  )
}

function DevicesCell({ config }: { config: ClientConfig }) {
  const { devices } = config
  if (devices.total === 0) return <span className="text-muted-foreground">—</span>
  return (
    <span className={devices.open === 0 ? 'font-medium text-status-rojo' : undefined}>
      {devices.open}/{devices.total} conectado{devices.total === 1 ? '' : 's'}
    </span>
  )
}

function ActivityCell({ activity, loaded }: { activity: ClientActivity | null; loaded: boolean }) {
  if (!loaded || !activity) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex flex-col tabular-nums">
      <span>
        {activity.inbound} recib. · {activity.sofiaSent} Sofía
      </span>
      <span className="text-xs text-muted-foreground">
        {activity.external > 0 ? <span className="text-status-amarillo">{activity.external} externos</span> : '0 externos'} ·{' '}
        {activity.failed > 0 ? <span className="text-status-rojo">{activity.failed} errores</span> : '0 errores'}
      </span>
    </div>
  )
}

export function ControllerTable({
  rows,
  activityLoaded,
  crmLinks,
  onOpen,
}: {
  rows: ControllerRow[]
  activityLoaded: boolean
  crmLinks: CrmLinkTemplates
  onOpen: (row: ControllerRow) => void
}) {
  if (rows.length === 0) {
    return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No hay clientes que coincidan con los filtros.</p>
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cliente</TableHead>
            <TableHead>Estado</TableHead>
            <TableHead>Sofía</TableHead>
            <TableHead>Lucas</TableHead>
            <TableHead>WhatsApp Web</TableHead>
            <TableHead>Mensajes</TableHead>
            <TableHead>Alertas</TableHead>
            <TableHead>
              <span className="sr-only">Acciones en el CRM</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.client.id} className="cursor-pointer" onClick={() => onOpen(row)}>
              <TableCell className="max-w-56">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation()
                    onOpen(row)
                  }}
                  className="flex flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
                >
                  <span className="truncate font-medium">{row.client.name}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {row.client.planName ?? 'Sin plan'} · {STATUS_LABELS[row.client.status]}
                  </span>
                </button>
              </TableCell>
              <TableCell>
                <HealthBadge health={row.health} />
              </TableCell>
              <TableCell className="text-sm">
                <SofiaCell config={row.config} />
              </TableCell>
              <TableCell className="text-sm">
                <LucasCell config={row.config} />
              </TableCell>
              <TableCell className="text-sm">
                <DevicesCell config={row.config} />
              </TableCell>
              <TableCell className="text-sm">
                <ActivityCell activity={row.activity} loaded={activityLoaded} />
              </TableCell>
              <TableCell>
                <div className="flex max-w-72 flex-wrap gap-1">
                  {row.alerts.slice(0, MAX_PILLS).map((item) => (
                    <AlertPill key={item.code} severity={item.severity}>
                      {item.title}
                    </AlertPill>
                  ))}
                  {row.alerts.length > MAX_PILLS ? <span className="text-xs text-muted-foreground">+{row.alerts.length - MAX_PILLS}</span> : null}
                  {row.alerts.length === 0 ? <span className="text-xs text-muted-foreground">Sin alertas</span> : null}
                </div>
              </TableCell>
              <TableCell>
                <ControllerCrmLinks templates={crmLinks} target={row.client} supportContactId={row.supportContactId} compact />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
