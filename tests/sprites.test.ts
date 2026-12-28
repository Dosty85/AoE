import { readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Biome } from '../shared/src/match'
import { atlasesFor, frameAt, Manifest, teamFrame } from '../client/src/render/frames'
import { BIOMES, decorFor, decorKinds, resourceSprite, treeKinds } from '../client/src/render/scatter'
import { emptyGame, newMatch, putResource } from './helpers'

const dir = resolve(__dirname, '../client/public/sprites')
const manifest: Manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'))
const framesIn = (biome: Biome): Record<string, number[]> => Object.assign({}, ...atlasesFor(manifest, biome).map((a) => a.frames))
const height = (name: string, biome: Biome = 'temperate') => {
  const a = atlasesFor(manifest, biome).find((x) => name in x.frames)!
  return a.frames[name][5] / a.resolution
}
const size = (files: string[]) => files.reduce((n, f) => n + statSync(resolve(dir, f)).size, 0)

describe('sada spritů', () => {
  it('má každou jednotku ve všech animacích a směrech, v klíčové barvě hráče', () => {
    for (const [kind, anims] of Object.entries(manifest.units)) {
      const atlases = Object.values(manifest.atlases).filter((a) => a.job === kind)
      expect(atlases.every((a) => a.team)).toBe(true)
      const frames = Object.assign({}, ...atlases.map((a) => a.frames))
      for (const [anim, { frames: n }] of Object.entries(anims))
        for (let d = 0; d < 8; d++) for (let f = 0; f < n; f++) expect(frames).toHaveProperty(`${kind}_${anim}_${d}_${f}`)
    }
  })

  it('má budovy, staveniště a trosky', () => {
    const frames = framesIn('temperate')
    for (const k of ['townCenter', 'house', 'barracks', 'site_0', 'site_1', 'rubble_0', 'rubble_1']) expect(frames).toHaveProperty(k)
  })

  it.each(BIOMES)('má v krajině %s všechno, co z ní scatter vybírá', (biome) => {
    const frames = framesIn(biome)
    const names = [...treeKinds(biome), ...decorKinds(biome)]
    for (const [kind, n] of names) for (let i = 0; i < n; i++) expect(frames).toHaveProperty(`${kind}_${i}`)
    for (const k of ['gold', 'stone', 'berry']) for (let i = 0; i < 3; i++) expect(frames).toHaveProperty(`${k}_${i}`)
    for (const k of ['stump_0', 'stump_1']) expect(frames).toHaveProperty(k)
    for (const g of ['grass', 'meadow', 'forest', 'dirt', 'sand']) expect(manifest.grounds[biome]).toHaveProperty(g)
  })

  it('drží měřítko: člověk se vejde pod okap domu, Town Center je nejvyšší', () => {
    const man = height('villager_idle_0_0')
    expect(man).toBeGreaterThan(50)
    expect(man).toBeLessThan(85)
    expect(height('house')).toBeGreaterThan(man * 1.4)
    expect(height('barracks')).toBeGreaterThan(height('house'))
    expect(height('townCenter')).toBeGreaterThan(height('barracks'))
  })

  it('stromy jsou vyšší než člověk a okrasa po pás, aby nezakrývala jednotky', () => {
    const man = height('villager_idle_0_0')
    for (const biome of BIOMES) {
      for (const [kind, n] of treeKinds(biome)) for (let i = 0; i < n; i++) expect(height(`${kind}_${i}`, biome), `${biome} ${kind}`).toBeGreaterThan(man * 1.3)
      for (const [kind, n] of decorKinds(biome)) for (let i = 0; i < n; i++) expect(height(`${kind}_${i}`, biome), `${biome} ${kind}`).toBeLessThan(man * 0.95)
    }
  })

  it('stáhne se rychle: celá sada do 14 MB, jeden zápas do 8 MB', () => {
    const grounds = (b: Biome) => Object.values(manifest.grounds[b])
    const all = new Set([...Object.values(manifest.atlases).map((a) => a.file), ...BIOMES.flatMap(grounds)])
    expect(size([...all])).toBeLessThan(14e6)
    for (const b of BIOMES) expect(size([...atlasesFor(manifest, b).map((a) => a.file), ...grounds(b)])).toBeLessThan(8e6)
  })
})

