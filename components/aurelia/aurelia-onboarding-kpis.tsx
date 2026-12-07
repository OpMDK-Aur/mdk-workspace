'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { ONBOARDING_PROCESSES, isOnboardingFinished, onboardingProcessInfo, type OnboardingProcess } from '@/lib/aurelia/followup-shared'
import { isInternalAccount, type AureliaClient } from '@/lib/aurelia/metrics'
import { useAureliaFollowup } from './use-aurelia-followup'

/** Sobre los clientes activos (sin cuentas internas), igual que el panel de Onboarding en Clientes. */
export function AureliaOnboardingKpis({ clients }: { clients: AureliaClient[] }) {
  const { data, isLoading } = useAureliaFollowup()
  const [process, setProcess] = useState<ProcessFilter>('all')

  const counts = useMemo(() => {
    if (!data?.available) return null
    const followups = new Map(data.followups.map((followup) => [followup.clientId, followup]))
    const active = clients.filter((client) => {
      if (client.status !== 'active' || isInternalAccount(client)) return false
      return process === 'all' || followups.get(client.id)?.procesoOnboarding === process
    })
    const finished = active.filter((client) => isOnboardingFinished(followups.get(client.id))).length
    return { inProgress: active.length - finished, finished }
  }, [data, clients, process])

  const hint = data && !data.available ? data.message : null
  const loading = isLoading && !data
  const suffix = process === 'all' ? '' : ` · ${onboardingProcessInfo(process).label}`

  return (
    <section aria-label="Onboarding" className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Proceso</span>
        <ToggleGroup type="single" size="sm" variant="outline" value={process} onValueChange={(value) => value && setProcess(value as ProcessFilter)} aria-label="Filtrar onboarding por proceso">
          <ToggleGroupItem value="all" className="px-3 text-xs">Todos</ToggleGroupItem>
          {ONBOARDING_PROCESSES.map((item) => (
            <ToggleGroupItem key={item.id} value={item.id} className="px-3 text-xs" title={item.description}>{item.label}</ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-6">
        <OnboardingCard label={`En onboarding${suffix}`} value={counts?.inProgress} hint={hint ?? 'activos sin onboarding finalizado'} loading={loading} />
        <OnboardingCard label={`Onboarding finalizado${suffix}`} value={counts?.finished} hint={hint ?? 'activos NPO con fecha de cierre'} loading={loading} />
      </div>
    </section>
  )
}

type ProcessFilter = 'all' | OnboardingProcess

function OnboardingCard({ label, value, hint, loading }: { label: string; value: number | undefined; hint: string; loading: boolean }) {
  return (
    <Link href="/dashboard/aurelia/clientes" className="group h-full rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`${label}: ${value ?? 'sin datos'}. Ver clientes`}>
      <Card className="h-full gap-0 py-0 transition-colors group-hover:border-primary/50 group-hover:bg-muted/40">
        <CardContent className="flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
          </div>
          {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-semibold tabular-nums tracking-tight">{value === undefined ? '—' : value.toLocaleString('es-AR')}</p>}
          <p className="truncate text-xs text-muted-foreground" title={hint}>{hint}</p>
        </CardContent>
      </Card>
    </Link>
  )
}
