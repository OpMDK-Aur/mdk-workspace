'use client'

import { useDeferredValue, useMemo, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw, ScanSearch, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isInternalAccount, type AureliaDataset } from '@/lib/aurelia/metrics'
import type { CrmLinkTemplates } from '@/lib/aurelia/crm-links'
import { matchOnboarding, type AureliaOnboardingData } from '@/lib/aurelia/onboarding-shared'
import {
  ACTIVITY_WINDOWS,
  emptyClientActivity,
  emptyClientConfig,
  evaluateClient,
  healthOf,
  type ActivityWindowHours,
  type AlertCode,
  type ClientHealth,
  type ControllerConfigData,
} from '@/lib/aurelia/controller-shared'
import { AureliaHeading } from '../aurelia-heading'
import { ControllerAlertSummary } from './controller-alert-summary'
import { ControllerClientSheet } from './controller-client-sheet'
import { ControllerSourcesNotice } from './controller-sources-notice'
import { ControllerTable, type ControllerRow } from './controller-table'
import { activityUrl, fetchActivity, useControllerActivity } from './use-controller-activity'
import { windowLabel } from './controller-ui'

type HealthFilter = 'all' | ClientHealth

const HEALTH_RANK: Record<ClientHealth, number> = { critical: 0, warning: 1, ok: 2 }

export function ControllerView({
  dataset,
  config,
  crmLinks,
  onboarding,
}: {
  dataset: AureliaDataset
  config: ControllerConfigData | { available: false; message: string }
  crmLinks: CrmLinkTemplates
  onboarding: AureliaOnboardingData
}) {
  const [hours, setHours] = useState<ActivityWindowHours>(24)
  const [analysisHours, setAnalysisHours] = useState<ActivityWindowHours | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all')
  const [alertFilter, setAlertFilter] = useState<AlertCode | null>(null)
  const [includeChurned, setIncludeChurned] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const { data: activity, isLoading: activityLoading, mutate } = useControllerActivity(analysisHours)
  const activityReady = activity?.available ? activity : null
  const configReady = 'byClient' in config ? config : null

  const supportContacts = useMemo(() => {
    if (!dataset.available || !onboarding.available) return new Map<string, string>()
    const { matches } = matchOnboarding(dataset.clients, onboarding)
    return new Map([...matches].flatMap(([clientId, match]) => (match.contact.id ? [[clientId, match.contact.id] as const] : [])))
  }, [dataset, onboarding])

  const rows = useMemo<ControllerRow[]>(() => {
    if (!dataset.available) return []
    return dataset.clients
      .filter((client) => !isInternalAccount(client) && (includeChurned || client.status !== 'churned'))
      .map((client) => {
        const clientConfig = configReady?.byClient[client.id] ?? emptyClientConfig()
        const clientActivity = activityReady ? (activityReady.byClient[client.id] ?? emptyClientActivity()) : null
        const alerts = configReady ? evaluateClient(clientConfig, clientActivity, activityReady?.hours ?? null) : []
        return { client, config: clientConfig, activity: clientActivity, alerts, health: healthOf(alerts), supportContactId: supportContacts.get(client.id) ?? null }
      })
      .sort((a, b) => HEALTH_RANK[a.health] - HEALTH_RANK[b.health] || b.alerts.length - a.alerts.length || a.client.name.localeCompare(b.client.name, 'es'))
  }, [dataset, configReady, activityReady, includeChurned, supportContacts])

  const filteredRows = useMemo(() => {
    const term = deferredSearch.trim().toLowerCase()
    return rows.filter(
      (row) =>
        (healthFilter === 'all' || row.health === healthFilter) &&
        (!alertFilter || row.alerts.some((item) => item.code === alertFilter)) &&
        (!term || row.client.name.toLowerCase().includes(term) || row.client.email?.toLowerCase().includes(term)),
    )
  }, [rows, deferredSearch, healthFilter, alertFilter])

  const healthCounts = useMemo(() => {
    const counts: Record<HealthFilter, number> = { all: rows.length, critical: 0, warning: 0, ok: 0 }
    for (const row of rows) counts[row.health] += 1
    return counts
  }, [rows])

  const selectedRow = rows.find((row) => row.client.id === selectedId) ?? null

  const runAnalysis = async () => {
    if (analysisHours !== hours) {
      setAnalysisHours(hours)
      return
    }
    setRefreshing(true)
    try {
      await mutate(fetchActivity(`${activityUrl(hours)}&refresh=1`), { revalidate: false })
    } finally {
      setRefreshing(false)
    }
  }

  const analyzing = activityLoading || refreshing

  if (!dataset.available || !configReady) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <AureliaHeading subtitle="Controller de actividad de los clientes." />
        <p className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          {!dataset.available ? dataset.message : 'message' in config ? config.message : 'No se pudo cargar la configuración.'}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 p-6">
      <AureliaHeading
        subtitle="Controller de actividad: quién usa Aurelia, quién tiene WhatsApp caído y quién responde por fuera."
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="controller-window" className="text-xs text-muted-foreground">
                Ventana de mensajes
              </Label>
              <Select value={String(hours)} onValueChange={(value) => setHours(Number(value) as ActivityWindowHours)}>
                <SelectTrigger id="controller-window" className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_WINDOWS.map((option) => (
                    <SelectItem key={option} value={String(option)}>
                      Últimas {windowLabel(option)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={runAnalysis} disabled={analyzing}>
              {analyzing ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : activityReady && analysisHours === hours ? (
                <RefreshCw className="size-4" aria-hidden="true" />
              ) : (
                <ScanSearch className="size-4" aria-hidden="true" />
              )}
              {analyzing ? 'Analizando mensajes…' : activityReady && analysisHours === hours ? 'Volver a analizar' : 'Analizar mensajes'}
            </Button>
          </div>
        }
      />

      <ControllerSourcesNotice config={configReady} activity={activity ?? null} analyzing={analyzing} />

      <ControllerAlertSummary rows={rows} activityLoaded={Boolean(activityReady)} selected={alertFilter} onSelect={setAlertFilter} />

      <section aria-labelledby="controller-clients-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <h2 id="controller-clients-title" className="text-lg font-semibold">
            Clientes <span className="font-normal text-muted-foreground">({filteredRows.length})</span>
          </h2>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Tabs value={healthFilter} onValueChange={(value) => setHealthFilter(value as HealthFilter)}>
              <TabsList>
                <TabsTrigger value="all">Todos ({healthCounts.all})</TabsTrigger>
                <TabsTrigger value="critical">Críticos ({healthCounts.critical})</TabsTrigger>
                <TabsTrigger value="warning">Atención ({healthCounts.warning})</TabsTrigger>
                <TabsTrigger value="ok">OK ({healthCounts.ok})</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar cliente" aria-label="Buscar cliente" className="w-full pl-8 sm:w-56" />
            </div>
            <div className="flex items-center gap-2">
              <Switch id="controller-churned" checked={includeChurned} onCheckedChange={setIncludeChurned} />
              <Label htmlFor="controller-churned" className="text-sm">
                Incluir bajas
              </Label>
            </div>
          </div>
        </div>

        <ControllerTable rows={filteredRows} activityLoaded={Boolean(activityReady)} crmLinks={crmLinks} onOpen={(row) => setSelectedId(row.client.id)} />
      </section>

      <ControllerClientSheet row={selectedRow} crmLinks={crmLinks} activityHours={activityReady?.hours ?? null} onClose={() => setSelectedId(null)} />
    </div>
  )
}
