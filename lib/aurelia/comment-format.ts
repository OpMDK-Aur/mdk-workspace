/**
 * Formato de los comentarios de clientes de Aurelia: markdown acotado guardado
 * como texto. Negrita `**`, cursiva `*`, código `` ` `` y bloques ```,
 * listas `- ` y `1. `, links, menciones `@Nombre Apellido`, e imágenes y
 * archivos como links a nuestro storage, que se muestran como adjuntos.
 */

export const STORAGE_PREFIX = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/task-files/`
export const MAX_COMMENT_CHARS = 12000

export type Attachment = { kind: 'image' | 'file'; name: string; url: string }
export type Mentionable = { id: string; name: string }

export type Inline =
  | { type: 'text'; value: string }
  | { type: 'bold' | 'italic'; children: Inline[] }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; url: string }
  | { type: 'mention'; name: string; id: string }

export type Block =
  | { type: 'paragraph'; lines: Inline[][] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'code'; value: string }

const ATTACHMENT = /(!?)\[([^\]\n]*)\]\((https:\/\/[^\s)]+)\)/g
const isStorageUrl = (url: string) => url.startsWith(STORAGE_PREFIX)
const cleanName = (name: string) => name.replace(/[[\]\n]/g, '').trim()

/** Separa el texto editable de sus adjuntos, así el borrador nunca muestra URLs de storage. */
export function splitDraft(stored: string): { text: string; attachments: Attachment[] } {
  const attachments: Attachment[] = []
  const text = stored.replace(ATTACHMENT, (raw, bang: string, name: string, url: string) => {
    if (!isStorageUrl(url)) return raw
    attachments.push({ kind: bang ? 'image' : 'file', name: name || (bang ? 'Imagen' : 'Archivo'), url })
    return ''
  })
  return { text: text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), attachments }
}

export function joinDraft(text: string, attachments: Attachment[]) {
  const markers = attachments.map((item) => `${item.kind === 'image' ? '!' : ''}[${cleanName(item.name) || 'adjunto'}](${item.url})`).join('\n')
  return [text.trim(), markers].filter(Boolean).join('\n\n')
}

/** Ids de las personas mencionadas con `@Nombre`. Gana el nombre más largo ("Ana María" antes que "Ana"). */
export function extractMentions(text: string, people: Mentionable[], excludeId?: string) {
  const sorted = [...people].filter((person) => person.name.trim()).sort((a, b) => b.name.length - a.name.length)
  const ids = new Set<string>()
  const lower = text.toLowerCase()
  for (let index = lower.indexOf('@'); index !== -1; index = lower.indexOf('@', index + 1)) {
    const rest = lower.slice(index + 1)
    const person = sorted.find((candidate) => rest.startsWith(candidate.name.toLowerCase()) && !/[\p{L}\p{N}]/u.test(rest.charAt(candidate.name.length)))
    if (person && person.id !== excludeId) ids.add(person.id)
  }
  return [...ids]
}

/** Texto plano para notificaciones y búsquedas: sin marcas de formato ni adjuntos. */
export function plainText(stored: string) {
  return splitDraft(stored)
    .text.replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/(\*\*|`|\*)/g, '')
    .replace(/^\s*(?:[-*]|\d+\.)\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
}

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+?\*\*)|(\*[^*\s][^*\n]*?\*)|(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))|((?:https?:\/\/|www\.)[^\s<>"]*[^\s<>".,;:!?)])/g

function parseMentions(value: string, people: Mentionable[]): Inline[] {
  if (!value.includes('@') || people.length === 0) return [{ type: 'text', value }]
  const sorted = [...people].sort((a, b) => b.name.length - a.name.length)
  const out: Inline[] = []
  let buffer = ''
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === '@') {
      const rest = value.slice(index + 1)
      const person = sorted.find((candidate) => rest.toLowerCase().startsWith(candidate.name.toLowerCase()) && !/[\p{L}\p{N}]/u.test(rest.charAt(candidate.name.length)))
      if (person) {
        if (buffer) out.push({ type: 'text', value: buffer })
        buffer = ''
        out.push({ type: 'mention', name: rest.slice(0, person.name.length), id: person.id })
        index += person.name.length
        continue
      }
    }
    buffer += value[index]
  }
  if (buffer) out.push({ type: 'text', value: buffer })
  return out
}

