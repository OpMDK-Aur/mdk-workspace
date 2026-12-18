'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDay } from '@/lib/aurelia/followup-shared'
import { NO_RUBRO, formatDays, type DurationStats, type DurationSummary } from '@/lib/aurelia/onboarding-duration'
import { cn } from '@/lib/utils'
import { clientHref } from './client-directory-table'

const CLIENTS_PREVIEW = 10

function Stat({ label, value, hint, loading }: { label: string; value: string; hint: string; loading: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-card p-4">
      <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
      {loading ? <Skeleton className="h-8 w-24" /> :       <span className="truncate text-2xl font-semibold tabular-nums tracking-tight text-foreground" title={value}>{value}</span>}
      <span className="text-xs text-muted-foreground">{hint}</span>
    </div>
  )
}

function RubroTable({ byRubro, overall }: { byRubro: DurationSummary['byRubro']; overall: DurationStats }) {
  const longest = Math.max(...byRubro.map((item) => item.stats.average), 1)
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm">
        <caption className="sr-only">Duración promedio del onboarding por rubro</caption>
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="px-4 py-2 font-medium">Rubro</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Clientes</th>
            <th scope="col" className="w-1/2 px-4 py-2 font-medium">Promedio</th>
          </tr>
        </thead>
        <tbody>
          {byRubro.map(({ rubro, stats }) => {
            const slower = stats.average > overall.average
            return (
              <tr key={rubro} className="border-b last:border-0">
                <th scope="row" className="px-4 py-2 text-left font-medium text-foreground">{rubro}</th>
                <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">{stats.count}</td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div className={cn('h-full rounded-full', slower ? 'bg-status-amarillo' : 'bg-primary')} style={{ width: `${(stats.average / longest) * 100}%` }} />
                    </div>
                    <span className="w-20 shrink-0 text-right tabular-nums text-foreground">{formatDays(stats.average)}</span>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function ClientList({ clients, average }: { clients: DurationSummary['clients']; average: number }) {
  const [expanded, setExpanded] = useState(false)
  const shown = expanded ? clients : clients.slice(0, CLIENTS_PREVIEW)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Por cliente, del que más tardó al que menos</h3>
        <span className="text-xs text-muted-foreground">En amarillo, los que tardaron más que el promedio</span>
      </div>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <caption className="sr-only">Duración del onboarding de cada cliente, de la más larga a la más corta</caption>
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2 font-medium">Cliente</th>
              <th scope="col" className="hidden px-4 py-2 font-medium sm:table-cell">Rubro</th>
              <th scope="col" className="hidden px-4 py-2 font-medium md:table-cell">Primera reunión → cierre</th>
              <th scope="col" className="px-4 py-2 text-right font-medium">Duración</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ row, duration }) => (
              <tr key={row.client.id} className="border-b last:border-0">
                <th scope="row" className="max-w-56 truncate px-4 py-2 text-left font-medium">
                  <Link href={clientHref(row.client.id)} className="text-foreground hover:underline focus-visible:underline focus-visible:outline-none">{row.client.name}</Link>
                </th>
                <td className="hidden px-4 py-2 text-muted-foreground sm:table-cell">{row.rubro ?? 'Sin rubro'}</td>
                <td className="hidden px-4 py-2 tabular-nums text-muted-foreground md:table-cell">{`${formatDay(duration.start)} → ${formatDay(duration.end)}`}</td>
                <td className={cn('px-4 py-2 text-right font-medium tabular-nums', duration.days > average ? 'text-status-amarillo' : 'text-foreground')}>
                  {formatDays(duration.days)}
                  {duration.days > average && <span className="sr-only"> (más que el promedio)</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {clients.length > CLIENTS_PREVIEW && (
        <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
          <ChevronDown className={cn('size-4 transition-transform', expanded && 'rotate-180')} aria-hidden="true" />
          {expanded ? 'Ver menos' : `Ver los ${clients.length} clientes`}
        </Button>
      )}
    </div>
  )
}

/** Cuánto tarda el onboarding: de la primera reunión al cierre, en general, por rubro y por cliente. */
export function OnboardingDurationSection({ summary, loading }: { summary: DurationSummary; loading: boolean }) {
  const { overall } = summary
  // "Sin rubro" no cuenta como el rubro que más tardó.
  const slowestRubro = summary.byRubro.find((item) => item.rubro !== NO_RUBRO) ?? null
  const longest = summary.clients[0] ?? null
  return (
    <section aria-labelledby="onboarding-duration-title" className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id="onboarding-duration-title" className="text-sm font-semibold text-foreground">Duración del onboarding</h2>
        <p className="text-xs text-muted-foreground text-pretty">
          Días desde la primera reunión hasta el cierre del onboarding, de los clientes que tienen las dos fechas cargadas (incluye los que después se dieron de baja).
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Promedio" value={overall ? formatDays(overall.average) : '—'} hint={overall ? `${overall.count} ${overall.count === 1 ? 'onboarding cerrado' : 'onboardings cerrados'}` : 'Cargá primera reunión y cierre'} loading={loading} />
        <Stat label="Rubro que más tardó" value={slowestRubro ? slowestRubro.rubro : '—'} hint={slowestRubro ? `${formatDays(slowestRubro.stats.average)} en promedio · ${slowestRubro.stats.count} ${slowestRubro.stats.count === 1 ? 'cliente' : 'clientes'}` : 'Sin rubros cargados'} loading={loading} />
        <Stat label="Cliente que más tardó" value={longest ? longest.row.client.name : '—'} hint={longest ? `${formatDays(longest.duration.days)}${longest.row.rubro ? ` · ${longest.row.rubro}` : ''}` : 'Sin onboardings cerrados'} loading={loading} />
        <Stat label="En curso" value={summary.open.toLocaleString('es-AR')} hint="Con primera reunión y sin cierre: no cuentan en el promedio" loading={loading} />
      </div>
      {!loading && overall && (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Por rubro, del que más tardó al que menos</h3>
              <span className="text-xs text-muted-foreground">En amarillo, los que tardan más que el promedio</span>
            </div>
            <RubroTable byRubro={summary.byRubro} overall={overall} />
          </div>
          <ClientList clients={summary.clients} average={overall.average} />
        </>
      )}
    </section>
  )
}
