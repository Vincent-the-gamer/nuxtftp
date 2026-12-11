import { withConnection, encodePath } from '../../utils/ftp'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const id = String(body?.id || '')
  const path = String(body?.path || '').trim()
  if (!id || !path) throw createError({ statusCode: 400, statusMessage: 'id and path are required' })
  try {
    await withConnection(id, async (conn) => {
      const rp = encodePath(path, conn.encoding)
      // basic-ftp has no makeDir(); MKD creates a single directory at the given path
      await conn.client.send('MKD ' + (await conn.client.protectWhitespace(rp)))
    })
    return { ok: true }
  } catch (err: any) {
    throw createError({ statusCode: 502, statusMessage: err?.message || 'mkdir failed' })
  }
})
