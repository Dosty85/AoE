import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BuildingKind, BUILDINGS, BUILDING_KINDS } from '@shared/data/buildings'
import { UNIT_KINDS } from '@shared/data/units'
import { GODS } from '@shared/data/nature'
import { WILD_KINDS } from '@shared/data/wild'
import { createEntity, Entity, spawn } from '@shared/sim/state'
import { coreAtlases, Manifest, stripOf, teamFrame, unitAtlases } from '../client/src/render/frames'
import { animOf, Around, atlasFor, buildingLook, Catalog, dockTurn, drawnAs, farmStage, lookOf, opensFor, portraitOf, rubbleOf, Site, spin, wallTiles } from '../client/src/render/looks'
import { SIGHTS, UNITS } from '../tools/art/units/index.js'
import { befriend, emptyGame, freeGame } from './helpers'

const manifest: Manifest = JSON.parse(readFileSync(resolve(__dirname, '../client/public/sprites/manifest.json'), 'utf8'))
const catalog = (civs: string[], units: string[] = ['villager']): Catalog => {
  const atlases = [...coreAtlases(manifest, { biome: 'temperate', civs }), ...units.flatMap((k) => unitAtlases(manifest, k))]
  const frames = new Set(atlases.flatMap((a) => Object.keys(a.frames)))
  return { has: (f) => frames.has(f), ready: (k) => units.includes(k), units: manifest.units, civs }
}
const cat = catalog(['franks', 'mayans'])
const { map } = emptyGame(20)
const around = (over: Partial<Around> = {}): Around => ({ map, wall: () => false, passing: () => false, ...over })
const site = (kind: string, over: object = {}): Site & { buildLeft: number } => ({ kind: kind as Entity['kind'], x: 10, y: 10, radius: 0, owner: 0, buildLeft: 0, ...over })
/** Existuje sprite v atlasu? */
const known = (name: string, c = cat) => c.has(name) || c.has(teamFrame(name)?.frame ?? '')

