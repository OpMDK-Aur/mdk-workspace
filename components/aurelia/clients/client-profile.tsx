'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { ArrowLeft, Play, Square } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { STATUS_LABELS, formatDate, formatMoney, type AureliaClient } from '@/lib/aurelia/metrics'
import type { AureliaOnboardingData } from '@/lib/aurelia/onboarding-shared'
import { emptyClientActivity, emptyClientConfig, type ControllerConfigData } from '@/lib/aurelia/controller-shared'
import { buildDirectoryRows } from '@/lib/aurelia/client-directory'
import type { CrmLinkTemplates } from '@/lib/aurelia/crm-links'
import { entrySeconds, formatClock } from '@/lib/aurelia/time-shared'
import { AureliaClientSubscription, AureliaClientTime } from '../aurelia-client-sheet'
import { ControllerCrmLinks } from '../controller/controller-crm-links'
import { ClientHealthControl } from './client-health-control'
import { useChangeClientHealth } from './use-change-health'
import { RubroSelect } from './rubro-select'
import { useNow } from '../use-aurelia-time'
import { MaterialSymbolsStylesheet, SignalList } from './client-signals'
import { ClientProfileFollowup, OnboardingDates } from './client-profile-followup'
import { ClientSurveys } from './client-surveys'
import { ClientProfileSummary } from './client-profile-summary'
import { ClientTranscripts } from './client-transcripts'
import { ClientMeetings } from './client-meetings'
import { useMessageAnalysis } from './message-analysis'
import { useClientActions } from './use-client-actions'
import { SUBSCRIPTION_TONE, SubscriptionStateFields, effectiveSubscription } from './subscription-state'
import { OnboardingProcessControl } from './onboarding-process'
import { formatDay } from '@/lib/aurelia/followup-shared'


type Props = {
  client: AureliaClient
  currency: string
  onboarding: AureliaOnboardingData
  config: ControllerConfigData | { available: false; message: string }
  crmLinks: CrmLinkTemplates
}

