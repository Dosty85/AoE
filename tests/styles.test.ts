import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const classes = (file: string): Set<string> => {
  const css = readFileSync(resolve(__dirname, '../client/src/ui', file), 'utf8')
  const selectors = css.replace(/\/\*[\s\S]*?\*\/|\{[^}]*\}/g, '')
  return new Set([...selectors.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]))
}

it('herní panely a místnost nemají stejně pojmenované styly, jinak si rozhodí vzhled', () => {
  const lobby = classes('style.css')
  expect(lobby.size).toBeGreaterThan(20)
  expect([...classes('hud.css')].filter((c) => lobby.has(c))).toEqual([])
})
