import { Writable } from 'node:stream'
import type { ServerResponse } from 'node:http'
import { withConnection, encodePath } from '../../utils/ftp'

// Writes FTP data straight into the HTTP response. The limit keeps ranged
// reads exact without buffering the file locally.
function createResponseWriter(res: ServerResponse, limit?: number) {
  let written = 0
  return new Writable({
    write(chunk: Buffer, _encoding, callback) {
      let data = chunk
      if (limit !== undefined) {
        const remaining = limit - written
        if (remaining <= 0) {
          callback()
          return
        }
        if (data.length > remaining) data = data.subarray(0, remaining)
      }
      if (data.length === 0) {
        callback()
        return
      }
      written += data.length
      res.write(data, callback)
    },
  })
}

function parseRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return 'invalid' as const
  if (!rawStart) {
    const suffix = Number(rawEnd)
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid' as const
    return { start: Math.max(size - suffix, 0), end: size - 1 }
  }
  const start = Number(rawStart)
  const end = rawEnd ? Number(rawEnd) : size - 1
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
    return 'invalid' as const
  }
  return { start, end: Math.min(end, size - 1) }
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const id = String(query.id || '')
  const remotePath = String(query.path || '')
  if (!id || !remotePath) throw createError({ statusCode: 400, statusMessage: 'id and path are required' })

  const name = remotePath.split('/').pop() || 'download'
  const res = event.node.res

  try {
    return await withConnection(id, async (conn) => {
      const remote = encodePath(remotePath, conn.encoding)
      let size: number | null = null
      try {
        size = await conn.client.size(remote)
      } catch {
        size = null
      }

      const asciiFallback = name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '_')
      setHeader(event, 'Accept-Ranges', 'bytes')
      setHeader(event, 'Content-Type', 'application/octet-stream')
      setHeader(
        event,
        'Content-Disposition',
        `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      )

      let start = 0
      let end = size !== null ? size - 1 : undefined
      let partial = false

      const range = getHeader(event, 'range')
      if (range && size !== null) {
        const parsed = parseRange(String(range), size)
        if (parsed === 'invalid') {
          setResponseStatus(event, 416)
          setHeader(event, 'Content-Range', `bytes */${size}`)
          return null
        }
        if (parsed) {
          start = parsed.start
          end = parsed.end
          partial = true
        }
      }

      if (partial && end !== undefined) {
        setResponseStatus(event, 206)
        setHeader(event, 'Content-Range', `bytes ${start}-${end}/${size}`)
        setHeader(event, 'Content-Length', end - start + 1)
      } else if (size !== null) {
        setHeader(event, 'Content-Length', size)
      }

      if (size === 0) {
        res.end()
        return
      }

      // Stream the remote file directly into the response. No temporary file is
      // written on the server at any point.
      const limit = partial && end !== undefined ? end - start + 1 : undefined
      await conn.client.downloadTo(createResponseWriter(res, limit), remote, start)
      res.end()
    })
  } catch (err: any) {
    if (!res.headersSent) {
      event.node.res.removeHeader('Content-Disposition')
      event.node.res.removeHeader('Content-Length')
      event.node.res.removeHeader('Content-Range')
      event.node.res.removeHeader('Accept-Ranges')
      throw createError({ statusCode: 502, statusMessage: err?.message || 'download failed' })
    }
    res.destroy()
  }
})
