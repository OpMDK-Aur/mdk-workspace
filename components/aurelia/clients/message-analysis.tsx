'use client'

import { useState } from 'react'
import { Loader2, RefreshCw, ScanSearch } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ACTIVITY_WINDOWS, type ActivityWindowHours } from '@/lib/aurelia/controller-shared'
import { activityUrl, fetchActivity, useControllerActivity } from '../controller/use-controller-activity'
import { windowLabel } from '../controller/controller-ui'

/** Recorre `messages` solo a pedido, con la ventana elegida. */
export function useMessageAnalysis() {
  const [hours, setHours] = useState<ActivityWindowHours>(24)
  const [analysisHours, setAnalysisHours] = useState<ActivityWindowHours | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const { data, isLoading, mutate } = useControllerActivity(analysisHours)

  const run = async () => {
    if (analysisHours !== hours) {
      setAnalysisHours(hours)
      return
    }
    setRefreshing(true)
    try {
      await mutate(fetchActivity(`${activityUrl(hours)}&refresh=1`), { revalidate: false })
    } finally {
      setRefreshing(false)
    }
  }

  return {
    hours,
    setHours,
    analysisHours,
    activity: data ?? null,
    ready: data?.available ? data : null,
    analyzing: isLoading || refreshing,
    run,
  }
}

export type MessageAnalysis = ReturnType<typeof useMessageAnalysis>

export function MessageAnalysisControl({ analysis, compact = false }: { analysis: MessageAnalysis; compact?: boolean }) {
  const current = analysis.ready && analysis.analysisHours === analysis.hours
  return (
    <div className="flex flex-wrap items-center gap-2">
      {analysis.ready ? (
        <span className="text-xs text-muted-foreground">
          Mensajes analizados: últimas {windowLabel(analysis.ready.hours)}
          {analysis.ready.sources.messages.truncated ? ' (parcial)' : ''}
        </span>
      ) : !compact ? (
        <span className="text-xs text-muted-foreground">Errores de envío y WhatsApp Web aparecen al analizar mensajes</span>
      ) : null}
      <Select value={String(analysis.hours)} onValueChange={(value) => analysis.setHours(Number(value) as ActivityWindowHours)}>
        <SelectTrigger className="h-9 w-32" aria-label="Ventana de mensajes">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ACTIVITY_WINDOWS.map((option) => (
            <SelectItem key={option} value={String(option)}>
              Últimas {windowLabel(option)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant={current ? 'outline' : 'default'} onClick={analysis.run} disabled={analysis.analyzing}>
        {analysis.analyzing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : current ? <RefreshCw className="size-4" aria-hidden="true" /> : <ScanSearch className="size-4" aria-hidden="true" />}
        {analysis.analyzing ? 'Analizando…' : current ? 'Volver a analizar' : 'Analizar mensajes'}
      </Button>
    </div>
  )
}
