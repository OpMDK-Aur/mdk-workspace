import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { Skeleton } from '@/components/ui/skeleton'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { getAureliaDataset } from '@/lib/aurelia/crm-subscriptions'
import { getControllerConfig } from '@/lib/aurelia/controller'
import { getCrmLinkTemplates } from '@/lib/aurelia/crm-links'
import { getAureliaOnboarding } from '@/lib/aurelia/onboarding'
import { ControllerView } from '@/components/aurelia/controller/controller-view'

export const metadata = {
  title: 'Controller | Aurelia | MDK Workspace',
  description: 'Estado de uso de Aurelia por cliente y alertas de WhatsApp, errores de envío y agentes.',
}

export const dynamic = 'force-dynamic'

async function ControllerData() {
  const [dataset, config, onboarding] = await Promise.all([getAureliaDataset(), getControllerConfig(), getAureliaOnboarding()])
  return <ControllerView dataset={dataset} config={config} crmLinks={getCrmLinkTemplates()} onboarding={onboarding} />
}

export default async function AureliaControllerPage() {
  const viewer = await getAureliaViewer()
  if (!viewer) redirect('/auth/login')
  if (!viewer.canAccess) redirect('/dashboard')

  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6 p-6" aria-busy="true" aria-label="Cargando controller">
          <Skeleton className="h-14 w-72" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-[28rem] w-full rounded-xl" />
        </div>
      }
    >
      <ControllerData />
    </Suspense>
  )
}
