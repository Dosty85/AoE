import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { frameAt, Manifest, unitFrame } from '../client/src/render/sprites'
import { decorFor, treeFor } from '../client/src/render/scatter'

const dir = resolve(__dirname, '../client/public/sprites')
const manifest: Manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'))
const frames = Object.assign({}, ...Object.values(manifest.atlases).map((a) => a.frames)) as Record<string, number[]>
const height = (name: string) => {
  const a = Object.values(manifest.atlases).find((x) => name in x.frames)!
  return a.frames[name][5] / a.resolution
}

describe('sada spritů', () => {
  it('má každou jednotku ve všech animacích, směrech a barvách', () => {
    for (const [kind, anims] of Object.entries(manifest.units))
      for (const team of [0, 1])
        for (const [anim, { frames: n }] of Object.entries(anims))
          for (let d = 0; d < 8; d++)
            for (let f = 0; f < n; f++) expect(frames, unitFrame(kind, team, anim, d, f)).toHaveProperty(unitFrame(kind, team, anim, d, f))
  })

  it('má budovy, staveniště, trosky a zdroje', () => {
    for (const k of ['townCenter', 'house', 'barracks']) for (const t of [0, 1]) expect(frames).toHaveProperty(`${k}_${t}`)
    for (const k of ['site_0', 'site_1', 'rubble_0', 'rubble_1', 'stump_0', 'gold_0', 'berry_0']) expect(frames).toHaveProperty(k)
    for (let i = 0; i < 400; i++) {
      expect(frames).toHaveProperty(treeFor(i, i * 7))
      const d = decorFor(i, i * 3)
      if (d) expect(frames).toHaveProperty(d.name)
    }
  })

  it('drží měřítko: člověk se vejde pod okap domu, Town Center je nejvyšší', () => {
    const man = height(unitFrame('villager', 0, 'idle', 0, 0))
    expect(man).toBeGreaterThan(50)
    expect(man).toBeLessThan(85)
    expect(height('house_0')).toBeGreaterThan(man * 1.4)
    expect(height('barracks_0')).toBeGreaterThan(height('house_0'))
    expect(height('townCenter_0')).toBeGreaterThan(height('barracks_0'))
  })

  it('stáhne se rychle: dohromady do 12 MB', () => {
    const files = [...Object.values(manifest.atlases).map((a) => a.file), ...Object.values(manifest.grounds)]
    expect(files.reduce((n, f) => n + statSync(resolve(dir, f)).size, 0)).toBeLessThan(12e6)
  })
})

describe('výběr snímku', () => {
  it('opakovaná animace běží dokola, jednorázová zůstane na konci', () => {
    expect([0, 0.25, 0.5, 1].map((t) => frameAt(t, 4, 1, false))).toEqual([0, 1, 2, 0])
    expect([0, 0.9, 5].map((t) => frameAt(t, 4, 1, true))).toEqual([0, 3, 3])
  })
})
