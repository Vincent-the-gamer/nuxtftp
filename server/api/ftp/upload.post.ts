import { Readable } from 'node:stream'
import { withConnection, encodePath } from '../../utils/ftp'

export default defineEventHandler(async (event) => {
  const parts = await readMultipartFormData(event)
  if (!parts) throw createError({ statusCode: 400, statusMessage: 'multipart required' })
  const idPart = parts.find(p => p.name === 'id')
  const pathPart = parts.find(p => p.name === 'path')
  const filePart = parts.find(p => p.name === 'file')
  const id = idPart ? idPart.data.toString() : ''
  const remoteDir = pathPart ? pathPart.data.toString() : ''
  if (!id || !filePart || !filePart.filename) {
    throw createError({ statusCode: 400, statusMessage: 'id and file are required' })
  }
  const filename = filePart.filename

  try {
    const remotePath = await withConnection(id, async (conn) => {
      const rp = encodePath(
        remoteDir
          ? `${remoteDir.replace(/\/$/, '')}/${filename}`
          : filename,
        conn.encoding
      )
      // The multipart body is already buffered in memory, so hand it to FTP
      // directly instead of spooling it through a temporary file.
      await conn.client.uploadFrom(Readable.from([filePart.data], { objectMode: false }), rp)
      return rp
    })
    return { ok: true, name: filename, path: remotePath }
  } catch (err: any) {
    throw createError({ statusCode: 502, statusMessage: err?.message || 'upload failed' })
  }
})
