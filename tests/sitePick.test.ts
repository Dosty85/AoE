import { describe, expect, it } from 'vitest'
import type { SiteKind } from '@shared/data/nature'
import { Entity, EntityKind, GameState, isUnit, spawn } from '@shared/sim/state'
import { buildingOrder } from '../client/src/game/entities'
import { Picker } from '../client/src/game/picker'
import { resolveOrder } from '../client/src/input/orders'
import { HitMask, fillGaps, maskFromAlpha } from '../client/src/input/picking'
import { depth, tileToWorld } from '../client/src/render/iso'
import { befriend, emptyGame, putResource } from './helpers'

const AT = 14
const block = (w: number, h: number): HitMask => maskFromAlpha(() => 255, w, h, 0.5, 0.9, 1)
/** Dva kameny s překladem, mezi nimi je vidět skrz. */
const ARCH = maskFromAlpha((x, y) => (y < 40 || x < 60 || x >= 140 ? 255 : 0), 200, 200, 0.5, 0.9, 1)
const MASKS: Record<string, HitMask> = { site: ARCH, tree: block(80, 160), watchTower: block(100, 340), ...Object.fromEntries(['soldier', 'villager', 'monk', 'sheep', 'deer'].map((k) => [k, block(40, 100)])), batteringRam: block(100, 100) }

/** Místo a kolem něj svět, jak je nakreslený. Kurzor je `up` px nad středem místa. */
function scene(kind: SiteKind): { s: GameState; order: (who: Entity | Entity[], up?: number) => string; add: (k: EntityKind, off: number, owner?: number) => Entity; tree: (off: number) => void; looks: (up: number) => { entities: number; resources: number } } {
  const s = emptyGame(30)
  s.diplomacy = 'free'
  s.seenSites = [{ id: 900, kind, x: AT, y: AT, radius: 1, readyAt: 0 }]
  const zIndex = (e: Entity): number => (isUnit(e.kind) ? depth(e.x, e.y) * 100 + 10 : buildingOrder(e, { flat: false } as never))
  const seen = { entities: 0, resources: 0 }
  const resources = new (class extends Map<number, object> {
    [Symbol.iterator]() {
      seen.resources++
      return super[Symbol.iterator]()
    }
  })()
  const picker = new Picker(
    { world: { x: 0, y: 0, scale: { x: 1, y: 1 } } } as never,
    { mask: (name: string) => MASKS[name] } as never,
    s,
    0,
    { spriteOf: (id: number) => (seen.entities++, s.entities).filter((e) => e.id === id).map((e) => ({ ...tileToWorld(e.x, e.y), zIndex: zIndex(e) }))[0], baseOf: (e: Entity) => e.kind } as never,
    { resources } as never,
    { frame: () => 'site' } as never,
  )
  return {
    s,
    // kolikrát se kvůli jednomu najetí prošly entity a zdroje
    looks: (up) => {
      Object.assign(seen, { entities: 0, resources: 0 })
      const w = tileToWorld(AT, AT)
      picker.hoverAt({ x: w.x, y: w.y - up })
      return { ...seen }
    },
    add: (k, off, owner = 0) => spawn(s, owner, k, AT + off, AT + off),
    tree: (off) => {
      const [x, y] = [AT + off, AT + off]
      putResource(s.map, x, y, 'wood')
      resources.set(y * s.map.size + x, { name: 'tree', sprite: { ...tileToWorld(x, y), visible: true, zIndex: depth(x, y) * 100 + 1 } })
    },
    order: (who, up = 60) => {
      const w = tileToWorld(AT, AT)
      return resolveOrder(s, [who].flat(), picker.hoverAt({ x: w.x, y: w.y - up })).kind
    },
  }
}

