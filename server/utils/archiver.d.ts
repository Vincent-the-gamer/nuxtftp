// archiver v8 ships as ESM without bundled type declarations.
declare module 'archiver' {
  import type { Readable, Writable } from 'node:stream'

  export interface ZipArchiveOptions {
    zlib?: { level?: number }
  }

  export interface EntryData {
    name: string
    date?: Date
  }

  export class Archiver {
    pipe<T extends Writable>(destination: T): T
    unpipe(destination?: Writable): this
    abort(): this
    append(input: string | Buffer | Readable, data: EntryData): this
    file(filepath: string, data: EntryData): this
    directory(dirpath: string, destpath?: string | false): this
    finalize(): Promise<void>
    on(event: 'error', listener: (err: Error) => void): this
    on(event: 'warning', listener: (err: Error) => void): this
    pointer(): number
  }

  export class ZipArchive extends Archiver {
    constructor(options?: ZipArchiveOptions)
  }

  export class TarArchive extends Archiver {
    constructor(options?: Record<string, unknown>)
  }

  export class JsonArchive extends Archiver {
    constructor(options?: Record<string, unknown>)
  }
}
