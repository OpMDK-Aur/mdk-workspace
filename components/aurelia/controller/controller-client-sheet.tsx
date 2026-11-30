'use client'

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { STATUS_LABELS } from '@/lib/aurelia/metrics'
import { cn } from '@/lib/utils'
import type { ControllerRow } from './controller-table'
import type { CrmLinkTemplates } from '@/lib/aurelia/crm-links'
import { HealthBadge, SEVERITY_CLASS, formatDateTime, windowLabel } from './controller-ui'
import { ControllerCrmLinks } from './controller-crm-links'

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b py-2 text-sm last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      <dl className="rounded-lg border px-3">{children}</dl>
    </section>
  )
}

const yesNo = (value: boolean) => (value ? 'Sí' : 'No')

export function ControllerClientSheet({
  row,
  crmLinks,
  activityHours,
  onClose,
}: {
  row: ControllerRow | null
  crmLinks: CrmLinkTemplates
  activityHours: number | null
  onClose: () => void
}) {
  return (
    <Sheet open={Boolean(row)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-6 overflow-y-auto sm:max-w-md">
        {row ? (
          <>
            <SheetHeader>
              <SheetTitle className="text-balance">{row.client.name}</SheetTitle>
              <SheetDescription>
                {row.client.planName ?? 'Sin plan'} · {STATUS_LABELS[row.client.status]}
                {row.client.email ? ` · ${row.client.email}` : ''}
              </SheetDescription>
              <HealthBadge health={row.health} />
              <ControllerCrmLinks templates={crmLinks} target={row.client} supportContactId={row.supportContactId} />
            </SheetHeader>

            <div className="flex flex-col gap-6 px-4 pb-6">
              <section className="flex flex-col gap-2" aria-label="Alertas del cliente">
                {row.alerts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin alertas.</p>
                ) : (
                  row.alerts.map((item) => (
                    <div key={item.code} className={cn('rounded-lg border p-3 text-sm', SEVERITY_CLASS[item.severity])}>
                      <p className="font-semibold">{item.title}</p>
                      <p className="leading-relaxed text-foreground">{item.detail}</p>
                    </div>
                  ))
                )}
              </section>

              <Group title="Sofía">
                <Field label="Agentes" value={row.config.sofia.total} />
                <Field label="Activos (sin archivar)" value={row.config.sofia.active} />
                <Field label="Archivados" value={row.config.sofia.archived} />
                <Field label="Última configuración" value={formatDateTime(row.config.sofia.lastConfigAt)} />
              </Group>

              <Group title="Lucas">
                <Field label="Configurado" value={yesNo(row.config.lucas.configured)} />
                <Field label="Activo" value={yesNo(row.config.lucas.active)} />
                <Field label="Smart tags" value={`${yesNo(row.config.lucas.tags)} · ${formatDateTime(row.config.lucas.tagsAt)}`} />
                <Field label="Movimiento de opps" value={`${yesNo(row.config.lucas.opportunitiesMove)} · ${formatDateTime(row.config.lucas.opportunitiesAt)}`} />
                <Field label="Scoring / temperatura" value={`${yesNo(row.config.lucas.qualify)} · ${formatDateTime(row.config.lucas.qualifyAt)}`} />
                <Field label="Crea oportunidades" value={yesNo(row.config.lucas.autoOpportunities)} />
              </Group>

              <Group title="WhatsApp Web">
                <Field label="Dispositivos" value={row.config.devices.total} />
                <Field label="Conectados (open)" value={row.config.devices.open} />
                {Object.entries(row.config.devices.states).map(([state, count]) => (
                  <Field key={state} label={`Estado "${state}"`} value={count} />
                ))}
              </Group>

              <Group title={activityHours ? `Mensajes · últimas ${windowLabel(activityHours)}` : 'Mensajes'}>
                {row.activity ? (
                  <>
                    <Field label="Recibidos" value={row.activity.inbound} />
                    <Field label="Enviados por Sofía" value={row.activity.sofiaSent} />
                    <Field label="Salientes totales" value={row.activity.outbound} />
                    <Field label="Desde WhatsApp Web (externos)" value={row.activity.external} />
                    <Field label="Con error de envío" value={row.activity.failed} />
                    <Field label="Oportunidades automáticas" value={row.activity.autoOpportunities} />
                    <Field label="Último recibido" value={formatDateTime(row.activity.lastInboundAt)} />
                    <Field label="Último de Sofía" value={formatDateTime(row.activity.lastSofiaAt)} />
                    <Field label="Último externo" value={formatDateTime(row.activity.lastExternalAt)} />
                    <Field label="Último error" value={formatDateTime(row.activity.lastFailedAt)} />
                  </>
                ) : (
                  <p className="py-2 text-sm text-muted-foreground">Analizá los mensajes para ver la actividad.</p>
                )}
              </Group>
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
