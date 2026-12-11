import { withConnection, listDir } from '../../utils/ftp'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const id = String(query.id || '')
  const path = query.path ? String(query.path) : undefined
  if (!id) throw createError({ statusCode: 400, statusMessage: 'id is required' })
  try {
    const { path: cwd, items } = await withConnection(id, conn => listDir(conn, path))
    return {
      path: cwd,
      items,
    }
  } catch (err: any) {
    throw createError({ statusCode: 502, statusMessage: err?.message || 'list failed' })
  }
})