describe('podoba budovy', () => {
  it('jméno má číslo hráče a národ majitele', () => {
    expect(buildingLook(cat, site('barracks', { radius: 1 }), around()).parts).toEqual(['barracks_0_franks'])
    expect(buildingLook(cat, site('barracks', { radius: 1, owner: 1 }), around()).parts).toEqual(['barracks_1_mayans'])
  })

  it('každá budova z pravidel i z plánu má obrázek, hotová i rozestavěná', () => {
    const planned = 'farm palisadeWall palisadeGate stoneWall stoneGate gate fortifiedWall watchTower guardTower keep bombardTower castle dock wonder market university monastery blacksmith stable archeryRange siegeWorkshop'
    for (const kind of new Set([...BUILDING_KINDS, ...planned.split(' ')])) {
      const { civ } = BUILDINGS[kind as BuildingKind] ?? {} // orloj má jen svůj národ
      const cat = catalog([civ ?? 'franks'])
      const own = buildingLook(cat, site(kind), around())
      for (const p of [...own.parts, ...own.shades, own.base]) expect(known(p, cat), p).toBe(true)
      expect(own.parts[0]).toContain(kind === 'gate' ? 'stoneGate' : kind)
    }
    for (const kind of BUILDING_KINDS) for (const buildLeft of [100, 1, 0.01]) expect(known(lookOf(cat, site(kind, { buildLeft }), around()).base)).toBe(true)
  })

  it('neznámý druh nebo národ hru neshodí', () => {
    expect(buildingLook(cat, site('zeppelin', { radius: 1 }), around()).parts).toEqual(['barracks_0_franks'])
    expect(buildingLook(catalog(['atlantis', 'mayans']), site('house', { x: 1, y: 0 }), around()).parts).toEqual(['house_0_mayans'])
    const empty: Catalog = { has: () => false, ready: () => false, units: {}, civs: [] }
    expect(lookOf(empty, site('castle'), around()).parts).toEqual(['shadow'])
    expect(lookOf(empty, site('house', { buildLeft: 5 }), around()).parts).toEqual(['shadow'])
    expect(rubbleOf(empty, 1)).toBe('shadow')
  })

  it('staveniště roste podle hotové práce', () => {
    const at = (buildLeft: number) => lookOf(cat, site('barracks', { radius: 1, buildLeft }), around()).base
    expect([20, 10, 2].map(at)).toEqual(['site_1_0', 'site_1_1', 'site_1_2'])
  })

  it('zeď se skládá z dílků podle sousedů a kliká se vždy do sloupu', () => {
    const wall = (dx: number, dy: number) => around({ wall: (x, y) => x === 10 + dx && y === 10 + dy })
    const look = buildingLook(cat, site('stoneWall'), wall(1, 0))
    expect(look.parts).toEqual(['stoneWall_0_post_franks', 'stoneWall_0_e_franks'])
    expect(look.shades).toEqual(['stoneWall_0_shade_post_franks', 'stoneWall_0_shade_e_franks'])
    expect(look.base).toBe('stoneWall_0_post_franks')
    expect(buildingLook(cat, site('palisadeWall'), around()).parts).toEqual(['palisadeWall_0_post'])
  })

  it('brána stojí podél zdi a otevře se, když jí někdo prochází', () => {
    const look = (axis: 'x' | 'y', over: object = {}) => lookOf(cat, site('gate', { radius: 1, axis, ...over }), around({ passing: () => axis === 'y' }))
    expect([look('x').base, look('y').base]).toEqual(['stoneGate_0_x_closed_franks', 'stoneGate_0_y_open_franks'])
    expect(look('x').parts).toEqual([0, -1, 1].map((s) => `stoneGate_0_x_closed_franks|${s}`))
    expect(look('y').parts).toEqual([0, 1, -1].map((s) => `stoneGate_0_y_open_franks|${s}`))
    expect(look('y', { locked: true }).base).toBe('stoneGate_0_y_closed_franks')
    expect(look('y', { buildLeft: 0.01 }).parts).toEqual(['site_0_2', 'site_0_2', 'site_0_2'])
  })

  it('brána se otevře majiteli a spojenci u kterékoli dlaždice, nepříteli ani zvířeti nikdy', () => {
    const s = freeGame(4)
    befriend(s, 0, 1)
    const opens = (owner: number, x: number, y: number, kind: 'soldier' | 'wolf' = 'soldier') => opensFor(s.map, site('gate', { radius: 1, axis: 'x', x: 20, y: 20 }), { ...createEntity(1, owner, kind, x, y) })
    for (const owner of [0, 1]) expect([opens(owner, 19, 21), opens(owner, 21, 19), opens(owner, 20, 22), opens(owner, 23, 20)]).toEqual([true, true, false, false])
    for (const owner of [2, 3]) expect([opens(owner, 20, 20), opens(owner, 20, 21)]).toEqual([false, false])
    expect(opens(-1, 20, 21, 'wolf')).toBe(false)
  })

  it('pruhy brány dají dohromady celý obrázek a stojí na stejném místě', () => {
    const whole: [number, number, number, number, number, number] = [100, 50, 600, 400, 290.4, 310]
    const strips = [-1, 0, 1].map((s) => stripOf(whole, s, 1.5))
    expect(strips.map(([x, , w]) => [x, x + w])).toEqual([[100, 342], [342, 438], [438, 700]])
    for (const [x, y, , h, ax, ay] of strips) expect([x + ax, y, h, ay]).toEqual([390.4, 50, 400, 310])
  })

  it('zeď se napojí na konec brány, na rozestavěnou ne', () => {
    const e = (kind: BuildingKind, x: number, y: number, buildLeft = 0) => ({ ...createEntity(1, 0, kind, x, y), buildLeft })
    const tiles = wallTiles([e('stoneWall', 3, 5), e('stoneWall', 2, 5, 4), e('gate', 5, 5), e('gate', 5, 9, 4)])
    expect([...tiles].sort()).toEqual(['3,5', '4,5', '5,5', '6,5'])
  })

  it('molo míří do vody', () => {
    for (const [turn, dx, dy] of [['e', 1, 0], ['w', -1, 0], ['s', 0, 1], ['n', 0, -1]] as const) {
      const { map } = emptyGame(20)
      map.tiles.forEach((t, i) => ((i % 20) - 10) * dx + (Math.floor(i / 20) - 10) * dy > 1 && (t.terrain = 'water'))
      expect(dockTurn({ x: 10, y: 10, radius: 1 }, map)).toBe(turn)
    }
  })

  it('pole vyklíčí během setby a vyčerpané je prázdné, leží pod jednotkami', () => {
    expect([0, 0.5, 0.9, 1].map((d) => farmStage(d))).toEqual(['plowed', 'sprout', 'green', 'ripe'])
    expect(farmStage(1, 0)).toBe('spent')
    expect(buildingLook(cat, site('farm', { radius: 1 }), around())).toEqual({ parts: ['farm_0_ripe'], shades: [], base: 'farm_0_ripe', flat: true })
  })

  it('mlýn má navrch lopatky, které se točí dokola', () => {
    const { parts } = buildingLook(cat, site('mill', { radius: 1 }), around())
    expect(parts).toEqual(['mill_0_franks', 'mill_0_sails_0_franks'])
    const seen = new Set(Array.from({ length: 40 }, (_, i) => spin(parts[1], i * 0.1)))
    expect(seen.size).toBe(8)
    for (const s of seen) expect(known(s), s).toBe(true)
  })
})