export function ClientProfile({ client, currency, onboarding, config, crmLinks }: Props) {
  const actions = useClientActions()
  const changeHealth = useChangeClientHealth()
  const analysis = useMessageAnalysis()
  const configReady = 'byClient' in config ? config : null
  const stages = useMemo(() => (onboarding.available ? [...onboarding.stages].sort((a, b) => a.position - b.position) : []), [onboarding])

  const [row] = useMemo(
    () =>
      buildDirectoryRows({
        clients: [client],
        onboarding,
        configByClient: configReady?.byClient ?? null,
        activityByClient: analysis.ready?.byClient ?? null,
        activityHours: analysis.ready?.hours ?? null,
        emptyConfig: emptyClientConfig,
        emptyActivity: emptyClientActivity,
        followupByClient: actions.followupByClient,
      }),
    [client, onboarding, configReady, analysis.ready, actions.followupByClient],
  )

  const target = { id: client.id, name: client.name }
  const clientFollowup = actions.followupByClient.get(client.id)
  const subscription = effectiveSubscription(client, clientFollowup)
  const runningHere = actions.running?.clientId === client.id
  const now = useNow(runningHere)
  const taskCount = actions.devReady?.tasks.filter((task) => task.clientId === client.id).length ?? 0
  const commentCount = actions.followupReady?.observations.filter((item) => item.clientId === client.id).length ?? 0

  if (!row) return null

  return (
    <div className="flex flex-col gap-6 p-6">
      <MaterialSymbolsStylesheet />

      <Button asChild variant="ghost" size="sm" className="self-start">
        <Link href="/dashboard/aurelia/clientes">
          <ArrowLeft className="size-4" aria-hidden="true" />
          Clientes
        </Link>
      </Button>

      <header className="flex flex-col gap-4 rounded-xl border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-balance text-2xl font-semibold tracking-tight">{client.name}</h1>
              <Badge variant="outline" className={SUBSCRIPTION_TONE[subscription.state]} title={subscription.manual ? 'Estado de suscripción elegido por el equipo' : `Según Aurelia: ${STATUS_LABELS[client.status]}`}>
                {subscription.label}
              </Badge>
              <ClientHealthControl row={row} configLoaded={Boolean(configReady)} onChange={(target, health) => void changeHealth(target, health)} />
              <SignalList signals={row.signals} />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Rubro</span>
              <RubroSelect client={target} rubro={row.rubro} size="sm" />
            </div>
            <p className="text-sm text-muted-foreground">
              {[
                client.planName ?? 'Sin plan',
                client.planMonthlyPrice ? `${formatMoney(client.planMonthlyPrice, currency)} / mes` : null,
                `Registro ${formatDate(client.startedAt)}`,
                client.activatedAt ? `Activación ${formatDate(client.activatedAt)}` : null,
                subscription.cancelAt ? `Cancelación ${formatDay(subscription.cancelAt)}` : null,
                client.churnedAt ? `Baja ${formatDate(client.churnedAt)}` : null,
                row.onboarding.match?.stage ? `Onboarding: ${row.onboarding.match.stage.name}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {runningHere && actions.running && (
              <span className="rounded-md bg-primary/10 px-2.5 py-1.5 font-mono text-sm text-primary tabular-nums" aria-live="polite">
                {formatClock(entrySeconds(actions.running, now))}
              </span>
            )}
            <Button onClick={() => actions.toggleTimer(target)} disabled={actions.time.pending || !actions.time.data?.available}>
              {runningHere ? <Square className="size-4 fill-current" aria-hidden="true" /> : <Play className="size-4 fill-current" aria-hidden="true" />}
              {runningHere ? 'Detener timer' : 'Iniciar timer'}
            </Button>
            <ControllerCrmLinks templates={crmLinks} target={client} supportContactId={row.onboarding.match?.contact.id ?? null} />
          </div>
        </div>
      </header>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Tabs defaultValue="resumen" className="min-w-0 gap-5">
          <TabsList className="h-auto flex-wrap">
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
            <TabsTrigger value="tiempo">Tiempo</TabsTrigger>
            <TabsTrigger value="suscripcion">Suscripción</TabsTrigger>
            <TabsTrigger value="encuestas">Encuestas de satisfacción</TabsTrigger>
          </TabsList>
          <TabsContent value="resumen">
            <ClientProfileSummary
              row={row}
              stages={stages}
              configLoaded={Boolean(configReady)}
              analysis={analysis}
              onCreateTask={actions.newTask ? (titulo, descripcion) => actions.newTask?.(target, { titulo, descripcion }) : null}
              process={<OnboardingProcessControl client={target} process={clientFollowup?.procesoOnboarding ?? null} ready={Boolean(actions.followupReady)} onChanged={() => actions.followup.mutate()} />}
              dates={actions.followupReady ? <OnboardingDates client={target} followup={actions.followupByClient.get(client.id)} onChanged={() => actions.followup.mutate()} /> : null}
            />
          </TabsContent>
          <TabsContent value="tiempo" className="max-w-3xl">
            <AureliaClientTime client={client} time={actions.time} />
          </TabsContent>
          <TabsContent value="suscripcion" className="max-w-3xl">
            <AureliaClientSubscription
              client={client}
              currency={currency}
              extraFields={<SubscriptionStateFields client={client} followup={clientFollowup} ready={Boolean(actions.followupReady)} onChanged={() => actions.followup.mutate()} />}
            />
          </TabsContent>
          <TabsContent value="encuestas" className="max-w-3xl">
            <ClientSurveys client={target} followup={actions.followupByClient.get(client.id)} ready={Boolean(actions.followupReady)} onChanged={() => actions.followup.mutate()} />
          </TabsContent>
        </Tabs>

        <aside aria-label={`Comentarios de ${client.name}${commentCount + taskCount > 0 ? ` (${commentCount + taskCount})` : ''}`}>
          <div className="flex flex-col gap-8">
            <ClientProfileFollowup client={target} actions={actions} />
            <ClientMeetings client={target} />
            <ClientTranscripts client={target} />
          </div>
        </aside>
      </div>

      {actions.dialogs}
    </div>
  )
}
