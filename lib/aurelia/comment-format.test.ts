import { describe, expect, it } from 'vitest'
import { STORAGE_PREFIX, extractMentions, joinDraft, mentionQuery, parseBlocks, parseInline, plainText, splitDraft, toggleCode, toggleList, wrapSelection } from './comment-format'

const people = [
  { id: 'a', name: 'Ana' },
  { id: 'am', name: 'Ana María López' },
  { id: 'j', name: 'Juan Pérez' },
]

describe('adjuntos', () => {
  const image = `${STORAGE_PREFIX}aurelia/1/captura.png`
  const file = `${STORAGE_PREFIX}aurelia/1/propuesta.pdf`

  it('separa y vuelve a unir imágenes y archivos', () => {
    const stored = joinDraft('Hola', [{ kind: 'image', name: 'captura.png', url: image }, { kind: 'file', name: 'propuesta.pdf', url: file }])
    expect(splitDraft(stored)).toEqual({ text: 'Hola', attachments: [{ kind: 'image', name: 'captura.png', url: image }, { kind: 'file', name: 'propuesta.pdf', url: file }] })
  })

  it('deja los links externos en el texto', () => {
    expect(splitDraft('[Ver minuta](https://docs.google.com/x)').text).toBe('[Ver minuta](https://docs.google.com/x)')
  })
})

describe('menciones', () => {
  it('reconoce nombres de varias palabras y prefiere el más largo', () => {
    expect(extractMentions('Hola @Ana María López y @juan pérez, mirá esto', people)).toEqual(['am', 'j'])
  })

  it('no menciona a quien escribe ni a nombres cortados', () => {
    expect(extractMentions('@Juan Pérez y @Anabel', people, 'j')).toEqual([])
  })

  it('detecta la búsqueda mientras se escribe', () => {
    expect(mentionQuery('hola @ju', 8)).toEqual({ start: 5, query: 'ju' })
    expect(mentionQuery('mail@empresa', 12)).toBeNull()
  })
})

describe('parseo', () => {
  it('reconoce negrita, cursiva, código, links y menciones', () => {
    expect(parseInline('**Ojo** *ya* `x=1` @Juan Pérez https://a.com', people)).toEqual([
      { type: 'bold', children: [{ type: 'text', value: 'Ojo' }] },
      { type: 'text', value: ' ' },
      { type: 'italic', children: [{ type: 'text', value: 'ya' }] },
      { type: 'text', value: ' ' },
      { type: 'code', value: 'x=1' },
      { type: 'text', value: ' ' },
      { type: 'mention', name: 'Juan Pérez', id: 'j' },
      { type: 'text', value: ' ' },
      { type: 'link', label: 'https://a.com', url: 'https://a.com' },
    ])
  })

  it('arma listas, párrafos y bloques de código', () => {
    const blocks = parseBlocks('Temas:\n- uno\n- dos\n\n1. primero\n2. segundo\n```\ncodigo\n```')
    expect(blocks.map((block) => block.type)).toEqual(['paragraph', 'list', 'list', 'code'])
    expect(blocks[2]).toMatchObject({ ordered: true })
  })

  it('genera texto plano para notificaciones', () => {
    expect(plainText(`**Hola** @Juan\n- uno\n![img](${STORAGE_PREFIX}x.png)`)).toBe('Hola @Juan uno')
  })
})

describe('herramientas de texto', () => {
  it('envuelve la selección en negrita', () => {
    expect(wrapSelection({ value: 'hola mundo', start: 5, end: 10 }, '**', 'texto')).toEqual({ value: 'hola **mundo**', start: 7, end: 12 })
  })

  it('convierte líneas en lista numerada y la quita', () => {
    const listed = toggleList({ value: 'a\nb', start: 0, end: 3 }, true)
    expect(listed.value).toBe('1. a\n2. b')
    expect(toggleList({ value: listed.value, start: 0, end: listed.value.length }, true).value).toBe('a\nb')
  })

  it('usa bloque de código para varias líneas', () => {
    expect(toggleCode({ value: 'a\nb', start: 0, end: 3 }).value).toBe('```\na\nb\n```\n')
  })
})
