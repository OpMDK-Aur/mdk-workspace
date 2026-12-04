'use client'

import { CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { ControllerActivityData, ControllerConfigData } from '@/lib/aurelia/controller-shared'
import { ControllerSourcesDetails, truncatedSources } from '../controller/controller-sources-notice'
import { SignalLegend } from './client-signals'

type Props = { config: ControllerConfigData | null; activity: ControllerActivityData | null; analyzing: boolean }

/** Leyenda de íconos y alcance de los datos, a un clic en lugar de siempre en pantalla. */
export function DirectoryHelp({ config, activity, analyzing }: Props) {
  const partial = config ? truncatedSources({ config, activity }).length > 0 : false
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="relative h-8 gap-1.5 px-2 text-xs text-muted-foreground">
          <CircleHelp className="size-4" aria-hidden="true" />
          Cómo leer la tabla
          {partial && (
            <>
              <span className="absolute right-1 top-1 size-1.5 rounded-full bg-status-amarillo" aria-hidden="true" />
              <span className="sr-only">(hay datos parciales)</span>
            </>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-80 flex-col gap-4">
        <section className="flex flex-col gap-2.5">
          <h3 className="text-sm font-medium">Íconos de alerta</h3>
          <SignalLegend stacked />
        </section>
        {config && (
          <section className="flex flex-col gap-2 border-t pt-3">
            <h3 className="text-sm font-medium">Datos</h3>
            <ControllerSourcesDetails config={config} activity={activity} analyzing={analyzing} />
          </section>
        )}
      </PopoverContent>
    </Popover>
  )
}
