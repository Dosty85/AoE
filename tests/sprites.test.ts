import { readdirSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Biome, NatureLevel } from '../shared/src/match'
import { CIVS } from '../shared/src/civs'
import { baseFace, coreAtlases, frameAt, Manifest, NEXT_UNITS, teamFrame, unitAtlases } from '../client/src/render/frames'
import { SIGHT_KINDS } from '../client/src/game/sights'
import { BIOMES, decorFor, decorKinds, resourceSprite, treeKinds } from '../client/src/render/scatter'
import { buildingsOf, frameName, framesOf } from '../tools/art/buildings/index.js'
import { PROJECTILES, SIGHTS, UNITS } from '../tools/art/units/index.js'
import { altarLook } from '../client/src/render/looks'
import { GODS, HORSE, LAIR, WHALE } from '../shared/src/data/nature'
import { emptyGame, newMatch, putResource } from './helpers'

const dir = resolve(__dirname, '../client/public/sprites')
const manifest: Manifest = JSON.parse(readFileSync(resolve(dir, 'manifest.json'), 'utf8'))
const civs = Object.keys(CIVS)
const core = (biome: Biome, players: string[] = ['britons']) => coreAtlases(manifest, { biome, civs: players })
const framesIn = (biome: Biome, players?: string[]): Record<string, number[]> => Object.assign({}, ...core(biome, players).map((a) => a.frames))
const height = (name: string, biome: Biome = 'temperate') => {
  const a = core(biome).find((x) => name in x.frames)!
  return a.frames[name][5] / a.resolution
}
const MODELS = { ...UNITS, ...SIGHTS }
const size = (files: string[]) => files.reduce((n, f) => n + statSync(resolve(dir, f)).size, 0)

