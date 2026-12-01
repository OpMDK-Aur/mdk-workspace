'use client'

import { useRouter } from 'next/navigation'
import { AlertTriangle } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { AureliaDataset } from '@/lib/aurelia/metrics'
import type { AureliaOnboardingData } from '@/lib/aurelia/onboarding-shared'
import type { ControllerConfigData } from '@/lib/aurelia/controller-shared'
import type { QuickView } from '@/lib/aurelia/client-directory'
import { AureliaHeading } from './aurelia-heading'
import { AureliaOnboardingPanel } from './aurelia-onboarding-panel'
import { ClientDirectory } from './clients/client-directory'
import { clientHref } from './clients/client-directory-table'
import { useClientActions } from './clients/use-client-actions'

type Props = {
  dataset: AureliaDataset
  onboarding: AureliaOnboardingData
  config: ControllerConfigData | { available: false; message: string }
  initialView: QuickView
}

export function AureliaClientsView({ dataset, onboarding, config, initialView }: Props) {
  const router = useRouter()
  const actions = useClientActions()

  return (
    <div className="flex flex-col gap-6 p-6">
      <AureliaHeading subtitle="Estado, onboarding, seguimiento y tiempos de cada cliente en un solo lugar." />

      {dataset.available ? (
        <Tabs defaultValue="clientes" className="gap-5">
          <TabsList>
            <TabsTrigger value="clientes">Clientes</TabsTrigger>
            <TabsTrigger value="onboarding">Onboarding y NPS</TabsTrigger>
          </TabsList>
          <TabsContent value="clientes">
            <ClientDirectory dataset={dataset} onboarding={onboarding} config={config} initialView={initialView} actions={actions} />
          </TabsContent>
          <TabsContent value="onboarding">
            <AureliaOnboardingPanel clients={dataset.clients} onboarding={onboarding} onOpenClient={(client) => router.push(clientHref(client.id))} />
          </TabsContent>
        </Tabs>
      ) : (
        <p className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          {dataset.message}
        </p>
      )}

      {actions.dialogs}
    </div>
  )
}
