'use client'

import { useState, type ReactNode } from 'react'
import { ExternalLink, MessagesSquare } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { buildCrmLink, nameContainsPattern, type CrmLinkTarget, type CrmLinkTemplates } from '@/lib/aurelia/crm-links'

function WithTooltip({ label, disabled, children }: { label: string; disabled: boolean; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{disabled ? <span tabIndex={0}>{children}</span> : children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

async function openSupportConversation(contactId: string | null, name: string) {
  // La pestaña se abre en el clic para que el navegador no la bloquee; la URL llega después.
  const tab = window.open('', '_blank')
  try {
    const params = new URLSearchParams(contactId ? { contactId } : { name })
    const response = await fetch(`/api/aurelia/controller/support-link?${params}`, { cache: 'no-store' })
    const body = (await response.json().catch(() => null)) as { url?: string; error?: string } | null
    if (!response.ok || !body?.url) throw new Error(body?.error ?? 'No se pudo abrir la conversación.')
    if (tab) {
      tab.opener = null
      tab.location.href = body.url
    } else {
      window.open(body.url, '_blank', 'noopener,noreferrer')
    }
  } catch (error) {
    tab?.close()
    toast.error(error instanceof Error ? error.message : 'No se pudo abrir la conversación.')
  }
}

export function ControllerCrmLinks({
  templates,
  target,
  supportContactId,
  compact = false,
}: {
  templates: CrmLinkTemplates
  target: CrmLinkTarget
  supportContactId: string | null
  compact?: boolean
}) {
  const [opening, setOpening] = useState(false)
  const accountHref = buildCrmLink(templates.account, target)
  const supportAvailable = Boolean(supportContactId || nameContainsPattern(target.name))
  const size = compact ? 'icon' : 'sm'
  const sizeClass = compact ? 'size-8' : undefined
  const text = (label: string) => (compact ? <span className="sr-only">{`${label} de ${target.name}`}</span> : label)

  return (
    <div className="flex items-center gap-1.5" onClick={(event) => event.stopPropagation()}>
      <WithTooltip label={accountHref ? 'Abrir la cuenta en el CRM de Aurelia' : 'El id del cliente no tiene el formato esperado'} disabled={!accountHref}>
        {accountHref ? (
          <Button asChild variant="outline" size={size} className={sizeClass}>
            <a href={accountHref} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="size-4" aria-hidden="true" />
              {text('Abrir cuenta')}
            </a>
          </Button>
        ) : (
          <Button variant="outline" size={size} className={sizeClass} disabled>
            <ExternalLink className="size-4" aria-hidden="true" />
            {text('Abrir cuenta')}
          </Button>
        )}
      </WithTooltip>

      <WithTooltip
        label={supportAvailable ? 'Abrir el chat de soporte en la cuenta de Aurelia' : 'El nombre del cliente es demasiado corto para buscarlo'}
        disabled={!supportAvailable}
      >
        <Button
          variant="outline"
          size={size}
          className={sizeClass}
          disabled={!supportAvailable || opening}
          aria-busy={opening}
          onClick={async () => {
            if (!supportAvailable) return
            setOpening(true)
            await openSupportConversation(supportContactId, target.name)
            setOpening(false)
          }}
        >
          {opening ? <Spinner className="size-4" /> : <MessagesSquare className="size-4" aria-hidden="true" />}
          {text('Chat de soporte')}
        </Button>
      </WithTooltip>
    </div>
  )
}
