import { readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Older builds staged downloads/uploads under these prefixes in the OS temp
// directory. Nothing writes them anymore, so any that survive are leftovers
// from a crash or an interrupted transfer.
const STALE_PREFIXES = ['ftp-download-', 'ftp-upload-', 'ftp-folder-']
const STALE_AFTER_MS = 60 * 60 * 1000

async function cleanupStaleTempFiles() {
  const dir = tmpdir()
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return
  }

  const now = Date.now()
  await Promise.all(
    names.map(async (name) => {
      if (!STALE_PREFIXES.some(prefix => name.startsWith(prefix))) return
      const target = join(dir, name)
      try {
        const info = await stat(target)
        if (now - info.mtimeMs < STALE_AFTER_MS) return
        await rm(target, { recursive: true, force: true })
      } catch {
        // A file may disappear between readdir and stat/rm; nothing to do.
      }
    }),
  )
}

export default defineNitroPlugin(() => {
  void cleanupStaleTempFiles()
})
