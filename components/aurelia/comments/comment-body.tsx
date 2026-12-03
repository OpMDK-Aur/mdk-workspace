'use client'

import { Fragment, useMemo } from 'react'
import { FileText } from 'lucide-react'
import { InlineImage } from '@/components/aurelia/dev-board/text-images'
import { parseBlocks, splitDraft, type Attachment, type Inline, type Mentionable } from '@/lib/aurelia/comment-format'
import { cn } from '@/lib/utils'

function InlineNodes({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((node, index) => {
        switch (node.type) {
          case 'text':
            return <Fragment key={index}>{node.value}</Fragment>
          case 'bold':
            return <strong key={index} className="font-semibold"><InlineNodes nodes={node.children} /></strong>
          case 'italic':
            return <em key={index}><InlineNodes nodes={node.children} /></em>
          case 'code':
            return <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{node.value}</code>
          case 'mention':
            return <span key={index} className="rounded bg-primary/10 px-1 font-medium text-primary">@{node.name}</span>
          case 'link':
            return (
              <a key={index} href={node.url} target="_blank" rel="noreferrer noopener" className="break-all font-medium text-primary underline underline-offset-2">
                {node.label}
              </a>
            )
        }
      })}
    </>
  )
}

export function AttachmentList({ attachments, renderAction }: { attachments: Attachment[]; renderAction?: (attachment: Attachment, index: number) => React.ReactNode }) {
  if (attachments.length === 0) return null
  const images = attachments.map((item, index) => ({ item, index })).filter(({ item }) => item.kind === 'image')
  const files = attachments.map((item, index) => ({ item, index })).filter(({ item }) => item.kind === 'file')
  return (
    <div className="flex flex-col gap-2">
      {images.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Imágenes adjuntas">
          {images.map(({ item, index }) => (
            <li key={`${item.url}-${index}`} className="relative">
              <InlineImage url={item.url} alt={item.name} className="[&_img]:max-h-40" />
              {renderAction?.(item, index)}
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Archivos adjuntos">
          {files.map(({ item, index }) => (
            <li key={`${item.url}-${index}`} className="relative">
              <a
                href={item.url}
                target="_blank"
                rel="noreferrer noopener"
                className="flex max-w-60 items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="truncate">{item.name}</span>
              </a>
              {renderAction?.(item, index)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Comentario con formato, menciones y adjuntos. Nunca usa HTML crudo: todo se arma con elementos de React. */
export function CommentBody({ text, people = [], className }: { text: string; people?: Mentionable[]; className?: string }) {
  const { blocks, attachments } = useMemo(() => {
    const draft = splitDraft(text)
    return { blocks: parseBlocks(draft.text, people), attachments: draft.attachments }
  }, [text, people])

  return (
    <div className={cn('flex min-w-0 flex-col gap-2 break-words text-sm leading-relaxed', className)}>
      {blocks.map((block, index) => {
        if (block.type === 'code') {
          return <pre key={index} className="overflow-x-auto rounded-md bg-muted p-2.5 font-mono text-xs leading-relaxed"><code>{block.value}</code></pre>
        }
        if (block.type === 'list') {
          const List = block.ordered ? 'ol' : 'ul'
          return (
            <List key={index} className={cn('flex flex-col gap-0.5 pl-5', block.ordered ? 'list-decimal' : 'list-disc')}>
              {block.items.map((item, position) => <li key={position} className="text-pretty"><InlineNodes nodes={item} /></li>)}
            </List>
          )
        }
        return (
          <p key={index} className="text-pretty">
            {block.lines.map((line, position) => (
              <Fragment key={position}>
                {position > 0 && <br />}
                <InlineNodes nodes={line} />
              </Fragment>
            ))}
          </p>
        )
      })}
      <AttachmentList attachments={attachments} />
    </div>
  )
}
