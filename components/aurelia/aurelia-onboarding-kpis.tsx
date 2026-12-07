'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ONBOARDING_STATUSES, onboardingStatusOf, type OnboardingStatus } from '@/lib/aurelia/followup-shared'
import { isInternalAccount, type AureliaClient } from '@/lib/aurelia/metrics'
import { useAureliaFollowup } from './use-aurelia-followup'

/** Sobre los clientes activos (sin cuentas internas), con el mismo criterio que el filtro "Onboarding" de Clientes. */
export function AureliaOnboardingKpis({ clients }: { clients: AureliaClient[] }) {
  const { data, isLoading } = useAureliaFollowup()

  const counts = useMemo(() => {
    if (!data?.available) return null
    const followups = new Map(data.followups.map((followup) => [followup.clientId, followup]))
    const byStatus: Record<OnboardingStatus, number> = { in_onboarding: 0, finished: 0, no_onboarding: 0 }
    let unset = 0
    for (const client of clients) {
      if (client.status !== 'active' || isInternalAccount(client)) continue
      const status = onboardingStatusOf(followups.get(client.id))
      if (status) byStatus[status] += 1
      else unset += 1
    }
    return { byStatus, unset }
  }, [data, clients])

  const hint = data && !data.available ? data.message : null
  const loading = isLoading && !data

  return (
    <section aria-label="Onboarding" className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-6">
        {ONBOARDING_STATUSES.map((status) => (
          <OnboardingCard key={status.id} label={status.label} value={counts?.byStatus[status.id]} hint={hint ?? `activos ${status.description}`} loading={loading} />
        ))}
      </div>
      {counts && counts.unset > 0 && (
        <p className="text-xs text-muted-foreground">
          {`${counts.unset.toLocaleString('es-AR')} ${counts.unset === 1 ? 'cliente activo no tiene' : 'clientes activos no tienen'} VPO / NPO marcado y no ${counts.unset === 1 ? 'entra' : 'entran'} en ninguna tarjeta.`}
        </p>
      )}
    </section>
  )
}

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
