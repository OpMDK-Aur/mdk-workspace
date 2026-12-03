'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { AlertTriangle, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AureliaDataset } from '@/lib/aurelia/metrics'
import type { AureliaOnboardingData } from '@/lib/aurelia/onboarding-shared'
import { emptyClientActivity, emptyClientConfig, type ControllerConfigData } from '@/lib/aurelia/controller-shared'
import { DEFAULT_FILTERS, QUICK_VIEWS, buildDirectoryRows, matchesFilters, sortRows, type DirectoryFilters, type QuickView } from '@/lib/aurelia/client-directory'
import { ControllerSourceErrors } from '../controller/controller-sources-notice'
import { ClientDirectoryFilters } from './client-directory-filters'
import { ClientDirectoryTable } from './client-directory-table'
import { MaterialSymbolsStylesheet } from './client-signals'
import { DirectoryHelp } from './directory-help'
import { MessageAnalysisControl, useMessageAnalysis } from './message-analysis'
import type { ClientActions } from './use-client-actions'

type Props = {
  dataset: Extract<AureliaDataset, { available: true }>
  onboarding: AureliaOnboardingData
  config: ControllerConfigData | { available: false; message: string }
  /** Onboarding y configuración llegan después de la tabla; mientras tanto no son un error. */
  loading?: { onboarding: boolean; config: boolean }
  initialView: QuickView
  actions: ClientActions
}

export function ClientDirectory({ dataset, onboarding, config, loading, initialView, actions }: Props) {
  const [view, setView] = useState<QuickView>(initialView)
  const [filters, setFilters] = useState<DirectoryFilters>(DEFAULT_FILTERS)
  const [moreOpen, setMoreOpen] = useState(false)
  const deferredFilters = useDeferredValue(filters)
  const analysis = useMessageAnalysis()
  const configReady = 'byClient' in config ? config : null

  const stages = useMemo(() => (onboarding.available ? [...onboarding.stages].sort((a, b) => a.position - b.position) : []), [onboarding])

  const rows = useMemo(
    () =>
      buildDirectoryRows({
        clients: dataset.clients,
        onboarding,
        configByClient: configReady?.byClient ?? null,
        activityByClient: analysis.ready?.byClient ?? null,
        activityHours: analysis.ready?.hours ?? null,
        emptyConfig: emptyClientConfig,
        emptyActivity: emptyClientActivity,
      }),
    [dataset.clients, onboarding, configReady, analysis.ready],
  )

  const filtered = useMemo(() => rows.filter((row) => matchesFilters(row, deferredFilters)), [rows, deferredFilters])
  const counts = useMemo(() => Object.fromEntries(QUICK_VIEWS.map((item) => [item.id, filtered.filter(item.test).length])) as Record<QuickView, number>, [filtered])
  const visible = useMemo(() => sortRows(filtered.filter(QUICK_VIEWS.find((item) => item.id === view)?.test ?? (() => true))), [filtered, view])

  return (
    <div className="flex flex-col gap-4">
      <MaterialSymbolsStylesheet />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Vistas rápidas">
          {QUICK_VIEWS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={view === item.id}
              onClick={() => setView(item.id)}
              className={cn(
                'flex items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                view === item.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {item.label}
              <span className={cn('tabular-nums', view === item.id ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{counts[item.id]}</span>
            </button>
          ))}
        </div>
        <MessageAnalysisControl analysis={analysis} compact />
      </div>

      <ClientDirectoryFilters filters={filters} onChange={setFilters} stages={stages} currency={dataset.currency} open={moreOpen} onOpenChange={setMoreOpen} />

      {(loading?.config || loading?.onboarding) && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          {loading.config && loading.onboarding ? 'Cargando estado de los agentes y onboarding...' : loading.config ? 'Cargando estado de los agentes...' : 'Cargando onboarding...'}
          {' '}Las señales y vistas rápidas se completan al terminar.
        </p>
      )}
      {loading?.config ? null : configReady ? (
        <ControllerSourceErrors config={configReady} activity={analysis.activity} />
      ) : (
        <p className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          {'message' in config ? config.message : 'No se pudo cargar el estado de los agentes.'}
        </p>
      )}
      {!onboarding.available && !loading?.onboarding && <p className="text-xs text-muted-foreground">Onboarding no disponible: {onboarding.message}</p>}

      <div className="-mb-2 flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          <span className="font-medium tabular-nums text-foreground">{visible.length}</span> de {rows.length} clientes
        </p>
        <DirectoryHelp config={configReady} activity={analysis.activity} analyzing={analysis.analyzing} />
      </div>

      <ClientDirectoryTable
        rows={visible}
        stages={stages}
        currency={dataset.currency}
        configLoaded={Boolean(configReady)}
        actions={{
          runningClientId: actions.running?.clientId ?? null,
          timerPending: actions.time.pending,
          onToggleTimer: (row) => actions.toggleTimer({ id: row.client.id, name: row.client.name }),
          onNewTask: actions.newTask ? (row) => actions.newTask?.({ id: row.client.id, name: row.client.name }) : null,
          onComment: actions.openFollowup ? (row) => actions.openFollowup?.({ id: row.client.id, name: row.client.name }) : null,
        }}
      />
    </div>
  )
}
