import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AlertTriangle } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { getAureliaViewer } from '@/lib/aurelia/access'
import { getAureliaDataset } from '@/lib/aurelia/crm-subscriptions'
import { getAureliaOnboarding } from '@/lib/aurelia/onboarding'
import { getControllerConfig } from '@/lib/aurelia/controller'
import { getCrmLinkTemplates } from '@/lib/aurelia/crm-links'
import { ClientProfile } from '@/components/aurelia/clients/client-profile'

export const metadata = {
  title: 'Cliente | Aurelia | MDK Workspace',
  description: 'Estado, onboarding, seguimiento y tiempos de un cliente de Aurelia.',
}

export const dynamic = 'force-dynamic'

function Problem({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-start gap-4 p-6">
      <p className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        {message}
      </p>
      <Link href="/dashboard/aurelia/clientes" className="text-sm text-primary underline-offset-4 hover:underline">Volver a Clientes</Link>
    </div>
  )
}

async function ProfileData({ id }: { id: string }) {
  const [dataset, onboarding, config] = await Promise.all([getAureliaDataset(), getAureliaOnboarding(), getControllerConfig()])
  if (!dataset.available) return <Problem message={dataset.message} />
  const client = dataset.clients.find((item) => item.id === id)
  if (!client) return <Problem message="No encontré ese cliente en el CRM de Aurelia." />
  return <ClientProfile client={client} currency={dataset.currency} onboarding={onboarding} config={config} crmLinks={getCrmLinkTemplates()} />
}

export default async function AureliaClientPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await getAureliaViewer()
  if (!viewer) redirect('/auth/login')
  if (!viewer.canAccess) redirect('/dashboard')
  const { id } = await params

  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6 p-6" aria-busy="true" aria-label="Cargando cliente">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-[24rem] w-full rounded-xl" />
        </div>
      }
    >
      <ProfileData id={decodeURIComponent(id)} />
    </Suspense>
  )
}