export function parseInline(value: string, people: Mentionable[] = []): Inline[] {
  const out: Inline[] = []
  let last = 0
  for (const match of value.matchAll(INLINE)) {
    const [raw, code, bold, italic, link, url] = match
    if (match.index > last) out.push(...parseMentions(value.slice(last, match.index), people))
    if (code) out.push({ type: 'code', value: code.slice(1, -1) })
    else if (bold) out.push({ type: 'bold', children: parseInline(bold.slice(2, -2), people) })
    else if (italic) out.push({ type: 'italic', children: parseInline(italic.slice(1, -1), people) })
    else if (link) {
      const [, label, href] = link.match(/^\[([^\]]+)\]\((.+)\)$/) ?? []
      out.push({ type: 'link', label, url: href })
    } else if (url) out.push({ type: 'link', label: url, url: url.startsWith('www.') ? `https://${url}` : url })
    last = match.index + raw.length
  }
  if (last < value.length) out.push(...parseMentions(value.slice(last), people))
  return out
}

const BULLET = /^\s*[-*•]\s+(.*)$/
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/

export function parseBlocks(text: string, people: Mentionable[] = []): Block[] {
  const blocks: Block[] = []
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  let paragraph: Inline[][] = []
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', lines: paragraph })
    paragraph = []
  }

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim().startsWith('```')) {
      flush()
      const body: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trim().startsWith('```')) body.push(lines[index++])
      blocks.push({ type: 'code', value: body.join('\n') })
      continue
    }
    const bullet = line.match(BULLET)
    const numbered = bullet ? null : line.match(NUMBERED)
    if (bullet || numbered) {
      flush()
      const ordered = Boolean(numbered)
      const pattern = ordered ? NUMBERED : BULLET
      const items: Inline[][] = []
      while (index < lines.length && pattern.test(lines[index])) items.push(parseInline(lines[index++].match(pattern)![1], people))
      index -= 1
      blocks.push({ type: 'list', ordered, items })
      continue
    }
    if (!line.trim()) flush()
    else paragraph.push(parseInline(line, people))
  }
  flush()
  return blocks
}

type Selection = { value: string; start: number; end: number }
export type Edit = { value: string; start: number; end: number }

/** Envuelve la selección con una marca (o la inserta vacía con el cursor adentro). */
export function wrapSelection({ value, start, end }: Selection, marker: string, placeholder: string): Edit {
  const selected = value.slice(start, end) || placeholder
  const next = `${value.slice(0, start)}${marker}${selected}${marker}${value.slice(end)}`
  return { value: next, start: start + marker.length, end: start + marker.length + selected.length }
}

/** Convierte las líneas seleccionadas en lista con viñetas o numerada (o la quita si ya lo era). */
export function toggleList({ value, start, end }: Selection, ordered: boolean): Edit {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1
  const lineEndIndex = value.indexOf('\n', end)
  const lineEnd = lineEndIndex === -1 ? value.length : lineEndIndex
  const lines = value.slice(lineStart, lineEnd).split('\n')
  const pattern = ordered ? NUMBERED : BULLET
  const already = lines.every((line) => pattern.test(line))
  const next = lines.map((line, position) => {
    const bare = line.replace(BULLET, '$1').replace(NUMBERED, '$1')
    return already ? bare : `${ordered ? `${position + 1}. ` : '- '}${bare}`
  }).join('\n')
  return { value: `${value.slice(0, lineStart)}${next}${value.slice(lineEnd)}`, start: lineStart, end: lineStart + next.length }
}

/** Código en línea, o bloque si la selección tiene varias líneas. */
export function toggleCode(selection: Selection): Edit {
  const selected = selection.value.slice(selection.start, selection.end)
  if (!selected.includes('\n')) return wrapSelection(selection, '`', 'código')
  const { value, start, end } = selection
  const before = start > 0 && value[start - 1] !== '\n' ? '\n' : ''
  const block = `${before}\`\`\`\n${selected}\n\`\`\`\n`
  return { value: `${value.slice(0, start)}${block}${value.slice(end)}`, start: start + before.length + 4, end: start + before.length + 4 + selected.length }
}

/** Si el cursor está escribiendo una mención (`@ju`), devuelve dónde empieza y qué se busca. */
export function mentionQuery(value: string, caret: number) {
  const at = value.lastIndexOf('@', caret - 1)
  if (at === -1 || (at > 0 && /[\p{L}\p{N}]/u.test(value.charAt(at - 1)))) return null
  const query = value.slice(at + 1, caret)
  if (query.length > 30 || /\n/.test(query) || /\s{2}/.test(query)) return null
  return { start: at, query }
}