describe('klik na legendární místo a co je před ním', () => {
  for (const [kind, deed] of [['henge', 'watch'], ['sword', 'visit']] as const) {
    it(`${kind}: budova vpředu má přednost, budova za ním ne`, () => {
      for (const [off, wanted] of [[2, 'garrison'], [-2, deed]] as const) {
        const { add, order } = scene(kind)
        const man = add('soldier', 8)
        expect(order(man)).toBe(deed)
        const tower = add('watchTower', off)
        expect(order(man), `${off}`).toBe(wanted)
        expect(order(man, 170), `${off} překlad`).toBe(off > 0 ? wanted : deed)
        tower.owner = 1
        expect(order(man), `${off} cizí`).toBe(off > 0 ? 'attack' : deed)
      }
    })

    it(`${kind}: strom vpředu má přednost, strom za ním ne`, () => {
      for (const off of [1, -1]) {
        const { add, tree, order } = scene(kind)
        const crew = [add('villager', 8), add('soldier', 8)] // meč samotného vesničana nezajímá
        expect(order(crew)).toBe(deed)
        tree(off)
        expect(order(crew), `${off}`).toBe(off > 0 ? 'gather' : deed)
      }
    })
  }

  it('poškozená budova za kameny vesničana neodláká, před nimi ano', () => {
    for (const [off, wanted] of [[2, 'assist'], [-2, 'watch']] as const) {
      const { add, order } = scene('henge')
      add('watchTower', off).hp = 5
      expect(order(add('villager', 8)), `${off}`).toBe(wanted)
    }
  })

  /** Dav hned před místem, že z něj kouká jen vršek. */
  const crowd = ({ s }: ReturnType<typeof scene>, owner = 0): Entity[] => Array.from({ length: 12 }, (_, i) => spawn(s, owner, 'soldier', AT + 0.25 + (i % 4) * 0.25, AT + 0.25 + Math.floor(i / 4) * 0.25))

  it('vlastní ani spojenecký dav klik nezakryje, na jílci ani dole, a vybraný voják taky ne', () => {
    for (const [kind, deed] of [['sword', 'visit'], ['henge', 'watch']] as const) {
      for (const owner of [0, 1]) {
        const it = scene(kind)
        befriend(it.s, 0, 1)
        const men = crowd(it, owner)
        const man = it.add('soldier', 8)
        for (const up of [150, 60, 20, 0, -20]) expect(it.order(man, up), `${kind} ${owner} ${up}`).toBe(deed)
        if (!owner) expect(it.order(men, 0), kind).toBe(deed)
      }
    }
  })

  it('beranidlo vpředu vojáka vezme dovnitř, plné nebo za místem ne', () => {
    for (const [kind, deed] of [['sword', 'visit'], ['henge', 'watch']] as const) {
      const { add, order } = scene(kind)
      const man = add('soldier', 8)
      const ram = add('batteringRam', 1)
      expect(order(man, 0), kind).toBe('garrison')
      expect(order([man, ram], 0), `${kind} vybrané`).toBe(deed)
      ram.garrison = Array.from({ length: 6 }, () => ({}) as Entity)
      expect(order(man, 0), `${kind} plné`).toBe(deed)
      Object.assign(ram, { garrison: [], x: AT - 1, y: AT - 1 })
      expect(order(man, 70), `${kind} vzadu`).toBe(deed)
    }
  })

  it('raněného vpředu mnich léčí, ovci vesničan zabije, voják jde k místu', () => {
    const { add, order } = scene('sword')
    const [man, monk, worker] = [add('soldier', 8), add('monk', 8), add('villager', 8)]
    const hurt = add('soldier', 1)
    hurt.hp = 5
    expect(order([monk, man], 0)).toBe('heal')
    expect(order(man, 0)).toBe('visit')
    hurt.x = 2
    add('sheep', 1)
    expect(order(worker, 0)).toBe('gather')
    expect(order(man, 0)).toBe('visit')
  })

  it('nepřítel a cizí zvěř vpředu mají přednost', () => {
    for (const [kind, deed] of [['sword', 'visit'], ['henge', 'watch']] as const) {
      const { add, order } = scene(kind)
      const man = add('soldier', 8)
      expect(order(man, 0)).toBe(deed)
      const foe = add('soldier', 1, 1)
      expect(order(man, 0)).toBe('attack')
      foe.x = 2
      add('deer', 1, -1)
      expect(order(man, 0)).toBe('attack')
      expect(order(add('villager', 8), 0)).toBe('gather')
    }
  })

  it('nepřítel mezi kameny jde napadnout, i když stojí vzadu', () => {
    const { add, order } = scene('henge')
    add('soldier', -1, 1)
    expect(order(add('soldier', 8), 70)).toBe('attack')
  })

  it('průchod mezi kameny patří k místu, vedle nich už ne', () => {
    const { add, order } = scene('henge')
    const man = add('soldier', 8)
    for (const up of [40, 60, 90, 120]) expect(order(man, up), `${up}`).toBe('watch')
    expect(order(man, 230)).toBe('move')
  })

  it('mimo místo se nehledá, co by ho zakrývalo', () => {
    const { s, add, looks } = scene('henge')
    add('soldier', 8)
    expect(looks(60)).toEqual({ entities: 4, resources: 1 }) // vlastní, nepřítel, spojenec a co stojí před kameny
    expect(looks(230)).toEqual({ entities: 3, resources: 1 }) // zdroj jen kvůli těžbě
    s.seenSites = []
    expect(looks(60)).toEqual({ entities: 3, resources: 1 })
  })

  it('výplň řádku nejde za krajní kameny a prázdný řádek nechá být', () => {
    const m = maskFromAlpha((x, y) => (y >= 8 && ((x >= 8 && x < 16) || (x >= 32 && x < 40)) ? 255 : 0), 48, 16, 0, 0, 1)
    expect([...fillGaps(m).solid]).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0])
    expect(fillGaps(m)).toBe(fillGaps(m))
  })
})
