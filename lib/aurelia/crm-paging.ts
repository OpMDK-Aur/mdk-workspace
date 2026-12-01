export const CRM_PAGE_SIZE = 1000

type PageResult = { data: unknown[] | null; error: { message: string } | null }

/**
 * Recorre una tabla ordenada por `id` pidiendo cada página con `id > último`,
 * sin OFFSET: cada página cuesta lo mismo aunque la tabla crezca. La consulta
 * que arma `page` tiene que ordenar por id ascendente y limitar a CRM_PAGE_SIZE.
 */
export async function fetchById<T extends Record<string, unknown>>(page: (afterId: string | null) => PromiseLike<PageResult>, max: number) {
  const rows: T[] = []
  let afterId: string | null = null
  while (rows.length < max) {
    const { data, error } = await page(afterId)
    if (error) throw new Error(error.message)
    const batch = (data ?? []) as T[]
    rows.push(...batch)
    if (batch.length < CRM_PAGE_SIZE) return { rows, truncated: false }
    afterId = String(batch[batch.length - 1].id)
  }
  return { rows, truncated: true }
}
