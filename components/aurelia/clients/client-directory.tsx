'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { AlertTriangle, Columns3, LayoutGrid, List, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { setClientHealth } from '@/app/actions/aurelia-followup'
import { emptyFollowup, type OnboardingFollowup } from '@/lib/aurelia/followup-shared'
import type { ClientHealth } from '@/lib/aurelia/controller-shared'
import type { DirectoryRow } from '@/lib/aurelia/client-directory'
import { cn } from '@/lib/utils'
import { HEALTH_LABEL } from '../controller/controller-ui'
import { useAureliaFollowup } from '../use-aurelia-followup'
import { ClientDirectoryGrid } from './client-directory-grid'
import { ClientDirectoryBoard } from './client-directory-board'

type Layout = 'list' | 'grid' | 'board'
import type { RowActions } from './client-directory-table'
import type { AureliaDataset } from '@/lib/aurelia/metrics'
import type { AureliaOnboardingData } from '@/lib/aurelia/onboarding-shared'
import { emptyClientActivity, emptyClientConfig, type ControllerConfigData } from '@/lib/aurelia/controller-shared'
import { argentinaDay } from '@/lib/aurelia/calendar'
import { meetingTime } from '@/lib/aurelia/calendar-meetings'
import { useAureliaCalendar } from '../use-aurelia-calendar'
import { useMinuteNow } from '../use-minute-now'
import { CalendarSyncStatus } from './calendar-sync-status'
import { DirectorySummaryCards, ChurnCards } from './client-directory-summary'
import { resolveCalendarPeriod, type PeriodKey } from '@/lib/aurelia/metrics'
import { todayInArgentina } from '@/lib/aurelia/time-shared'
import { DEFAULT_FILTERS, DEFAULT_SORT, QUICK_VIEWS, assigneeOptions, buildDirectoryRows, churnSummary, directorySummary, pendingTasksByClient, upcomingMeetings, matchesFilters, sortRows, type DirectoryFilters, type QuickView, type SortState } from '@/lib/aurelia/client-directory'
import { SortSelect } from './directory-sort'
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
  const [sort, setSort] = useState<SortState>(DEFAULT_SORT)
  const [period, setPeriod] = useState<PeriodKey>('this_month')
  const [customRange, setCustomRange] = useState(() => ({ from: todayInArgentina().slice(0, 8) + '01', to: todayInArgentina() }))
  const [moreOpen, setMoreOpen] = useState(false)
  const deferredFilters = useDeferredValue(filters)
  const [layout, setLayout] = useState<Layout>('board')
  const analysis = useMessageAnalysis()
  const followup = useAureliaFollowup()
  const configReady = 'byClient' in config ? config : null
  const followupReady = followup.data?.available ? followup.data : null
  const followupByClient = useMemo(() => new Map((followupReady?.followups ?? []).map((item) => [item.clientId, item])), [followupReady])
  const devTasks = actions.devReady?.tasks ?? null
  const pendingTasks = useMemo(() => (devTasks ? pendingTasksByClient(devTasks) : null), [devTasks])
  const calendar = useAureliaCalendar()
  const calendarReady = calendar.data?.available ? calendar.data : null
  const now = useMinuteNow()
  const meetingsByClient = useMemo(() => {
    if (!followupReady && !calendarReady) return null
    const extra = (calendarReady?.meetings ?? []).map((meeting) => ({
      clientId: meeting.clientId,
      day: argentinaDay(meeting.start) ?? meeting.start.slice(0, 10),
      time: meetingTime(meeting.start),
      endTime: meetingTime(meeting.end),
      start: new Date(meeting.start).toISOString(),
      end: new Date(meeting.end).toISOString(),
      label: meeting.title,
    }))
    return upcomingMeetings(followupReady?.followups ?? [], argentinaDay(now) ?? '', extra, now)
  }, [followupReady, calendarReady, now])

  const changeHealth = async (row: DirectoryRow, health: ClientHealth | null) => {
    if (!followupReady) {
      toast.error('Todavía se está cargando el seguimiento. Probá de nuevo en unos segundos.')
      return
    }
    const at = new Date().toISOString()
    const patch = (item: OnboardingFollowup) => ({ ...item, estadoManual: health, estadoManualAt: health ? at : null })
    const exists = followupReady.followups.some((item) => item.clientId === row.client.id)
    const optimistic = {
      ...followupReady,
      followups: exists
        ? followupReady.followups.map((item) => (item.clientId === row.client.id ? patch(item) : item))
        : [...followupReady.followups, patch(emptyFollowup(row.client.id, row.client.name))],
    }
    try {
      await followup.mutate(
        async () => {
          const result = await setClientHealth({ clientId: row.client.id, clientName: row.client.name, health })
          if (result.error) throw new Error(result.error)
          return optimistic
        },
        { optimisticData: optimistic, rollbackOnError: true, revalidate: true },
      )
      toast.success(health ? `${row.client.name}: estado ${HEALTH_LABEL[health]}` : `${row.client.name}: estado automático`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el estado.')
    }
  }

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
        followupByClient,
        pendingTasks,
        meetingsByClient,
      }),
    [dataset.clients, onboarding, configReady, analysis.ready, followupByClient, pendingTasks, meetingsByClient],
  )

  const assignees = useMemo(() => assigneeOptions(rows), [rows])
  const filtered = useMemo(() => rows.filter((row) => matchesFilters(row, deferredFilters)), [rows, deferredFilters])
  const summary = useMemo(() => directorySummary(filtered), [filtered])
  const churn = useMemo(() => {
    // Las bajas se buscan entre todos los clientes: "Solo activos" o el estado de onboarding las dejarían afuera.
    const pool = rows.filter((row) => matchesFilters(row, { ...deferredFilters, status: 'all', onboardingStatus: 'all' }))
    return churnSummary(pool, resolveCalendarPeriod(period, new Date(), customRange))
  }, [rows, deferredFilters, period, customRange])
  const loadingFollowup = followup.isLoading && !followup.data
  const counts = useMemo(() => Object.fromEntries(QUICK_VIEWS.map((item) => [item.id, filtered.filter(item.test).length])) as Record<QuickView, number>, [filtered])
  const visible = useMemo(() => sortRows(filtered.filter(QUICK_VIEWS.find((item) => item.id === view)?.test ?? (() => true)), sort), [filtered, view, sort])

  const rowActions: RowActions = {
    runningClientId: actions.running?.clientId ?? null,
    timerPending: actions.time.pending,
    onToggleTimer: (row) => actions.toggleTimer({ id: row.client.id, name: row.client.name }),
    onNewTask: actions.newTask ? (row) => actions.newTask?.({ id: row.client.id, name: row.client.name }) : null,
    onComment: actions.openFollowup ? (row) => actions.openFollowup?.({ id: row.client.id, name: row.client.name }) : null,
    onHealthChange: (row, health) => void changeHealth(row, health),
  }

  return (
    <div className="flex flex-col gap-4">
      <MaterialSymbolsStylesheet />

      <DirectorySummaryCards
        summary={summary}
        onboardingStatus={filters.onboardingStatus}
        onOnboardingStatus={(onboardingStatus) => setFilters((current) => ({ ...current, onboardingStatus }))}
        alertsActive={view === 'alerts'}
        onAlerts={() => setView((current) => (current === 'alerts' ? 'all' : 'alerts'))}
        loadingFollowup={loadingFollowup}
        subscriptions={filters.subscriptions}
        // Igual que el filtro: un estado puntual se busca también entre bajas y trials.
        onSubscriptions={(subscriptions) => setFilters((current) => (subscriptions.length === 0 ? { ...current, subscriptions } : { ...current, subscriptions, status: 'all', excludeTrial: false }))}
        currency={dataset.currency}
      />
      <ChurnCards churn={churn} currency={dataset.currency} period={period} onPeriod={setPeriod} customRange={customRange} onCustomRange={setCustomRange} loadingFollowup={loadingFollowup} />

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

      <ClientDirectoryFilters filters={filters} onChange={setFilters} stages={stages} assignees={assignees} currency={dataset.currency} open={moreOpen} onOpenChange={setMoreOpen} />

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

      <div className="-mb-2 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          <span className="font-medium tabular-nums text-foreground">{visible.length}</span> de {rows.length} clientes
        </p>
        <div className="flex flex-wrap items-center gap-1">
          <SortSelect sort={sort} onChange={setSort} />
          <CalendarSyncStatus data={calendar.data} loading={calendar.isLoading} validating={calendar.isValidating} onRefresh={() => calendar.mutate()} />
          <DirectoryHelp config={configReady} activity={analysis.activity} analyzing={analysis.analyzing} />
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={layout}
            onValueChange={(value) => value && setLayout(value as Layout)}
            aria-label="Forma de ver los clientes"
          >
            <ToggleGroupItem value="board" aria-label="Vista por etapa de onboarding" title="Por etapa">
              <Columns3 className="size-4" aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem value="list" aria-label="Vista de lista" title="Lista">
              <List className="size-4" aria-hidden="true" />
            </ToggleGroupItem>
            <ToggleGroupItem value="grid" aria-label="Vista de tarjetas" title="Tarjetas">
              <LayoutGrid className="size-4" aria-hidden="true" />
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>

      {layout === 'board' && !onboarding.available && !loading?.onboarding && (
        <p className="text-xs text-muted-foreground">Sin datos de onboarding del CRM: todos los clientes quedan en &quot;Sin etapa&quot;.</p>
      )}
      {layout === 'list' ? (
        <ClientDirectoryTable rows={visible} stages={stages} currency={dataset.currency} configLoaded={Boolean(configReady)} actions={rowActions} sort={sort} onSort={setSort} />
      ) : layout === 'board' ? (
        <ClientDirectoryBoard rows={visible} stages={stages} currency={dataset.currency} configLoaded={Boolean(configReady)} />
      ) : (
        <ClientDirectoryGrid rows={visible} stages={stages} currency={dataset.currency} configLoaded={Boolean(configReady)} actions={rowActions} />
      )}
    </div>
  )
}
