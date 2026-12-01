'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AlertTriangle } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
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

type ConfigResult = ControllerConfigData | { available: false; message: string }

type Props = {
  dataset: AureliaDataset
  onboarding: Promise<AureliaOnboardingData>
  config: Promise<ConfigResult>
  initialView: QuickView
}

const LOADING_ONBOARDING: AureliaOnboardingData = { available: false, message: 'Cargando onboarding...' }
const LOADING_CONFIG: ConfigResult = { available: false, message: 'Cargando estado de los agentes...' }

/**
 * Valor de una promesa que llega por streaming desde el servidor. Mientras no
 * se resuelve devuelve `fallback`, así la tabla ya se puede usar y no pierde su
 * estado (filtros, pestaña) cuando llegan los datos.
 */
function useStreamed<T>(promise: Promise<T>, fallback: T): { value: T; loading: boolean } {
  const [state, setState] = useState<{ promise: Promise<T>; value: T } | null>(null)
  useEffect(() => {
    let active = true
    promise.then((value) => { if (active) setState({ promise, value }) })
    return () => { active = false }
  }, [promise])
  return state?.promise === promise ? { value: state.value, loading: false } : { value: fallback, loading: true }
}

export function AureliaClientsView({ dataset, onboarding: onboardingPromise, config: configPromise, initialView }: Props) {
  const router = useRouter()
  const actions = useClientActions()
  const { value: onboarding, loading: onboardingLoading } = useStreamed(onboardingPromise, LOADING_ONBOARDING)
  const { value: config, loading: configLoading } = useStreamed(configPromise, LOADING_CONFIG)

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
            <ClientDirectory dataset={dataset} onboarding={onboarding} config={config} loading={{ onboarding: onboardingLoading, config: configLoading }} initialView={initialView} actions={actions} />
          </TabsContent>
          <TabsContent value="onboarding">
            {onboardingLoading ? (
              <div className="flex flex-col gap-4" aria-busy="true" aria-label="Cargando onboarding">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-[24rem] w-full rounded-xl" />
              </div>
            ) : (
              <AureliaOnboardingPanel clients={dataset.clients} onboarding={onboarding} onOpenClient={(client) => router.push(clientHref(client.id))} />
            )}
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