describe('sada spritů', () => {
  it('má každou jednotku ve všech animacích a směrech, v klíčové barvě hráče', () => {
    for (const [kind, anims] of Object.entries(manifest.units)) {
      const atlases = Object.values(manifest.atlases).filter((a) => a.job === kind)
      expect(atlases.every((a) => a.team)).toBe(true)
      const frames = Object.assign({}, ...atlases.map((a) => a.frames))
      for (const [anim, { frames: n }] of Object.entries(anims))
        for (const d of MODELS[kind].anims[anim].faces ?? MODELS[kind].faces ?? [0, 1, 2, 3, 4, 5, 6, 7]) for (let f = 0; f < n; f++) expect(frames).toHaveProperty(`${kind}_${anim}_${d}_${f}`)
    }
  })

  it('trojský kůň je vyfocený jen z té strany, ze které stojí', () => {
    expect(UNITS.trojanHorse.faces).toEqual([HORSE.face])
    expect(baseFace('trojanHorse')).toBe(HORSE.face) // jinak by na něj nešlo kliknout
    expect(UNITS.whale.faces).toEqual([WHALE.face])
    expect(baseFace('whale')).toBe(WHALE.face)
    expect(Object.keys(manifest.atlases.trojanHorse.frames).every((n) => n.split('_')[2] === `${HORSE.face}`)).toBe(true)
  })

  it('saň spí jen tím směrem, kterým leží v jeskyni', () => {
    expect(UNITS.san.anims.sleep.faces).toEqual([LAIR.face])
  })

  it.each(civs)('má pro národ %s všechny budovy a společné staveniště, trosky a střely', (civ) => {
    const frames = framesIn('temperate', [civ])
    const names = [...buildingsOf(civ).flatMap(framesOf).map(([n]) => frameName(n, civ)), ...buildingsOf().flatMap(framesOf).map(([n]) => n)]
    expect(names.filter((n) => !(n in frames))).toEqual([])
    for (const shot of Object.keys(PROJECTILES)) expect(frames).toHaveProperty(`shot_${shot}_0`)
  })

  it('má portrét každé jednotky, i když její atlas ještě není', () => {
    const frames = framesIn('temperate')
    for (const [kind, { looks }] of Object.entries(UNITS)) for (const f of looks ? Object.values(GODS).map(altarLook) : [kind]) expect(frames).toHaveProperty(`portrait_${f}`)
  })

  it('budova ví, kde hoří', () => {
    for (const civ of civs) {
      const { fires, smoke } = manifest.atlases[`nation_${civ}`]
      for (const b of ['townCenter', 'house', 'barracks', 'castle']) expect(fires![`${b}_${civ}`].length).toBeGreaterThan(0)
      expect(smoke).toHaveProperty(`blacksmith_${civ}`)
    }
  })

  it('jednotky, které má mít zápas hned, v sadě jsou', () => {
    for (const k of ['villager', ...NEXT_UNITS]) expect(manifest.units).toHaveProperty(k)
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
    expect(height('house_britons')).toBeGreaterThan(man * 1.4)
    expect(height('barracks_britons')).toBeGreaterThan(height('house_britons'))
    expect(height('townCenter_britons')).toBeGreaterThan(height('barracks_britons'))
  })

  it('stromy jsou vyšší než člověk a okrasa po pás, aby nezakrývala jednotky', () => {
    const man = height('villager_idle_0_0')
    for (const biome of BIOMES) {
      for (const [kind, n] of treeKinds(biome)) for (let i = 0; i < n; i++) expect(height(`${kind}_${i}`, biome), `${biome} ${kind}`).toBeGreaterThan(man * 1.3)
      for (const [kind, n] of decorKinds(biome)) for (let i = 0; i < n; i++) expect(height(`${kind}_${i}`, biome), `${biome} ${kind}`).toBeLessThan(man * 0.95)
    }
  })

  const grounds = (b: Biome) => Object.values(manifest.grounds[b])
  const units = (kinds: string[]) => kinds.flatMap((k) => unitAtlases(manifest, k))
  const weigh = (atlases: { file: string }[]) => size([...new Set(atlases.map((a) => a.file))])

  it('duel začne do 10 MB i s první vlnou jednotek, ať hraje kdokoli', () => {
    const heaviest = [...civs].sort((a, b) => weigh([manifest.atlases[`nation_${b}`]]) - weigh([manifest.atlases[`nation_${a}`]])).slice(0, 2)
    for (const b of BIOMES) expect(weigh([...core(b, heaviest), ...units(NEXT_UNITS)]) + size(grounds(b)), b).toBeLessThan(10e6)
  })

  it('zápas stáhne jen svou krajinu, své národy a vesničana', () => {
    const jobs = core('snow', ['franks', 'franks']).map((a) => a.job)
    expect(jobs.filter((j) => j.startsWith('nation_')).sort()).toEqual(['nation_franks', 'nation_shared'])
    expect(jobs.filter((j) => j.startsWith('nature_'))).toEqual(['nature_snow'])
    expect(jobs.filter((j) => j in manifest.units)).toEqual(['villager'])
  })

  it('vrak a meteorit se stáhnou, jen když je zapnutá Příroda', () => {
    const jobs = (nature?: NatureLevel) => coreAtlases(manifest, { biome: 'temperate', civs: ['britons'], nature }).map((x) => x.job)
    expect(jobs()).not.toContain('sites')
    expect(jobs('off')).toEqual(jobs())
    expect(jobs('low').filter((j) => !jobs().includes(j))).toEqual(['sites'])
    for (const n of ['wreck', 'meteor', 'crater']) expect(manifest.atlases.sites.frames).toHaveProperty(n)
  })

  it('jednotka na vyžádání: do 1,5 MB ke stažení a 60 MB v grafické kartě', () => {
    for (const kind of Object.keys(manifest.units)) {
      if (kind.startsWith('villager')) continue
      const atlases = unitAtlases(manifest, kind)
      expect(weigh(atlases), kind).toBeLessThan(1.5e6)
      const area = atlases.reduce((n, a) => n + Object.values(a.frames).reduce((m, [, , w, h]) => m + w * h, 0), 0)
      expect((area * 4) / 1048576, kind).toBeLessThan(60)
    }
  })

  it('výjevy jsou malé, stahují se zvlášť a do panelu nepatří', () => {
    expect(Object.keys(SIGHTS).sort()).toEqual([...SIGHT_KINDS].sort())
    for (const kind of SIGHT_KINDS) {
      expect(weigh(unitAtlases(manifest, kind)), kind).toBeLessThan(3e5)
      expect(core('temperate').map((a) => a.job)).not.toContain(kind)
      expect(framesIn('temperate')).not.toHaveProperty(`portrait_${kind}`)
    }
  })

  it('ve složce nezůstalo nic, co hra nepoužívá', () => {
    const used = new Set([...Object.values(manifest.atlases).map((a) => a.file), ...BIOMES.flatMap(grounds)])
    expect(readdirSync(dir).filter((f) => f.endsWith('.webp') && !used.has(f))).toEqual([])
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
