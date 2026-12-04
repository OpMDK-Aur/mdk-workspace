'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PLATFORM_LABEL, totalSpend, type AdsPlatform, type PlatformSpend } from '@/lib/aurelia/ads-shared'
import { cn } from '@/lib/utils'
import { useAureliaAds } from './use-aurelia-ads'

const PLATFORMS: AdsPlatform[] = ['meta', 'google']

const formatMoney = (amount: number, currency: string | null) =>
  currency
    ? new Intl.NumberFormat('es-AR', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)
    : new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount)

const formatCount = (value: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: value < 100 && !Number.isInteger(value) ? 1 : 0 }).format(value)

function CardSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-label="Cargando">
      <Skeleton className="h-8 w-32" />
      <Skeleton className="h-5 w-full" />
      <Skeleton className="h-5 w-full" />
    </div>
  )
}

function PlatformRow({ platform, data }: { platform: AdsPlatform; data: PlatformSpend | null }) {
  return (
    <li className="flex items-baseline justify-between gap-3 py-2 text-sm">
      <span className="text-muted-foreground">{PLATFORM_LABEL[platform]}</span>
      <span className={cn('tabular-nums', data ? 'font-medium' : 'text-muted-foreground')}>
        {data ? `${formatMoney(data.spend, data.currency)}${data.currency ? '' : ' (monedas distintas)'}` : 'Sin cuenta'}
      </span>
    </li>
  )
}

/** Presupuesto consumido y conversiones de las cuentas publicitarias de Aurelia en el período del panel. */
export function AureliaAdsCards({ since, until, periodLabel }: { since: string; until: string; periodLabel: string }) {
  const { data, isLoading, isValidating } = useAureliaAds(since, until)
  const loading = isLoading && !data
  const ready = data?.available ? data : null
  const total = ready ? totalSpend(ready.spend) : null
  const conversionsTotal = ready ? ready.conversions.reduce((sum, item) => sum + item.value, 0) : 0
  const description = `${periodLabel} · ${ready ? `cuentas de ${ready.clientName}` : 'cuentas publicitarias de Aurelia'}`

  return (
    <section className="flex flex-col gap-2" aria-label="Publicidad" aria-busy={isValidating}>
      {data && !data.available && <p className="text-sm text-muted-foreground text-pretty">{data.message}</p>}
      {ready && ready.errors.length > 0 && (
        <p className="text-xs text-destructive text-pretty">{`No se pudieron leer algunas cuentas: ${ready.errors.join(' · ')}`}</p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className={cn(isValidating && !loading && 'opacity-70 transition-opacity')}>
          <CardHeader>
            <CardTitle className="text-base font-medium">Presupuesto consumido total</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {loading ? (
              <CardSkeleton />
            ) : ready ? (
              <>
                <p className="text-3xl font-semibold tabular-nums">
                  {total ? formatMoney(total.amount, total.currency) : '—'}
                </p>
                {!total && (ready.spend.meta || ready.spend.google) && (
                  <p className="text-xs text-muted-foreground">Las cuentas usan monedas distintas: se muestra el gasto de cada una.</p>
                )}
                <ul className="flex flex-col divide-y">
                  {PLATFORMS.map((platform) => <PlatformRow key={platform} platform={platform} data={ready.spend[platform]} />)}
                </ul>
              </>
            ) : (
              <p className="text-3xl font-semibold text-muted-foreground">—</p>
            )}
          </CardContent>
        </Card>

        <Card className={cn(isValidating && !loading && 'opacity-70 transition-opacity')}>
          <CardHeader>
            <CardTitle className="text-base font-medium">Conversiones totales</CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {loading ? (
              <CardSkeleton />
            ) : ready ? (
              <>
                <p className="text-3xl font-semibold tabular-nums">{formatCount(conversionsTotal)}</p>
                {ready.conversions.length === 0 ? (
                  <p className="py-2 text-sm text-muted-foreground">Sin conversiones en el período.</p>
                ) : (
                  <ul className="flex max-h-64 flex-col divide-y overflow-y-auto">
                    {ready.conversions.map((item) => (
                      <li key={`${item.platform}:${item.name}`} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                        <span className="flex min-w-0 items-baseline gap-2">
                          <span className="truncate" title={item.name}>{item.name}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">{PLATFORM_LABEL[item.platform]}</span>
                        </span>
                        <span className="shrink-0 font-medium tabular-nums">{formatCount(item.value)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="text-3xl font-semibold text-muted-foreground">—</p>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
