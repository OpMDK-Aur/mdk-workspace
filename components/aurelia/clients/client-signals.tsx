import { cn } from '@/lib/utils'
import { SIGNALS, SIGNAL_ORDER, type ClientSignal, type SignalKey } from '@/lib/aurelia/client-directory'

// Solo descarga los cuatro íconos que usamos (icon_names va en orden alfabético).
const SYMBOLS_URL =
  'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,400,0,0&icon_names=chat_bubble_off,outbound,person_off,sms_failed&display=block'

const TONE_CLASS = {
  red: 'bg-status-rojo/10 text-status-rojo',
  amber: 'bg-status-amarillo/10 text-status-amarillo',
  green: 'bg-status-verde/10 text-status-verde',
} as const

export function MaterialSymbolsStylesheet() {
  return <link rel="stylesheet" href={SYMBOLS_URL} precedence="default" />
}

function Symbol({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('select-none font-normal not-italic leading-none', className)} style={{ fontFamily: "'Material Symbols Outlined'", fontFeatureSettings: "'liga'" }}>
      {name}
    </span>
  )
}

export function SignalIcon({ signal, size = 'md' }: { signal: ClientSignal | { key: SignalKey; count?: number | null }; size?: 'sm' | 'md' }) {
  const meta = SIGNALS[signal.key]
  const count = signal.count ?? null
  const label = count ? `${meta.label}: ${count}` : meta.label
  return (
    <span
      role="img"
      aria-label={label}
      title={`${label} · ${meta.description}`}
      className={cn('relative inline-flex shrink-0 items-center justify-center rounded-md', size === 'sm' ? 'size-6' : 'size-7', TONE_CLASS[meta.tone])}
    >
      <Symbol name={meta.icon} className={size === 'sm' ? 'text-[16px]' : 'text-[18px]'} />
      {count ? (
        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-card bg-status-rojo px-1 text-[10px] font-semibold leading-none text-primary-foreground tabular-nums">
          {count}
        </span>
      ) : null}
    </span>
  )
}

export function SignalList({ signals }: { signals: ClientSignal[] }) {
  if (signals.length === 0) return null
  return (
    <span className="flex items-center gap-1.5">
      {signals.map((signal) => (
        <SignalIcon key={signal.key} signal={signal} />
      ))}
    </span>
  )
}

export function SignalLegend({ stacked = false }: { stacked?: boolean }) {
  return (
    <ul className={stacked ? 'flex flex-col gap-2.5 text-xs text-muted-foreground' : 'flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground'} aria-label="Qué significa cada ícono">
      {SIGNAL_ORDER.map((key) => (
        <li key={key} className="flex items-center gap-2">
          <SignalIcon signal={{ key }} size="sm" />
          <span>
            <span className="font-medium text-foreground">{SIGNALS[key].label}</span>
            {key === 'agents' ? ' (cantidad)' : ''} · {SIGNALS[key].description}
          </span>
        </li>
      ))}
    </ul>
  )
}
