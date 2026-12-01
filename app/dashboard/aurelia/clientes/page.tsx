import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { Skeleton } from '@/components/ui/skeleton'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { getAureliaDataset } from '@/lib/aurelia/crm-subscriptions'
import { getAureliaOnboarding } from '@/lib/aurelia/onboarding'
import { getControllerConfig } from '@/lib/aurelia/controller'
import { isQuickView } from '@/lib/aurelia/client-directory'
import { AureliaClientsView } from '@/components/aurelia/aurelia-clients-view'

export const metadata = {
  title: 'Clientes | Aurelia | MDK Workspace',
  description: 'Estado de los agentes, onboarding, seguimiento y tiempos de los clientes de Aurelia.',
}

export const dynamic = 'force-dynamic'

// La tabla se muestra apenas llegan clientes y suscripciones; onboarding y el
// estado de los agentes se envían cuando terminan, sin bloquearla.
async function ClientsData({ view }: { view: string | undefined }) {
  const onboarding = getAureliaOnboarding()
  const config = getControllerConfig()
  const dataset = await getAureliaDataset()
  return <AureliaClientsView dataset={dataset} onboarding={onboarding} config={config} initialView={isQuickView(view) ? view : 'all'} />
}

export default async function AureliaClientesPage({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  const viewer = await getAureliaViewer()
  if (!viewer) redirect('/auth/login')
  if (!viewer.canAccess) redirect('/dashboard')
  const { vista } = await searchParams

  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6 p-6" aria-busy="true" aria-label="Cargando clientes">
          <Skeleton className="h-14 w-72" />
          <Skeleton className="h-[28rem] w-full rounded-xl" />
        </div>
      }
    >
      <ClientsData view={vista} />
    </Suspense>
  )
}
