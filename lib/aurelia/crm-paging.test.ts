import { describe, expect, it } from 'vitest'
import { CRM_PAGE_SIZE, fetchById } from './crm-paging'

const table = Array.from({ length: CRM_PAGE_SIZE * 2 + 5 }, (_, index) => ({ id: String(index).padStart(6, '0') }))

function fakePage(calls: Array<string | null>) {
  return async (afterId: string | null) => {
    calls.push(afterId)
    const start = afterId === null ? 0 : table.findIndex((row) => row.id === afterId) + 1
    return { data: table.slice(start, start + CRM_PAGE_SIZE), error: null }
  }
}

describe('fetchById', () => {
  it('walks the table by the last id instead of an offset', async () => {
    const calls: Array<string | null> = []
    const result = await fetchById(fakePage(calls), 100_000)
    expect(result.rows).toHaveLength(table.length)
    expect(result.truncated).toBe(false)
    expect(calls).toEqual([null, table[CRM_PAGE_SIZE - 1].id, table[CRM_PAGE_SIZE * 2 - 1].id])
  })

  it('stops at the row cap and reports truncation', async () => {
    const result = await fetchById(fakePage([]), CRM_PAGE_SIZE)
    expect(result.rows).toHaveLength(CRM_PAGE_SIZE)
    expect(result.truncated).toBe(true)
  })

  it('surfaces query errors', async () => {
    await expect(fetchById(async () => ({ data: null, error: { message: 'timeout' } }), 10)).rejects.toThrow('timeout')
  })
})
