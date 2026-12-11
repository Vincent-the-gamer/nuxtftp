import { Client } from 'basic-ftp'
import { randomUUID } from 'node:crypto'
import * as iconv from 'iconv-lite'

export type FtpEncoding = 'utf8' | 'gbk'

export interface FtpConnection {
  id: string
  client: Client
  host: string
  port: number
  user: string
  secure: boolean
  encoding: FtpEncoding
  cwd: string
  _password?: string
  _reconnecting?: Promise<void>
  _queue?: Promise<unknown>
}

const connections = new Map<string, FtpConnection>()

export function decodeName(name: string, encoding: FtpEncoding): string {
  if (encoding !== 'gbk') return name
  try {
    return iconv.decode(Buffer.from(name, 'latin1'), 'gbk')
  } catch {
    return name
  }
}

export function encodePath(path: string, encoding: FtpEncoding): string {
  if (encoding !== 'gbk') return path
  try {
    return iconv.encode(path, 'gbk').toString('latin1')
  } catch {
    return path
  }
}

export function createFtpConnection(opts: {
  host: string
  port: number
  user: string
  password: string
  secure: boolean
  encoding: FtpEncoding
}): FtpConnection {
  const client = new Client(30000)
  const conn: FtpConnection = {
    id: randomUUID(),
    client,
    host: opts.host,
    port: opts.port,
    user: opts.user,
    secure: opts.secure,
    encoding: opts.encoding || 'utf8',
    cwd: '/',
  }
  connections.set(conn.id, conn)
  conn._password = opts.password
  return conn
}

export async function getConnection(id: string): Promise<FtpConnection> {
  const conn = connections.get(id)
  if (!conn) throw new Error('Unknown or closed connection')
  if (!conn.client.closed) return conn

  // basic-ftp closes the client on any timeout or connection error; reconnecting
  // with access() is the only way to keep using the same connection id.
  if (!conn._reconnecting) {
    conn._reconnecting = reconnectConnection(conn).finally(() => {
      conn._reconnecting = undefined
    })
  }
  try {
    await conn._reconnecting
  } catch (err: any) {
    throw new Error(`Connection lost and reconnect failed: ${err?.message || 'unknown error'}`)
  }
  if (conn.client.closed) throw new Error('Connection closed')
  return conn
}

async function reconnectConnection(conn: FtpConnection) {
  if (typeof conn._password !== 'string') throw new Error('password unavailable')
  const previousCwd = conn.cwd
  await connectClient(conn, conn._password)
  if (previousCwd && previousCwd !== conn.cwd) {
    try {
      await conn.client.cd(encodePath(previousCwd, conn.encoding))
      conn.cwd = previousCwd
    } catch {}
  }
}

export function removeConnection(id: string) {
  const conn = connections.get(id)
  if (conn) {
    try { conn.client.close() } catch {}
    connections.delete(id)
  }
}

// basic-ftp only allows one task at a time per client. Serialize everything
// that touches a connection so concurrent UI requests queue up instead of
// failing with "another task is still running" and corrupting the session.
export async function withConnection<T>(
  id: string,
  fn: (conn: FtpConnection) => Promise<T>,
): Promise<T> {
  const conn = connections.get(id)
  if (!conn) throw new Error('Unknown or closed connection')

  const previous = conn._queue ?? Promise.resolve()
  const task = previous.catch(() => {}).then(async () => {
    const ready = await getConnection(id)
    return fn(ready)
  })
  conn._queue = task.catch(() => {})
  return task
}

export async function connectClient(conn: FtpConnection, password: string) {
  conn.client.ftp.encoding = conn.encoding === 'gbk' ? 'latin1' : 'utf8'
  await conn.client.access({
    host: conn.host,
    port: conn.port,
    user: conn.user,
    password,
    secure: conn.secure,
  })
  const rawCwd = await conn.client.pwd()
  conn.cwd = decodeName(rawCwd, conn.encoding)
}

export async function listDir(conn: FtpConnection, path?: string) {
  const target = path ? encodePath(path, conn.encoding) : undefined
  let rawItems
  try {
    rawItems = await conn.client.list(target)
  } catch (err) {
    // Leave the session in a known directory when listing fails.
    try { await conn.client.cd(encodePath(conn.cwd, conn.encoding)) } catch {}
    throw err
  }

  if (path) {
    // Enter the directory so relative probes (size/cd) work for its children.
    try {
      await conn.client.cd(target as string)
      conn.cwd = path
    } catch {
      // Listing succeeded but the directory could not be entered; keep the
      // previous working directory so subsequent operations stay consistent.
    }
  } else {
    try { conn.cwd = decodeName(await conn.client.pwd(), conn.encoding) } catch {}
  }

  const enriched: any[] = []
  for (const item of rawItems) {
    const rawName = item.name
    let type = 'other'
    let size = item.size ?? 0
    let modified = item.modifiedAt ? item.modifiedAt.toISOString() : null

    if (item.type === 2) type = 'dir'
    else if (item.type === 1) type = 'file'
    else {
      try {
        size = await conn.client.size(rawName)
        type = 'file'
      } catch {
        try {
          await conn.client.cd(rawName)
          type = 'dir'
          await conn.client.cdup()
        } catch {
          type = 'other'
        }
      }
    }

    if (type === 'file' && (!size || size === 0)) {
      try { size = await conn.client.size(rawName) } catch {}
    }

    if (!modified) {
      try {
        const d = await conn.client.lastMod(rawName)
        modified = d.toISOString()
      } catch {}
    }

    enriched.push({
      name: decodeName(rawName, conn.encoding),
      type,
      size: size ?? 0,
      modified,
      permissions: item.permissions?.permission ?? null,
      isSymlink: item.isSymlink ?? false,
    })
  }

  return { path: conn.cwd, items: enriched }
}