describe('jméno snímku s barvou hráče', () => {
  it('oddělí hráče od snímku v atlasu', () => {
    expect(teamFrame('soldier_2_walk_3_4')).toEqual({ frame: 'soldier_walk_3_4', player: 2 })
    expect(teamFrame('townCenter_0')).toEqual({ frame: 'townCenter', player: 0 })
    expect(teamFrame('soldier')).toBeNull()
  })
})

describe('výběr snímku', () => {
  it('opakovaná animace běží dokola, jednorázová zůstane na konci', () => {
    expect([0, 0.25, 0.5, 1].map((t) => frameAt(t, 4, 1, false))).toEqual([0, 1, 2, 0])
    expect([0, 0.9, 5].map((t) => frameAt(t, 4, 1, true))).toEqual([0, 3, 3])
  })
})

describe('rozmístění přírody', () => {
  const forest = () => {
    const { map } = emptyGame(40)
    for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) putResource(map, x, y, 'wood')
    return map
  }
  const all = (map: ReturnType<typeof forest>, keep: (x: number, y: number) => boolean) => {
    let [tiles, pieces] = [0, 0]
    const names = new Set<string>()
    for (let y = 0; y < map.size; y++)
      for (let x = 0; x < map.size; x++) {
        if (!keep(x, y)) continue
        tiles++
        for (const d of decorFor(map, x, y)) {
          pieces++
          names.add(d.name.replace(/_\d+$/, ''))
        }
      }
    return { density: pieces / tiles, names }
  }

  it('stejná mapa vypadá vždy stejně', () => {
    const { map } = newMatch()
    for (let i = 0; i < map.size; i++) {
      expect(decorFor(map, i, 20)).toEqual(decorFor(map, i, 20))
      if (map.tiles[20 * map.size + i].resource) expect(resourceSprite(map, i, 20)).toEqual(resourceSprite(map, i, 20))
    }
  })

  it('les je z více druhů a uvnitř tmavší než na kraji', () => {
    const map = forest()
    const kinds = new Set<string>()
    for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) kinds.add(resourceSprite(map, x, y).name.replace(/_\d+$/, ''))
    expect(kinds.size).toBeGreaterThanOrEqual(3)
    expect(resourceSprite(map, 20, 20).tint & 0xff).toBeLessThan(resourceSprite(map, 10, 10).tint & 0xff)
  })

  it('u lesa roste víc než na pláni', () => {
    const map = forest()
    const edge = all(map, (x, y) => !map.tiles[y * 40 + x].resource && x >= 9 && x <= 30 && y >= 9 && y <= 30)
    const open = all(map, (x, y) => x < 8 || y < 8 || x > 32 || y > 32)
    expect(edge.density).toBeGreaterThan(open.density * 1.5)
  })

  it('rákos a lekníny jen u břehu, na hloubce nic', () => {
    const { map } = emptyGame(30)
    for (let y = 8; y < 24; y++) for (let x = 8; x < 24; x++) map.tiles[y * 30 + x].terrain = 'water'
    expect(all(map, (x, y) => x > 9 && x < 22 && y > 9 && y < 22).density).toBe(0)
    expect(all(map, (x, y) => x >= 7 && x <= 24 && y >= 7 && y <= 24).names).toContain('reeds')
    expect(all(map, (x, y) => x < 6 || y < 6 || x > 25 || y > 25).names).not.toContain('reeds')
  })

  it('brod zůstane volný, aby bylo vidět, že se tudy dá projít', () => {
    const { map } = emptyGame(20)
    for (const t of map.tiles) t.terrain = 'shallow'
    expect(all(map, () => true).density).toBeLessThan(0.1)
  })

  it('na dlaždici se zlatem, kamenem a keřem nic navíc neroste', () => {
    const { map } = emptyGame(20)
    for (let i = 0; i < 20; i++) putResource(map, i, 5, (['gold', 'stone', 'food'] as const)[i % 3])
    for (let i = 0; i < 20; i++) expect(decorFor(map, i, 5)).toEqual([])
    expect(resourceSprite(map, 1, 5).name).toMatch(/^stone_/)
  })
})
