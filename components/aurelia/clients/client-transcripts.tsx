'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ChevronDown, ExternalLink, FileText, Link2, Loader2, RefreshCw, Unlink } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { AureliaTranscript, AureliaTranscriptSync, AureliaTranscriptsData, UnmatchedMeeting } from '@/lib/aurelia/transcripts-shared'

const SYNC_KEY = 'aurelia-transcripts-sync'
/** Una sincronización con Drive cada 10 minutos por sesión alcanza: el cron diario cubre el resto. */
const SYNC_INTERVAL_MS = 10 * 60 * 1000

const fetchJson = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? 'No se pudo cargar.')
  return body as T
}

const syncKey = (clientId: string) => `${SYNC_KEY}:${clientId}`

const syncDrive = async (clientId: string): Promise<AureliaTranscriptSync> => {
  const response = await fetch('/api/aurelia/transcripts/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ clientId }),
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) return { status: 'unavailable', message: body.error ?? 'No se pudo sincronizar.' }
  return body as AureliaTranscriptSync
}

const listKey = (clientId: string) => `/api/aurelia/transcripts?clientId=${encodeURIComponent(clientId)}`

const formatMeeting = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso)) : 'Sin fecha'

function TranscriptItem({ transcript, onUnlink }: { transcript: AureliaTranscript; onUnlink: (transcript: AureliaTranscript) => void }) {
  const [open, setOpen] = useState(false)
  const content = useSWR<{ content: string }>(open ? `/api/aurelia/transcripts/${transcript.id}` : null, fetchJson, { revalidateOnFocus: false })
  const panelId = `minuta-${transcript.id}`

  return (
    <li className="rounded-lg border bg-card">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-start gap-3 rounded-lg p-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-chart-2/15 text-chart-2" aria-hidden="true">
          <FileText className="size-4" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-pretty text-sm font-medium">{transcript.title}</span>
          <span className="text-xs text-muted-foreground">
            {formatMeeting(transcript.meetingDate)}
            {transcript.uploadedBy ? ` · Drive de ${transcript.uploadedBy}` : ''}
          </span>
        </span>
        {transcript.link === 'manual' && <Badge variant="outline" className="shrink-0 font-normal">Vinculada</Badge>}
        <ChevronDown className={cn('mt-1 size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3 border-t p-3">
          {content.error ? (
            <p className="text-sm text-destructive">{content.error.message}</p>
          ) : !content.data ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Cargando minuta…
            </p>
          ) : (
            <div className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-md bg-muted/40 p-3 text-sm leading-relaxed" tabIndex={0} aria-label={`Contenido de ${transcript.title}`}>
              {content.data.content}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {transcript.docUrl && (
              <Button asChild variant="outline" size="sm">
                <a href={transcript.docUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" aria-hidden="true" />
                  Abrir en Drive
                </a>
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => onUnlink(transcript)}>
              <Unlink className="size-4" aria-hidden="true" />
              No es de este cliente
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

function UnmatchedList({ meetings, onLink, linking }: { meetings: UnmatchedMeeting[]; onLink: (meeting: UnmatchedMeeting) => void; linking: string | null }) {
  const [open, setOpen] = useState(false)
  if (meetings.length === 0) return null
  return (
    <div className="rounded-lg border border-dashed">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-lg p-3 text-left text-sm text-muted-foreground hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {`${meetings.length} ${meetings.length === 1 ? 'documento con un nombre parecido' : 'documentos con nombres parecidos'} en tu Drive`}
        <ChevronDown className={cn('size-4 shrink-0 transition-transform', open && 'rotate-180')} aria-hidden="true" />
      </button>
      {open && (
        <ul className="flex flex-col divide-y border-t">
          {meetings.map((meeting) => (
            <li key={meeting.docId} className="flex items-center gap-2 p-3">
              <div className="flex min-w-0 flex-1 flex-col">
                {meeting.url ? (
                  <a href={meeting.url} target="_blank" rel="noreferrer" className="truncate text-sm font-medium hover:underline">{meeting.title}</a>
                ) : (
                  <span className="truncate text-sm font-medium">{meeting.title}</span>
                )}
                <span className="text-xs text-muted-foreground">{formatMeeting(meeting.meetingDate)}</span>
              </div>
              <Button variant="outline" size="sm" onClick={() => onLink(meeting)} disabled={linking !== null}>
                {linking === meeting.docId ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
                Vincular aquí
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Minutas de las reuniones del cliente, traídas solas del Drive de cada colaborador. */
export function ClientTranscripts({ client }: { client: { id: string; name: string } }) {
  const list = useSWR<AureliaTranscriptsData>(listKey(client.id), fetchJson, { revalidateOnFocus: false })
  const sync = useSWR<AureliaTranscriptSync>(syncKey(client.id), () => syncDrive(client.id), { revalidateOnFocus: false, revalidateIfStale: false, dedupingInterval: SYNC_INTERVAL_MS })
  const [linking, setLinking] = useState<string | null>(null)
  const [hiddenDocs, setHiddenDocs] = useState<Set<string>>(() => new Set())

  const created = sync.data?.status === 'ok' ? sync.data.created : 0
  useEffect(() => {
    if (created > 0) void list.mutate()
  }, [created]) // eslint-disable-line react-hooks/exhaustive-deps

  const transcripts = list.data?.available ? list.data.transcripts : []
  const unmatched = sync.data?.status === 'ok' ? sync.data.unmatched.filter((meeting) => !hiddenDocs.has(meeting.docId)) : []

  const refresh = async () => {
    const result = await sync.mutate(syncDrive(client.id), { revalidate: false })
    if (result?.status === 'ok') {
      await list.mutate()
      toast.success(result.created > 0 ? `${result.created} ${result.created === 1 ? 'minuta nueva' : 'minutas nuevas'}` : 'No hay minutas nuevas')
    }
  }

  const link = async (meeting: UnmatchedMeeting) => {
    setLinking(meeting.docId)
    try {
      const response = await fetch('/api/aurelia/transcripts/link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ docId: meeting.docId, clientId: client.id, clientName: client.name }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error ?? 'No se pudo vincular.')
      setHiddenDocs((current) => new Set(current).add(meeting.docId))
      await list.mutate()
      toast.success('Minuta vinculada')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'No se pudo vincular.')
    } finally {
      setLinking(null)
    }
  }

  const unlink = async (transcript: AureliaTranscript) => {
    const response = await fetch(`/api/aurelia/transcripts/${transcript.id}`, { method: 'DELETE' })
    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      toast.error(body.error ?? 'No se pudo desvincular.')
      return
    }
    await list.mutate()
    toast.success('Minuta desvinculada. No se va a volver a cargar sola en este cliente.')
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby={`minutas-${client.id}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={`minutas-${client.id}`} className="flex items-center gap-2 text-base font-semibold">
          Minutas de reuniones
          {transcripts.length > 0 && <span className="text-sm font-normal text-muted-foreground tabular-nums">{transcripts.length}</span>}
        </h2>
        <Button variant="ghost" size="sm" onClick={refresh} disabled={sync.isValidating} aria-label="Buscar minutas nuevas en Drive">
          <RefreshCw className={cn('size-4', sync.isValidating && 'animate-spin')} aria-hidden="true" />
          {sync.isValidating ? 'Buscando…' : 'Drive'}
        </Button>
      </div>

      {sync.data?.status === 'needs_connection' && (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
          {sync.data.message}{' '}
          <Link href="/dashboard/apps#conector-google-docs" className="font-medium text-foreground underline">Ir a Conectores</Link>
        </p>
      )}
      {sync.data?.status === 'unavailable' && list.data?.available !== false && <p className="text-xs text-muted-foreground">{sync.data.message}</p>}

      {!list.data ? (
        <p className="text-sm text-muted-foreground" role="status">Cargando minutas…</p>
      ) : !list.data.available ? (
        <p className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">{list.data.message}</p>
      ) : transcripts.length === 0 ? (
        <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
          {sync.isValidating ? 'Buscando reuniones en Drive…' : 'Todavía no hay minutas de reuniones con este cliente.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {transcripts.map((transcript) => <TranscriptItem key={transcript.id} transcript={transcript} onUnlink={unlink} />)}
        </ul>
      )}

      {list.data?.available && <UnmatchedList meetings={unmatched} onLink={link} linking={linking} />}
    </section>
  )
}
