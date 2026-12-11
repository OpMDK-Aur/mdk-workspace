import { UserRound } from 'lucide-react'
import { assigneeOf, type DirectoryRow } from '@/lib/aurelia/client-directory'
import { cn } from '@/lib/utils'

/** Responsable de la oportunidad de onboarding en el CRM. Sin oportunidad no se muestra nada. */
export function Assignee({ row, className }: { row: Pick<DirectoryRow, 'onboarding'>; className?: string }) {
  if (!row.onboarding.match) return null
  const name = assigneeOf(row)
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1 text-xs', name ? 'text-foreground' : 'text-muted-foreground', className)} title="Responsable de la oportunidad en el CRM">
      <UserRound className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="sr-only">Responsable:</span>
      <span className="truncate">{name ?? 'Sin asignar'}</span>
    </span>
  )
}
