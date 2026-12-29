import { createHash } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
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

/** Statický server pro Vite build. Adresa bez přípony vrátí index.html, chybějící soubor 404. */
export function createStaticHandler(dir: string) {
  const root = resolve(dir)
  const cache = new Map<string, Entry>() // celý build má pár MB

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
