import { ZipArchive } from 'archiver'
import { PassThrough } from 'node:stream'
import { withConnection, encodePath, decodeName, resolveUnknownTypes, type FtpConnection } from '../../utils/ftp'

interface AbortState {
  current: PassThrough | null
}

function isSafeEntryName(name: string) {
  return !!name && name !== '.' && name !== '..' && !/[/\\:]/.test(name)
}

function joinRemote(dir: string, name: string) {
  return dir.endsWith('/') ? `${dir}${name}` : `${dir}/${name}`
}

// Walk the remote tree and stream each file into the archive as it arrives.
// Files are never staged on disk; only one file is in flight at a time.
async function appendDir(
  archive: ZipArchive,
  conn: FtpConnection,
  remoteDir: string,
  zipBase: string,
  state: AbortState,
) {
  const entries = await conn.client.list(encodePath(remoteDir, conn.encoding))
  // LIST-only servers do not expose the entry type; without probing, unknown
  // entries would be skipped and the archive would silently lose files.
  await resolveUnknownTypes(conn, remoteDir, entries, { maxProbes: 5000 })
  for (const entry of entries) {
    const name = decodeName(entry.name, conn.encoding)
    if (!isSafeEntryName(name)) continue

    const childRemote = joinRemote(remoteDir, name)
    const zipName = `${zipBase}/${name}`

    if (entry.isDirectory) {
      archive.append('', { name: `${zipName}/` })
      await appendDir(archive, conn, childRemote, zipName, state)
    } else if (entry.isFile) {
      const stream = new PassThrough()
      archive.append(stream, { name: zipName })
      state.current = stream
      await conn.client.downloadTo(stream, encodePath(childRemote, conn.encoding))
      state.current = null
    }
  }
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const id = String(query.id || '')
  const remotePath = String(query.path || '').replace(/\/+$/, '')
  if (!id || !remotePath) {
    throw createError({ statusCode: 400, statusMessage: 'id and path are required' })
  }

  const res = event.node.res
  if (res.destroyed) return

  const name = remotePath.split('/').pop() || 'folder'
  const archive = new ZipArchive({ zlib: { level: 6 } })
  const state: AbortState = { current: null }
  let archiveError: Error | null = null

  archive.on('error', (err) => {
    archiveError = err
  })
  archive.on('warning', (err) => {
    if ((err as any)?.code !== 'ENOENT') archiveError = err
  })

  // The client going away must stop the FTP transfer and the archive, otherwise
  // the transfer would keep running with nowhere to write.
  const onClose = () => {
    if (res.writableEnded) return
    state.current?.destroy(new Error('client disconnected'))
    archive.abort()
  }
  res.once('close', onClose)

  const filename = `${name}.zip`
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '_')
  setHeader(event, 'Content-Type', 'application/zip')
  setHeader(
    event,
    'Content-Disposition',
    `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  )

  archive.pipe(res)

  try {
    await withConnection(id, async (conn) => {
      archive.append('', { name: `${name}/` })
      await appendDir(archive, conn, remotePath, name, state)
      await archive.finalize()
    })
    if (archiveError) throw archiveError
  } catch (err: any) {
    state.current?.destroy()
    archive.unpipe(res)
    archive.abort()
    if (!res.headersSent && !res.writableEnded) {
      event.node.res.removeHeader('Content-Disposition')
      throw createError({ statusCode: 502, statusMessage: err?.message || 'download failed' })
    }
    res.destroy()
  } finally {
    res.removeListener('close', onClose)
  }
})
