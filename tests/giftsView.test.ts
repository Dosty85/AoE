import { Container, Texture } from 'pixi.js'
import { describe, expect, it, vi } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import type { SeenEvent } from '@shared/sim/nature'
import { spawn } from '@shared/sim/state'
import { emptyTile } from '@shared/types'
import { unitInfo } from '../client/src/ui/selectionInfo'
import { DecorLayer } from '../client/src/game/decor'
import { GiftLayer } from '../client/src/game/gifts'
import { FALL, campAt, hullAt, impactOf, meteorFall, meteorWarn, seaward, wreckShade } from '../client/src/render/gifts'
import type { FogLevels } from '../client/src/render/fogLevels'
import type { Sprites } from '../client/src/render/sprites'
import { emptyGame, flood, putResource } from './helpers'

const START = 1000
const event = (kind: 'meteor' | 'wreck', warn: number): SeenEvent => {
  const on = START + warn * SIM_HZ
  return { id: 1, kind, start: START, on, until: on + 60 * SIM_HZ, show: false, at: { x: 10.5, y: 10.5 }, radius: 1.5 }
}
const art = { get: () => ({ texture: Texture.EMPTY, anchorX: 0.5, anchorY: 1, scale: 1, top: 0 }), need: () => {} } as unknown as Sprites

describe('nové ložisko na mapě', () => {
  const layer = () => {
    const { map } = emptyGame()
    putResource(map, 3, 3, 'gold')
    const [objects, litter] = [new Container(), new Container()]
    return { map, objects, litter, decor: new DecorLayer(art, map, objects, litter) }
  }

  it('nakreslí se a dá vědět, že se má překreslit minimapa', () => {
    const { map, objects, decor } = layer()
    expect(decor.update()).toBe(false)
    putResource(map, 8, 8, 'gold', 400)
    map.grown = [8 * 20 + 8]
    expect(decor.update()).toBe(true)
    expect(decor.resources.get(8 * 20 + 8)!.name).toMatch(/^gold_/)
    expect(objects.children).toHaveLength(2)
    expect(decor.update()).toBe(false) // jen jednou
  })

  it('pod ním zůstane kráter, i když se zlato vytěží', () => {
    const { map, objects, litter, decor } = layer()
    putResource(map, 8, 8, 'gold', 400)
    map.grown = [8 * 20 + 8]
    decor.update()
    expect(litter.children).toHaveLength(1)
    emptyTile(map.tiles[8 * 20 + 8])
    expect(decor.update()).toBe(true)
    expect(objects.children).toHaveLength(1)
    expect(litter.children).toHaveLength(1)
    expect(decor.update()).toBe(false)
  })

  it('kráter má po návratu do hry i ten, komu už je zlato vytěžené', () => {
    const { map, objects, litter, decor } = layer()
    map.grown = [8 * 20 + 8]
    decor.update()
    expect(litter.children).toHaveLength(1)
    expect(objects.children).toHaveLength(1)
    expect(decor.update()).toBe(false)
  })
})

describe('meteorit na obloze', () => {
  const ev = event('meteor', 12)

  it('kruh ukazuje celých 12 s, kolik zbývá do dopadu', () => {
    expect(meteorWarn(ev, START)).toBe(1)
    expect(meteorWarn(ev, START + 6 * SIM_HZ)).toBeCloseTo(0.5)
    expect(meteorWarn(ev, ev.on)).toBe(0)
  })

  it('padá v posledních vteřinách a skončí přesně na místě', () => {
    expect(meteorFall(ev, ev.on - FALL * SIM_HZ - 1)).toBeNull()
    const [high, low] = [meteorFall(ev, ev.on - SIM_HZ)!, meteorFall(ev, ev.on - 1)!]
    expect(high.y).toBeLessThan(low.y)
    expect(low.y).toBeLessThan(0)
    expect(meteorFall(ev, ev.on)).toBeNull()
  })

  it('po dopadu se na chvíli zvedne prach', () => {
    expect(impactOf(ev, ev.on - 1)).toBeNull()
    expect(impactOf(ev, ev.on)).toBe(0)
    expect(impactOf(ev, ev.on + 10 * SIM_HZ)).toBeNull()
  })
})

describe('vrak na břehu', () => {
  it('leží směrem do vody', () => {
    const { map } = emptyGame()
    flood(map, 0, 0, 9, 19)
    const to = seaward(map, { x: 10, y: 8 })
    expect(to.x).toBeLessThan(-0.9)
    expect(Math.abs(to.y)).toBeLessThan(0.1)
    expect(seaward(emptyGame().map, { x: 10, y: 8 })).toEqual({ x: 0, y: 0 })
  })

  it('trup je ve vodě, a když je voda blíž k hráči, leží dál, ať nezakryje zlato', () => {
    const shore = (x0: number, y0: number, x1: number, y1: number) => {
      const { map } = emptyGame()
      flood(map, x0, y0, x1, y1)
      return map
    }
    const far = hullAt(shore(0, 0, 9, 19), { x: 10, y: 8 })
    const near = hullAt(shore(11, 0, 19, 19), { x: 10, y: 8 })
    expect(10 - far.x).toBeGreaterThan(0.5)
    expect(near.x - 10).toBeGreaterThan(10 - far.x)
  })

  it('rozpadne se ke konci události', () => {
    const ev = event('wreck', 0)
    expect(wreckShade(ev, START)).toBe(1)
    expect(wreckShade(ev, ev.until - 20 * SIM_HZ)).toBe(1)
    expect(wreckShade(ev, ev.until - 2 * SIM_HZ)).toBeLessThan(0.5)
    expect(wreckShade(ev, ev.until)).toBe(0)
  })
})

describe('žoldákův oheň', () => {
  it('hoří vedle něj a zhasne, když žoldák odejde', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    const s = emptyGame()
    const at = { x: 10, y: 10 }
    s.seenEvents = [{ ...event('meteor', 0), kind: 'mercenary', at }]
    const [objects, seen] = [new Container(), [] as string[]]
    const watched = { ...art, get: (n: string) => (seen.push(n), art.get(n)) } as unknown as Sprites
    const layer = new GiftLayer(watched, objects, new Container(), { on: false } as FogLevels)
    layer.update(s)
    expect(objects.children).toHaveLength(2)
    expect(seen).toContain('campfire')
    expect(seen.some((n) => /^flame_\d$/.test(n))).toBe(true)
    const fire = campAt(at)
    expect(Math.hypot(fire.x - at.x, fire.y - at.y)).toBeLessThan(1.2)
    s.seenEvents = []
    layer.update(s)
    expect(objects.children).toHaveLength(0)
  })
})

describe('velryba v panelu', () => {
  it('ukáže jídlo a zdraví nemá', () => {
    const s = emptyGame()
    const info = unitInfo(s, spawn(s, -1, 'whale', 5, 5), 0)
    expect(info).toMatchObject({ name: 'Velryba', hp: 0, maxHp: 0 })
    expect(info.stats).toEqual([{ label: 'Jídlo', value: '600' }]) // mršina brnění nemá
    const deer = spawn(s, -1, 'deer', 5, 5)
    expect(unitInfo(s, deer, 0).stats.map((x) => x.label)).toContain('Brnění')
    deer.hp = 0
    expect(unitInfo(s, deer, 0).stats.map((x) => x.label)).not.toContain('Brnění')
  })
})
