import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const classes = (file: string): Set<string> => {
  const css = readFileSync(resolve(__dirname, '../client/src/ui', file), 'utf8')
  const selectors = css.replace(/\/\*[\s\S]*?\*\/|\{[^}]*\}/g, '')
  return new Set([...selectors.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1]))
}

it('panely nemají stejně pojmenované styly, jinak si rozhodí vzhled', () => {
  const files = readdirSync(resolve(__dirname, '../client/src/ui')).filter((f) => f.endsWith('.css'))
  expect(classes('style.css').size).toBeGreaterThan(20)
  expect(files.length).toBeGreaterThan(2)
  // na .panel a .btn z menu smí navázat i ostatní okna
  const shared = ['panel', 'btn', 'field', 'primary', 'small']
  const all = files.flatMap((f) => [...classes(f)].filter((c) => !shared.includes(c)))
  expect(all.filter((c, i) => all.indexOf(c) !== i)).toEqual([])
})
