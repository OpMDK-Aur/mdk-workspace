'use client'

import { ExternalLink, MessagesSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { buildCrmLink, type CrmLinkTarget, type CrmLinkTemplates } from '@/lib/aurelia/crm-links'

const LINKS = [
  { key: 'account', label: 'Abrir cuenta', icon: ExternalLink, missing: 'Falta configurar AURELIA_CRM_CLIENT_URL' },
  { key: 'support', label: 'Chat de soporte', icon: MessagesSquare, missing: 'Falta configurar AURELIA_CRM_SUPPORT_URL' },
] as const

export function ControllerCrmLinks({ templates, target, compact = false }: { templates: CrmLinkTemplates; target: CrmLinkTarget; compact?: boolean }) {
  return (
    <div className="flex items-center gap-1.5" onClick={(event) => event.stopPropagation()}>
      {LINKS.map(({ key, label, icon: Icon, missing }) => {
        const href = buildCrmLink(templates[key], target)
        const reason = href ? null : templates[key] ? 'El cliente no tiene los datos que usa este link' : missing
        const content = (
          <>
            <Icon className="size-4" aria-hidden="true" />
            {compact ? <span className="sr-only">{`${label} de ${target.name}`}</span> : label}
          </>
        )
        const button = href ? (
          <Button asChild variant="outline" size={compact ? 'icon' : 'sm'} className={compact ? 'size-8' : undefined}>
            <a href={href} target="_blank" rel="noopener noreferrer">
              {content}
            </a>
          </Button>
        ) : (
          <Button variant="outline" size={compact ? 'icon' : 'sm'} className={compact ? 'size-8' : undefined} disabled aria-disabled="true">
            {content}
          </Button>
        )
        return (
          <Tooltip key={key}>
            <TooltipTrigger asChild>{href ? button : <span tabIndex={0}>{button}</span>}</TooltipTrigger>
            <TooltipContent>{reason ?? `${label} en el CRM de Aurelia`}</TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