export interface SearchResult {
  name: string
  path: string
  type: 'dir' | 'file' | 'other'
  size: number
  modified: string | null
  isSymlink: boolean
}

export interface SearchOptions {
  maxResults?: number
  maxDirs?: number
  maxDepth?: number
  timeoutMs?: number
}

function joinFtpPath(base: string, name: string) {
  if (!base || base === '/') return '/' + name
  return base.replace(/\/+$/, '') + '/' + name
}

function matchesSearch(name: string, path: string, keyword: string) {
  if (name.toLowerCase().includes(keyword)) return true
  // A query containing a separator can match anywhere in the full path.
  return keyword.includes('/') && path.toLowerCase().includes(keyword)
}

// Walk the tree under `root` breadth-first-ish, listing each directory once.
// The walk is deliberately bounded: FTP has no server-side search, so an
// unbounded crawl can hold the (serialized) session for a very long time.
// Only MLSD/LIST metadata is used here — no per-entry SIZE/CD probes — which
// keeps large searches from turning into thousands of round trips.
export async function searchFiles(
  conn: FtpConnection,
  root: string,
  query: string,
  opts: SearchOptions = {},
) {
  const keyword = query.trim().toLowerCase()
  const maxResults = Math.min(opts.maxResults ?? 200, 1000)
  const maxDirs = Math.min(opts.maxDirs ?? 800, 5000)
  const maxDepth = Math.min(opts.maxDepth ?? 12, 50)
  const deadline = Date.now() + Math.min(opts.timeoutMs ?? 15000, 60000)

  const results: SearchResult[] = []
  const stack: Array<{ path: string; depth: number }> = [
    { path: root, depth: 0 },
  ]
  const visited = new Set<string>()
  let scannedDirs = 0
  let truncated = false
  let timedOut = false

  while (stack.length > 0) {
    if (results.length >= maxResults) {
      truncated = true
      break
    }
    if (scannedDirs >= maxDirs) {
      truncated = true
      break
    }
    if (Date.now() > deadline) {
      timedOut = true
      truncated = true
      break
    }

    const { path: dir, depth } = stack.pop()!
    if (visited.has(dir)) continue
    visited.add(dir)

    let entries
    try {
      entries = await conn.client.list(encodePath(dir, conn.encoding))
    } catch {
      // A directory we cannot read should not abort the whole search.
      continue
    }
    scannedDirs += 1

    const subdirs: Array<{ path: string; depth: number }> = []
    for (const entry of entries) {
      if (entry.name === '.' || entry.name === '..') continue

      const name = decodeName(entry.name, conn.encoding)
      const itemPath = joinFtpPath(dir, name)
      const type: SearchResult['type'] =
        entry.type === 2 ? 'dir' : entry.type === 1 ? 'file' : 'other'

      if (matchesSearch(name, itemPath, keyword)) {
        results.push({
          name,
          path: itemPath,
          type,
          size: entry.size ?? 0,
          modified: entry.modifiedAt ? entry.modifiedAt.toISOString() : null,
          isSymlink: entry.isSymbolicLink ?? false,
        })
        if (results.length >= maxResults) {
          truncated = true
          break
        }
      }

      // Do not follow symlinks: they can point at ancestors and loop forever.
      if (entry.type === 2 && !entry.isSymbolicLink && depth < maxDepth) {
        subdirs.push({ path: itemPath, depth: depth + 1 })
      }
    }

    // Depth-first, preserving the order the server returned.
    for (let i = subdirs.length - 1; i >= 0; i -= 1) stack.push(subdirs[i])
  }

  return {
    query: query.trim(),
    path: root,
    results,
    truncated,
    timedOut,
    scannedDirs,
    maxResults,
    maxDirs,
    maxDepth,
  }
}

export function toFileInfo(item: any, encoding: FtpEncoding) {
  return {
    name: decodeName(item.name, encoding),
    type: item.type === 2 ? 'dir' : item.type === 1 ? 'file' : 'other',
    size: item.size ?? 0,
    modified: item.modifiedAt ? item.modifiedAt.toISOString() : null,
    permissions: item.permissions?.permission ?? null,
    isSymlink: item.isSymlink ?? false,
  }
}
