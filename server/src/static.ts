import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { brotliCompress, constants, gzip } from 'node:zlib'
import type { IncomingMessage, ServerResponse } from 'node:http'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.map': 'application/json',
}
const COMPRESSED = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.map'])
const FOREVER = 'public, max-age=31536000, immutable'

type Encoding = 'br' | 'gzip' | null

interface Entry {
  stamp: string // čas a velikost souboru, podle nich se pozná nová verze
  etag: string
  body: Buffer
  packed: Map<Encoding, Promise<Buffer>>
}

const pack: Record<'br' | 'gzip', (b: Buffer) => Promise<Buffer>> = {
  br: (b) => promisify(brotliCompress)(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }),
  gzip: (b) => promisify(gzip)(b, { level: 9 }),
}

/** Vite dává otisk do názvu, sprity ho mají v dotazu. Obojí se pod stejnou adresou nikdy nezmění. */
function cachePolicy(path: string, query: string): string {
  return path.startsWith('/assets/') || /(^|&)v=[^&]/.test(query) ? FOREVER : 'no-cache'
}

function encodingFor(req: IncomingMessage, ext: string): Encoding {
  if (!COMPRESSED.has(ext)) return null
  const accepts = String(req.headers['accept-encoding'] ?? '')
  return /\bbr\b/.test(accepts) ? 'br' : /\bgzip\b/.test(accepts) ? 'gzip' : null
}

/** Která část souboru se chce: null = celý, 'mimo' = za koncem. Víc částí najednou se nepodporuje, pošle se celý. */
function rangeOf(header: string | undefined, size: number): { start: number; end: number } | null | 'mimo' {
  const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? []
  if (!from && !to) return null
  const start = from ? Number(from) : Math.max(0, size - Number(to))
  const end = from && to ? Math.min(Number(to), size - 1) : size - 1
  return start > end ? 'mimo' : { start, end }
}

/** Skladby mají desítky MB: čtou se z disku po kouskách, v paměti se nedrží. Safari bez částí zvuk nepřehraje. */
async function sendMusic(req: IncomingMessage, res: ServerResponse, file: string, cacheControl: string): Promise<void> {
  const info = await stat(file).catch(() => null)
  if (!info?.isFile()) {
    res.writeHead(404, { 'Cache-Control': 'no-cache' }).end('Not found')
    return
  }
  const { size, mtimeMs } = info
  const etag = `"${size}-${Math.round(mtimeMs)}"`
  const headers: Record<string, string | number> = { 'Cache-Control': cacheControl, ETag: etag, 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' }
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers).end()
    return
  }
  const changed = req.headers['if-range'] !== undefined && req.headers['if-range'] !== etag
  const range = changed ? null : rangeOf(req.headers.range, size)
  if (range === 'mimo') {
    res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end()
    return
  }
  const { start, end } = range ?? { start: 0, end: size - 1 }
  headers['Content-Type'] = MIME[extname(file).toLowerCase()] || 'application/octet-stream'
  headers['Content-Length'] = end - start + 1
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`
  res.writeHead(range ? 206 : 200, headers)
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  await pipeline(createReadStream(file, { start, end }), res).catch((err: NodeJS.ErrnoException) => {
    // přehrávač spojení běžně zavírá uprostřed
    if (err.code !== 'ERR_STREAM_PREMATURE_CLOSE') throw err
  })
}

/** Statický server pro Vite build. Adresa bez přípony vrátí index.html, chybějící soubor 404. */
export function createStaticHandler(dir: string) {
  const root = resolve(dir)
  const cache = new Map<string, Entry>() // kromě hudby má celý build pár MB

  async function load(file: string): Promise<Entry | null> {
    const info = await stat(file).catch(() => null)
    if (!info?.isFile()) return null
    const stamp = `${info.mtimeMs}-${info.size}`
    const known = cache.get(file)
    if (known?.stamp === stamp) return known
    const body = await readFile(file)
    const etag = `W/"${createHash('sha1').update(body).digest('base64url')}"`
    const entry = { stamp, etag, body, packed: new Map() }
    cache.set(file, entry)
    return entry
  }

  function encoded(entry: Entry, encoding: Encoding): Promise<Buffer> {
    if (!encoding) return Promise.resolve(entry.body)
    let done = entry.packed.get(encoding)
    if (!done) entry.packed.set(encoding, (done = pack[encoding](entry.body)))
    return done
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const [rawPath, query = ''] = (req.url || '/').split('?')
    let path = ''
    try {
      path = decodeURIComponent(rawPath)
    } catch {
      // zůstane prázdná, tedy vadná
    }
    if (!path || path.includes('\0')) {
      res.writeHead(400).end('Bad request')
      return
    }
    let file = resolve(root, '.' + path)
    // ochrana proti path traversal
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403).end('Forbidden')
      return
    }
    if (!extname(file) || file === root) file = resolve(root, 'index.html')
    try {
      if (file.startsWith(resolve(root, 'music') + sep)) return await sendMusic(req, res, file, cachePolicy(path, query))
      const entry = await load(file)
      if (!entry) {
        res.writeHead(404, { 'Cache-Control': 'no-cache' }).end('Not found')
        return
      }
      const ext = extname(file).toLowerCase()
      const headers: Record<string, string | number> = {
        'Cache-Control': ext === '.html' ? 'no-cache' : cachePolicy(path, query),
        ETag: entry.etag,
        'X-Content-Type-Options': 'nosniff',
      }
      if (COMPRESSED.has(ext)) headers.Vary = 'Accept-Encoding'
      const known = String(req.headers['if-none-match'] ?? '').split(',').map((t) => t.trim())
      if (known.includes(entry.etag)) {
        res.writeHead(304, headers).end()
        return
      }
      const encoding = encodingFor(req, ext)
      const body = await encoded(entry, encoding)
      if (encoding) headers['Content-Encoding'] = encoding
      headers['Content-Type'] = MIME[ext] || 'application/octet-stream'
      headers['Content-Length'] = body.length
      res.writeHead(200, headers).end(req.method === 'HEAD' ? undefined : body)
    } catch (err) {
      console.error(`[server] soubor ${file}:`, err)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  }
}
