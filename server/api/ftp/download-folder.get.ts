import { ZipArchive } from 'archiver'
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { withConnection, encodePath, decodeName } from '../../utils/ftp'

async function appendDir(
  archive: ZipArchive,
  localDir: string,
  zipBase: string,
  decode: (name: string) => string,
) {
  const entries = await readdir(localDir, { withFileTypes: true })
  for (const entry of entries) {
    const localPath = join(localDir, entry.name)
    const zipName = `${zipBase}/${decode(entry.name)}`
    if (entry.isDirectory()) {
      archive.append('', { name: `${zipName}/` })
      await appendDir(archive, localPath, zipName, decode)
    } else {
      archive.file(localPath, { name: zipName })
    }
  }
}

async function zipFolder(
  localDir: string,
  zipPath: string,
  rootName: string,
  decode: (name: string) => string,
) {
  const output = createWriteStream(zipPath)
  const archive = new ZipArchive({ zlib: { level: 6 } })
  const done = new Promise<void>((resolve, reject) => {
    output.on('close', () => resolve())
    output.on('error', reject)
    archive.on('error', reject)
    archive.on('warning', (err) => {
      if ((err as any)?.code !== 'ENOENT') reject(err)
    })
  })

  archive.pipe(output)
  archive.append('', { name: `${rootName}/` })
  await appendDir(archive, localDir, rootName, decode)
  await archive.finalize()
  await done
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const id = String(query.id || '')
  const remotePath = String(query.path || '').replace(/\/+$/, '')
  if (!id || !remotePath) {
    throw createError({ statusCode: 400, statusMessage: 'id and path are required' })
  }

  const name = remotePath.split('/').pop() || 'folder'
  const workDir = await mkdtemp(join(tmpdir(), 'ftp-folder-'))
  const localDir = join(workDir, 'files')
  const zipPath = join(workDir, 'download.zip')
  const cleanup = () => { rm(workDir, { recursive: true, force: true }).catch(() => {}) }

  try {
    const encoding = await withConnection(id, async (conn) => {
      await mkdir(localDir, { recursive: true })
      await conn.client.downloadToDir(localDir, encodePath(remotePath, conn.encoding))
      return conn.encoding
    })
    await zipFolder(localDir, zipPath, name, (entry) => decodeName(entry, encoding))
  } catch (err: any) {
    cleanup()
    throw createError({ statusCode: 502, statusMessage: err?.message || 'download failed' })
  }

  let size: number
  try {
    size = (await stat(zipPath)).size
  } catch (err: any) {
    cleanup()
    throw createError({ statusCode: 502, statusMessage: err?.message || 'archive failed' })
  }

  const filename = `${name}.zip`
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '_')
  setHeader(event, 'Content-Type', 'application/zip')
  setHeader(event, 'Content-Length', size)
  setHeader(
    event,
    'Content-Disposition',
    `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  )

  event.node.res.on('close', cleanup)
  return sendStream(event, createReadStream(zipPath))
})
