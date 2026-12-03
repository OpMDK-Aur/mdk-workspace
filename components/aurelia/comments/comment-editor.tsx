'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { AtSign, Bold, Code, ImagePlus, Italic, List, ListOrdered, Loader2, Paperclip, Send, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  MAX_COMMENT_CHARS,
  joinDraft,
  mentionQuery,
  splitDraft,
  toggleCode,
  toggleList,
  wrapSelection,
  type Attachment,
  type Edit,
  type Mentionable,
} from '@/lib/aurelia/comment-format'
import { MAX_ATTACHMENT_BYTES, sanitizeFileName, uploadTaskFile } from '@/lib/tasks/upload-with-progress'
import { cn } from '@/lib/utils'
import { AttachmentList } from './comment-body'

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

type Props = {
  /** Texto guardado (al editar). */
  initial?: string
  people: Mentionable[]
  /** Carpeta del storage donde quedan los adjuntos. */
  folder: string
  placeholder?: string
  submitLabel?: string
  disabled?: boolean
  autoFocus?: boolean
  onSubmit: (text: string) => Promise<boolean>
  onCancel?: () => void
}

function ToolButton({ label, shortcut, onClick, disabled, children }: { label: string; shortcut?: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="size-7" onMouseDown={(event) => event.preventDefault()} onClick={onClick} disabled={disabled} aria-label={label}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{shortcut ? `${label} (${shortcut})` : label}</TooltipContent>
    </Tooltip>
  )
}

/**
 * Editor de comentarios: formato con barra y atajos, menciones con `@`,
 * imágenes pegadas o arrastradas y archivos adjuntos.
 */
