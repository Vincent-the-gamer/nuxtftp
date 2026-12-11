import { withConnection, searchFiles } from '../../utils/ftp'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const id = String(query.id || '')
  const keyword = String(query.q || '').trim()
  const path = query.path ? String(query.path) : undefined
  if (!id) throw createError({ statusCode: 400, statusMessage: 'id is required' })
  if (keyword.length > 200)
    throw createError({ statusCode: 400, statusMessage: 'query is too long' })

  if (!keyword) {
    return {
      query: '',
      path: path || null,
      results: [],
      truncated: false,
      timedOut: false,
      scannedDirs: 0,
    }
  }

  try {
    return await withConnection(id, conn =>
      searchFiles(conn, path || conn.cwd || '/', keyword),
    )
  } catch (err: any) {
    throw createError({
      statusCode: 502,
      statusMessage: err?.message || 'search failed',
    })
  }
})