describe('podoba jednotky', () => {
  it('voják z pravidel má svůj atlas a vesničanky se střídají s vesničany', () => {
    expect(atlasFor(cat, 'soldier')).toBe('manAtArms')
    expect([2, 3].map((id) => atlasFor(cat, 'villager', id))).toEqual(['villager', 'villagerWoman'])
  })

  it('než dorazí atlas, zastoupí ho něco stažené, stroj jen stín', () => {
    expect(drawnAs(cat, 'villager', 3)).toBe('villager')
    expect(drawnAs(catalog(['franks'], ['militia']), 'soldier')).toBe('militia')
    expect(drawnAs(cat, 'soldier')).toBe('villager')
    expect(drawnAs(cat, 'trebuchet')).toBe(null)
  })

  it('kdo ještě není vyrenderovaný, vypadá jako nejbližší v řadě vylepšení', () => {
    const units = { units: { militia: {}, longSwordsman: {}, knight: {} } }
    expect(atlasFor(units, 'champion')).toBe('longSwordsman')
    expect(atlasFor(units, 'paladin')).toBe('knight')
    expect(atlasFor(units, 'galleon')).toBe(null)
  })

  it('každá jednotka z pravidel má atlas i portrét', () => {
    for (const kind of UNIT_KINDS) {
      expect(atlasFor(cat, kind), kind).not.toBe(null)
      expect(portraitOf(cat, kind), kind).not.toBe(null)
    }
    expect(portraitOf(cat, 'zeppelin')).toBe(null)
  })

  it('každá postava bez hráče má vlastní model', () => {
    for (const kind of WILD_KINDS.filter((k) => k !== 'giant')) {
      expect(atlasFor(cat, kind), kind).toBe(kind)
      expect(portraitOf(cat, kind), kind).toBe(`portrait_${kind}`)
    }
  })

  it('obr vypadá podle boha mapy, na každé jinak, a jiný obr ho nezastoupí', () => {
    const faces = new Set(Object.values(GODS).map((god) => {
      const own = { ...cat, god }
      const look = atlasFor(own, 'giant')!
      expect(look.toLowerCase()).toBe(`giant${god}`)
      expect(portraitOf(own, 'giant')).toBe(`portrait_${look}`)
      expect(drawnAs(own, 'giant')).toBe(null) // než dorazí obrázky, je vidět jen stín
      expect(drawnAs({ ...own, ready: (k) => k === look }, 'giant')).toBe(look)
      expect(Object.keys(manifest.units[look])).toEqual(expect.arrayContaining(['idle', 'walk', 'fight', 'die']))
      return look
    }))
    expect(faces.size).toBe(4)
  })

  it('animaci vybírá podle práce a nákladu', () => {
    const { anims } = UNITS.villager as { anims: Manifest['units'][string] }
    const e = (act: string, over: Partial<Entity> = {}) => ({ act: act as Entity['act'], task: 'idle' as const, carry: 0, carryKind: null, ...over })
    expect(animOf(e('walk'), anims)).toBe('walk')
    expect(animOf(e('walk', { carry: 4, carryKind: 'gold' }), anims)).toBe('carryGold')
    expect(animOf(e('chop'), anims)).toBe('chop')
    expect(animOf(e('chop', { task: 'build' }), anims)).toBe('build')
  })

  it('spící saň leží, vzbuzená stojí', () => {
    const { anims } = UNITS.san as { anims: Manifest['units'][string] }
    const san = { act: 'idle' as const, task: 'idle' as const, carry: 0, carryKind: null }
    expect(animOf({ ...san, neutral: true }, anims)).toBe('sleep')
    expect(animOf({ ...san, neutral: false }, anims)).toBe('idle')
    expect(animOf({ ...san, neutral: true }, UNITS.trojanHorse.anims as typeof anims)).toBe('idle')
  })

  it('činnost, kterou jednotka neumí, skončí u nejbližší podobné, chůze nebo stání', () => {
    const { idle, walk, fight, die } = UNITS.militia.anims as Manifest['units'][string]
    const e = (act: string) => ({ act: act as Entity['act'], task: 'idle' as const, carry: 5, carryKind: 'wood' as const })
    const anims = { idle, walk, fight, die }
    expect(['walk', 'build', 'chop', 'heal', 'tancuje'].map((a) => animOf(e(a), anims))).toEqual(['walk', 'fight', 'fight', 'idle', 'idle'])
  })

  it('každá vyrenderovaná jednotka umí všechno, co dnes simulace hlásí', () => {
    const state = emptyGame()
    const e = spawn(state, 0, 'villager', 5, 5)
    for (const [kind, anims] of Object.entries(manifest.units).filter(([k]) => !UNITS[k]?.looks && !(k in SIGHTS))) // obětiště nic nedělá, jen patří různým bohům
      for (const act of ['idle', 'walk', 'chop', 'mine', 'forage', 'fight'] as const) expect(anims, `${kind} ${act}`).toHaveProperty(animOf({ ...e, act }, anims))
  })
})
