'use client'

import { Fragment, useRef, useState } from 'react'
import { ImagePlus, X, ZoomIn } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { sanitizeFileName, uploadTaskFile } from '@/lib/tasks/upload-with-progress'
import { cn } from '@/lib/utils'

const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const IMAGE_MARKER = /!\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)/g
const ALLOWED_PREFIX = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/task-files/`

// Images are stored inside the text as `![nombre](url)`; only our own storage URLs render, so a
// pasted marker can't load arbitrary third-party images.
const isAllowedImageUrl = (url: string) => url.startsWith(ALLOWED_PREFIX)

type Segment = { type: 'text'; value: string } | { type: 'image'; alt: string; url: string; raw: string }

function splitText(text: string): Segment[] {
  const segments: Segment[] = []
  let last = 0
  for (const match of text.matchAll(IMAGE_MARKER)) {
    const [raw, alt, url] = match
    if (!isAllowedImageUrl(url)) continue
    if (match.index > last) segments.push({ type: 'text', value: text.slice(last, match.index) })
    segments.push({ type: 'image', alt: alt || 'Imagen adjunta', url, raw })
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

/** Text with its attached images rendered in place. */
export function TextWithImages({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2 text-sm leading-relaxed', className)}>
      {splitText(text).map((segment, index) => (
        <Fragment key={index}>
          {segment.type === 'image' ? (
            <InlineImage url={segment.url} alt={segment.alt} />
          ) : segment.value.trim() ? (
            <p className="whitespace-pre-wrap break-words text-pretty">{segment.value.replace(/^\n+|\n+$/g, '')}</p>
          ) : null}
        </Fragment>
      ))}
    </div>
  )
}

export type AttachedImage = { alt: string; url: string }

/** Separates a stored text into the editable text and its images, so drafts never show raw URLs. */
export function splitDraft(text: string): { text: string; images: AttachedImage[] } {
  const segments = splitText(text)
  return {
    text: segments.filter((segment) => segment.type === 'text').map((segment) => segment.value).join('').replace(/\n{3,}/g, '\n\n').trim(),
    images: segments.flatMap((segment) => (segment.type === 'image' ? [{ alt: segment.alt, url: segment.url }] : [])),
  }
}

export function joinDraft(text: string, images: AttachedImage[]) {
  const markers = images.map((image) => `![${image.alt.replace(/[[\]]/g, '')}](${image.url})`).join('\n')
  return [text.trim(), markers].filter(Boolean).join('\n\n')
}

/** Thumbnails of the images attached to a draft, each removable and zoomable. */
export function AttachedImages({ images, onRemove }: { images: AttachedImage[]; onRemove: (index: number) => void }) {
  if (images.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Imágenes adjuntas">
      {images.map((image, index) => (
        <li key={`${image.url}-${index}`} className="relative">
          <InlineImage url={image.url} alt={image.alt} className="[&_img]:h-20 [&_img]:w-auto" />
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="absolute -right-2 -top-2 size-6 rounded-full border shadow-sm"
            onClick={() => onRemove(index)}
            aria-label={`Quitar ${image.alt}`}
          >
            <X className="size-3" aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  )
}

/** Uploads pasted, dropped or picked images and keeps them next to the draft instead of inside its text. */
export function useImageAttachments({ folder, initial = [] }: { folder: string; initial?: AttachedImage[] }) {
  const [images, setImages] = useState<AttachedImage[]>(initial)
  const [uploading, setUploading] = useState(0)

  const upload = async (files: File[]) => {
    for (const file of files.filter((candidate) => candidate.type.startsWith('image/'))) {
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`${file.name || 'La imagen'} pesa más de 10 MB.`)
        continue
      }
      setUploading((count) => count + 1)
      try {
        const extension = file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png'
        const name = sanitizeFileName(file.name || `captura.${extension}`) || `captura.${extension}`
        const url = await uploadTaskFile(file, `aurelia-dev/${folder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${name}`, () => {})
        setImages((current) => [...current, { alt: name, url }])
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'No se pudo subir la imagen.')
      } finally {
        setUploading((count) => count - 1)
      }
    }
  }

  const imageFiles = (items: DataTransferItemList | null | undefined) =>
    [...(items ?? [])].filter((item) => item.kind === 'file' && item.type.startsWith('image/')).map((item) => item.getAsFile()).filter((file): file is File => file !== null)

  return {
    images,
    setImages,
    remove: (index: number) => setImages((current) => current.filter((_, position) => position !== index)),
    uploading: uploading > 0,
    upload,
    textareaProps: {
      onPaste: (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const files = imageFiles(event.clipboardData?.items)
        if (files.length === 0) return
        event.preventDefault()
        void upload(files)
      },
      onDragOver: (event: React.DragEvent<HTMLTextAreaElement>) => {
        if ([...event.dataTransfer.items].some((item) => item.kind === 'file')) event.preventDefault()
      },
      onDrop: (event: React.DragEvent<HTMLTextAreaElement>) => {
        const files = imageFiles(event.dataTransfer?.items)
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
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
      <Button type="button" variant="ghost" size="sm" className={cn('h-7 gap-1.5 text-xs', className)} onClick={() => inputRef.current?.click()} disabled={disabled || uploading}>
        {uploading ? <Spinner /> : <ImagePlus className="size-3.5" aria-hidden="true" />}
        {uploading ? 'Subiendo...' : 'Adjuntar imagen'}
      </Button>
    </>
  )
}