export function CommentEditor({ initial = '', people, folder, placeholder = 'Escribí un comentario...', submitLabel = 'Comentar', disabled, autoFocus, onSubmit, onCancel }: Props) {
  const draft = useMemo(() => splitDraft(initial), [initial])
  const [text, setText] = useState(draft.text)
  const [attachments, setAttachments] = useState<Attachment[]>(draft.attachments)
  const [uploading, setUploading] = useState(0)
  const [sending, setSending] = useState(false)
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()
  const textareaId = useId()

  const suggestions = useMemo(() => {
    if (!mention) return []
    const query = normalize(mention.query.trim())
    return people.filter((person) => normalize(person.name).split(/\s+/).some((part) => part.startsWith(query)) || normalize(person.name).startsWith(query)).slice(0, 6)
  }, [mention, people])
  const showSuggestions = mention !== null && suggestions.length > 0

  const apply = (edit: Edit) => {
    setText(edit.value)
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.setSelectionRange(edit.start, edit.end)
    })
  }

  const selection = () => {
    const element = textareaRef.current
    return { value: text, start: element?.selectionStart ?? text.length, end: element?.selectionEnd ?? text.length }
  }

  const updateMention = (value: string, caret: number) => {
    const next = mentionQuery(value, caret)
    setMention(next)
    setActive(0)
  }

  const chooseMention = (person: Mentionable) => {
    if (!mention) return
    const caret = textareaRef.current?.selectionStart ?? text.length
    const insert = `@${person.name} `
    const value = `${text.slice(0, mention.start)}${insert}${text.slice(caret)}`
    setMention(null)
    apply({ value, start: mention.start + insert.length, end: mention.start + insert.length })
  }

  const startMention = () => {
    const { start, end } = selection()
    const before = start > 0 && !/\s/.test(text[start - 1]) ? ' ' : ''
    const value = `${text.slice(0, start)}${before}@${text.slice(end)}`
    const caret = start + before.length + 1
    apply({ value, start: caret, end: caret })
    setMention({ start: caret - 1, query: '' })
  }

  const upload = async (files: File[], forceKind?: Attachment['kind']) => {
    for (const file of files) {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        toast.error(`${file.name || 'El archivo'} pesa más de 25 MB.`)
        continue
      }
      const kind: Attachment['kind'] = forceKind ?? (file.type.startsWith('image/') ? 'image' : 'file')
      setUploading((count) => count + 1)
      try {
        const extension = file.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png'
        const original = file.name || `captura.${extension}`
        const safe = sanitizeFileName(original) || `adjunto.${extension}`
        const url = await uploadTaskFile(file, `aurelia-clientes/${folder}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safe}`, () => {})
        setAttachments((current) => [...current, { kind, name: original, url }])
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'No se pudo subir el archivo.')
      } finally {
        setUploading((count) => count - 1)
      }
    }
  }

  const filesFrom = (items: DataTransferItemList | null | undefined) =>
    [...(items ?? [])].filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter((file): file is File => file !== null)

  const empty = !text.trim() && attachments.length === 0
  const busy = disabled || sending

  const submit = async () => {
    if (empty || busy || uploading > 0) return
    const stored = joinDraft(text, attachments)
    if (stored.length > MAX_COMMENT_CHARS) {
      toast.error('El comentario es demasiado largo.')
      return
    }
    setSending(true)
    const ok = await onSubmit(stored)
    setSending(false)
    if (ok && !initial) {
      setText('')
      setAttachments([])
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    if (showSuggestions) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setActive((index) => (index + (event.key === 'ArrowDown' ? 1 : suggestions.length - 1)) % suggestions.length)
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        chooseMention(suggestions[active])
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setMention(null)
        return
      }
    }
    const mod = event.metaKey || event.ctrlKey
    if (mod && event.key === 'Enter') {
      event.preventDefault()
      void submit()
    } else if (mod && event.key.toLowerCase() === 'b') {
      event.preventDefault()
      apply(wrapSelection(selection(), '**', 'texto'))
    } else if (mod && event.key.toLowerCase() === 'i') {
      event.preventDefault()
      apply(wrapSelection(selection(), '*', 'texto'))
    } else if (event.key === 'Escape' && onCancel) {
      event.preventDefault()
      onCancel()
    }
  }

  return (
    <form
      className="flex flex-col gap-2 rounded-lg border bg-card p-3 focus-within:ring-2 focus-within:ring-ring/40"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <div className="flex flex-wrap items-center gap-0.5 border-b pb-1.5" role="toolbar" aria-label="Formato del comentario" aria-controls={textareaId}>
        <ToolButton label="Negrita" shortcut="Ctrl+B" onClick={() => apply(wrapSelection(selection(), '**', 'texto'))} disabled={busy}><Bold className="size-4" aria-hidden="true" /></ToolButton>
        <ToolButton label="Cursiva" shortcut="Ctrl+I" onClick={() => apply(wrapSelection(selection(), '*', 'texto'))} disabled={busy}><Italic className="size-4" aria-hidden="true" /></ToolButton>
        <ToolButton label="Lista con viñetas" onClick={() => apply(toggleList(selection(), false))} disabled={busy}><List className="size-4" aria-hidden="true" /></ToolButton>
        <ToolButton label="Lista numerada" onClick={() => apply(toggleList(selection(), true))} disabled={busy}><ListOrdered className="size-4" aria-hidden="true" /></ToolButton>
        <ToolButton label="Código" onClick={() => apply(toggleCode(selection()))} disabled={busy}><Code className="size-4" aria-hidden="true" /></ToolButton>
        <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
        <ToolButton label="Mencionar a un compañero" onClick={startMention} disabled={busy || people.length === 0}><AtSign className="size-4" aria-hidden="true" /></ToolButton>
        <ToolButton label="Adjuntar imagen" onClick={() => imageInputRef.current?.click()} disabled={busy}><ImagePlus className="size-4" aria-hidden="true" /></ToolButton>
        <ToolButton label="Adjuntar archivo" onClick={() => fileInputRef.current?.click()} disabled={busy}><Paperclip className="size-4" aria-hidden="true" /></ToolButton>
        <input ref={imageInputRef} type="file" accept="image/*" multiple hidden onChange={(event) => { void upload([...(event.target.files ?? [])], 'image'); event.target.value = '' }} />
        <input ref={fileInputRef} type="file" multiple hidden onChange={(event) => { void upload([...(event.target.files ?? [])]); event.target.value = '' }} />
      </div>

      <div className="relative">
        <label htmlFor={textareaId} className="sr-only">{initial ? 'Editar comentario' : 'Nuevo comentario'}</label>
        <textarea
          ref={textareaRef}
          id={textareaId}
          value={text}
          autoFocus={autoFocus}
          onChange={(event) => {
            setText(event.target.value)
            updateMention(event.target.value, event.target.selectionStart)
          }}
          onClick={(event) => updateMention(text, event.currentTarget.selectionStart)}
          onBlur={() => setTimeout(() => setMention(null), 150)}
          onKeyDown={handleKeyDown}
          onPaste={(event) => {
            const files = filesFrom(event.clipboardData?.items)
            if (files.length === 0) return
            event.preventDefault()
            void upload(files)
          }}
          onDragOver={(event) => {
            if ([...event.dataTransfer.items].some((item) => item.kind === 'file')) event.preventDefault()
          }}
          onDrop={(event) => {
            const files = filesFrom(event.dataTransfer?.items)
            if (files.length === 0) return
            event.preventDefault()
            void upload(files)
          }}
          placeholder={placeholder}
          rows={3}
          disabled={busy}
          role="combobox"
          aria-expanded={showSuggestions}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={showSuggestions ? `${listboxId}-${active}` : undefined}
          className="field-sizing-content block max-h-80 min-h-20 w-full resize-none bg-transparent text-sm leading-relaxed outline-none placeholder:text-muted-foreground disabled:opacity-60"
        />
        {showSuggestions && (
          <ul id={listboxId} role="listbox" aria-label="Compañeros" className="absolute inset-x-0 top-full z-20 mt-1 flex max-w-72 flex-col overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
            {suggestions.map((person, index) => (
              <li
                key={person.id}
                id={`${listboxId}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => {
                  event.preventDefault()
                  chooseMention(person)
                }}
                onMouseEnter={() => setActive(index)}
                className={cn('flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm', index === active && 'bg-accent text-accent-foreground')}
              >
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary" aria-hidden="true">
                  {person.name.charAt(0).toUpperCase()}
                </span>
                {person.name}
              </li>
            ))}
          </ul>
        )}
      </div>

      <AttachmentList
        attachments={attachments}
        renderAction={(attachment, index) => (
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="absolute -right-2 -top-2 size-6 rounded-full border shadow-sm"
            onClick={() => setAttachments((current) => current.filter((_, position) => position !== index))}
            aria-label={`Quitar ${attachment.name}`}
          >
            <X className="size-3" aria-hidden="true" />
          </Button>
        )}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {uploading > 0 ? 'Subiendo adjuntos…' : 'Pegá imágenes con Ctrl + V · Ctrl + Enter para enviar'}
        </span>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={sending}>
              Cancelar
            </Button>
          )}
          <Button type="submit" size="sm" disabled={busy || empty || uploading > 0}>
            {sending ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Send className="size-4" aria-hidden="true" />}
            {submitLabel}
          </Button>
        </div>
      </div>
    </form>
  )
}
