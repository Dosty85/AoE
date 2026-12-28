import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname ?? new URL('.', import.meta.url).pathname, '..')

/** Otisk obsahu složky: změní se jen tehdy, když se změní některý soubor v ní. */
export function hashDir(dir) {
  const hash = createHash('sha1')
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.isDirectory()) walk(join(d, e.name))
      else hash.update(e.name).update(readFileSync(join(d, e.name)))
    }
  }
  walk(resolve(root, dir))
  return hash.digest('hex').slice(0, 10)
}

/** Klient i server musí mít stejnou složku shared, jinak by každý počítal jinou hru. */
export const protocolId = () => hashDir('shared/src')
export const spritesId = () => hashDir('client/public/sprites')
