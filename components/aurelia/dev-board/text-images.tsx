'use client'

import { Fragment, useRef, useState } from 'react'
import { FileSpreadsheet, FileText, FileVideo, Paperclip, X, ZoomIn } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { MAX_ATTACHMENT_BYTES, sanitizeFileName, uploadTaskFile } from '@/lib/tasks/upload-with-progress'
import { cn } from '@/lib/utils'

// Images are stored as `![nombre](url)` and other files as `[adjunto: nombre](url)`.
const ATTACHMENT_MARKER = /(?:!\[([^\]\n]*)\]|\[adjunto: ([^\]\n]*)\])\((https:\/\/[^\s)]+)\)/g
const ALLOWED_PREFIX = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/task-files/`

// Only our own storage URLs render, so a pasted marker can't load or link arbitrary third-party files.
const isAllowedUrl = (url: string) => url.startsWith(ALLOWED_PREFIX)

export type AttachmentKind = 'image' | 'video' | 'file'
export type AttachedImage = { alt: string; url: string; kind: AttachmentKind }

const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|ogv)$/i
const SHEET_EXTENSIONS = /\.(csv|xlsx?|ods)$/i
const kindOfName = (name: string): Exclude<AttachmentKind, 'image'> => (VIDEO_EXTENSIONS.test(name) ? 'video' : 'file')

type Segment = { type: 'text'; value: string } | { type: 'attachment'; attachment: AttachedImage; raw: string }

function splitText(text: string): Segment[] {
  const segments: Segment[] = []
  let last = 0
  for (const match of text.matchAll(ATTACHMENT_MARKER)) {
    const [raw, imageAlt, fileName, url] = match
    if (!isAllowedUrl(url)) continue
    if (match.index > last) segments.push({ type: 'text', value: text.slice(last, match.index) })
    const attachment: AttachedImage =
      imageAlt !== undefined ? { alt: imageAlt || 'Imagen adjunta', url, kind: 'image' } : { alt: fileName || 'Archivo adjunto', url, kind: kindOfName(fileName ?? '') }
    segments.push({ type: 'attachment', attachment, raw })
    last = match.index + raw.length
  }
  if (last < text.length) segments.push({ type: 'text', value: text.slice(last) })
  return segments
}

export function InlineImage({ url, alt, className }: { url: string; alt: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => { setZoomed(false); setOpen(true) }}
        className={cn('group/img relative block w-fit cursor-zoom-in overflow-hidden rounded-md border bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
        aria-label={`Ampliar ${alt}`}
      >
        <img src={url} alt={alt} loading="lazy" className="max-h-72 max-w-full object-contain" />
        <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-md bg-background/80 opacity-0 transition-opacity group-hover/img:opacity-100 group-focus-visible/img:opacity-100" aria-hidden="true">
          <ZoomIn className="size-3.5" />
        </span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[92vh] w-[95vw] max-w-[95vw] flex-col gap-3 p-3 sm:max-w-[95vw]">
          <DialogTitle className="truncate pr-8 text-sm font-medium">{alt}</DialogTitle>
          <div className={cn('min-h-0 flex-1 overflow-auto rounded-md bg-muted/40', !zoomed && 'flex items-center justify-center')}>
            <button
              type="button"
              onClick={() => setZoomed((value) => !value)}
              className={cn('block', zoomed ? 'cursor-zoom-out' : 'cursor-zoom-in')}
              aria-label={zoomed ? 'Ajustar a la pantalla' : 'Ver en tamaño real'}
            >
              <img src={url} alt={alt} className={zoomed ? 'max-w-none' : 'max-h-[80vh] max-w-full object-contain'} />
            </button>
          </div>
          <p className="text-xs text-muted-foreground">Hacé clic en la imagen para {zoomed ? 'ajustarla a la pantalla' : 'verla en tamaño real'}.</p>
        </DialogContent>
      </Dialog>
    </>
  )
}

function FileChip({ attachment, className }: { attachment: AttachedImage; className?: string }) {
  const Icon = attachment.kind === 'video' ? FileVideo : SHEET_EXTENSIONS.test(attachment.alt) ? FileSpreadsheet : FileText
  return (
    <a
      href={attachment.url}
      target="_blank"
      rel="noreferrer noopener"
      className={cn('flex max-w-64 items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', className)}
      title={`Abrir ${attachment.alt}`}
    >
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="truncate">{attachment.alt}</span>
    </a>
  )
}

/** Un adjunto ya guardado: imagen ampliable, video con reproductor o archivo para abrir/descargar. */
function AttachmentView({ attachment }: { attachment: AttachedImage }) {
  if (attachment.kind === 'image') return <InlineImage url={attachment.url} alt={attachment.alt} />
  if (attachment.kind === 'video') {
    return (
      <div className="flex flex-col gap-1.5">
        <video src={attachment.url} controls preload="metadata" className="max-h-72 max-w-full rounded-md border bg-muted">
          <track kind="captions" />
        </video>
        <FileChip attachment={attachment} className="w-fit" />
      </div>
    )
  }
  return <FileChip attachment={attachment} className="w-fit" />
}

/** Text with its attached files rendered in place. */
export function TextWithImages({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2 text-sm leading-relaxed', className)}>
      {splitText(text).map((segment, index) => (
        <Fragment key={index}>
          {segment.type === 'attachment' ? (
            <AttachmentView attachment={segment.attachment} />
          ) : segment.value.trim() ? (
            <p className="whitespace-pre-wrap break-words text-pretty">{segment.value.replace(/^\n+|\n+$/g, '')}</p>
          ) : null}
        </Fragment>
      ))}
    </div>
  )
}

/** Separates a stored text into the editable text and its attachments, so drafts never show raw URLs. */
export function splitDraft(text: string): { text: string; images: AttachedImage[] } {
  const segments = splitText(text)
  return {
    text: segments.filter((segment) => segment.type === 'text').map((segment) => segment.value).join('').replace(/\n{3,}/g, '\n\n').trim(),
    images: segments.flatMap((segment) => (segment.type === 'attachment' ? [segment.attachment] : [])),
  }
}

export function joinDraft(text: string, images: AttachedImage[]) {
  const markers = images
    .map((item) => {
      const name = item.alt.replace(/[[\]]/g, '')
      return item.kind === 'image' ? `![${name}](${item.url})` : `[adjunto: ${name}](${item.url})`
    })
    .join('\n')
  return [text.trim(), markers].filter(Boolean).join('\n\n')
}

/** Attachments of a draft (images as thumbnails, other files as chips), each removable. */
export function AttachedImages({ images, onRemove }: { images: AttachedImage[]; onRemove: (index: number) => void }) {
  if (images.length === 0) return null
  return (
    <ul className="flex flex-wrap items-start gap-2" aria-label="Archivos adjuntos">
      {images.map((item, index) => (
        <li key={`${item.url}-${index}`} className="relative">
          {item.kind === 'image' ? <InlineImage url={item.url} alt={item.alt} className="[&_img]:h-20 [&_img]:w-auto" /> : <FileChip attachment={item} className="pr-6" />}
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="absolute -right-2 -top-2 size-6 rounded-full border shadow-sm"
            onClick={() => onRemove(index)}
            aria-label={`Quitar ${item.alt}`}
          >
            <X className="size-3" aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  )
}

/** Uploads pasted, dropped or picked files and keeps them next to the draft instead of inside its text. */
export function useImageAttachments({ folder, initial = [] }: { folder: string; initial?: AttachedImage[] }) {
  const [images, setImages] = useState<AttachedImage[]>(initial)
  const [uploading, setUploading] = useState(0)

  const upload = async (files: File[]) => {
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast.error(`${file.name || 'El archivo'} pesa más de 25 MB.`)
        continue
      }
      setUploading((count) => count + 1)
      try {
        const isImage = file.type.startsWith('image/')
        const extension = file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || (isImage ? 'png' : 'bin')
        const name = sanitizeFileName(file.name || `${isImage ? 'captura' : 'archivo'}.${extension}`) || `archivo.${extension}`
        const url = await uploadTaskFile(file, `aurelia-dev/${folder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${name}`, () => {})
        const kind: AttachmentKind = isImage ? 'image' : file.type.startsWith('video/') ? 'video' : kindOfName(name)
        setImages((current) => [...current, { alt: name, url, kind }])
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'No se pudo subir el archivo.')
      } finally {
        setUploading((count) => count - 1)
      }
    }
  }

  const filesOf = (items: DataTransferItemList | null | undefined) =>
    [...(items ?? [])].filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter((file): file is File => file !== null)

  return {
    images,
    setImages,
    remove: (index: number) => setImages((current) => current.filter((_, position) => position !== index)),
    uploading: uploading > 0,
    upload,
    textareaProps: {
      onPaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const files = filesOf(event.clipboardData?.items)
        if (files.length === 0) return
        event.preventDefault()
        void upload(files)
      },
      onDragOver: (event: React.DragEvent<HTMLTextAreaElement>) => {
        if ([...event.dataTransfer.items].some((item) => item.kind === 'file')) event.preventDefault()
      },
      onDrop: (event: React.DragEvent<HTMLTextAreaElement>) => {
        const files = filesOf(event.dataTransfer?.items)
        if (files.length === 0) return
        event.preventDefault()
        void upload(files)
      },
    },
  }
}

export function AttachImageButton({ onFiles, uploading, disabled, className }: { onFiles: (files: File[]) => void; uploading: boolean; disabled?: boolean; className?: string }) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
      <Button type="button" variant="ghost" size="sm" className={cn('h-7 gap-1.5 text-xs', className)} onClick={() => inputRef.current?.click()} disabled={disabled || uploading} title="Imágenes, videos, PDF, CSV, Word, Excel… hasta 25 MB">
        {uploading ? <Spinner /> : <Paperclip className="size-3.5" aria-hidden="true" />}
        {uploading ? 'Subiendo...' : 'Adjuntar archivo'}
      </Button>
    </>
  )
}
