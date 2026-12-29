import { describe, expect, it } from 'vitest'
import { SIM_DT } from '@shared/constants'
import { MAX_PLAN } from '@shared/sim/plan'
import { Entity, GameState, createState, entityById, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { authorize } from '../server/src/authorize'
import { parseCommand } from '../server/src/validate'
import { befriend, emptyGame, flood, foggyGame, freeGame, putResource, run } from './helpers'

const near = (e: Entity, x: number, y: number, d = 1): boolean => Math.hypot(e.x - x, e.y - y) <= d

/** Projde jednotka postupně všemi místy? */
function visits(s: GameState, e: Entity, places: [number, number][], seconds = 60): boolean {
  let i = 0
  for (let t = 0; t < seconds && i < places.length; t += SIM_DT) {
    step(s, SIM_DT)
    if (near(e, ...places[i])) i++
  }
  return i === places.length
}

describe('rozkazy za sebou', () => {
  it('kdo stojí, vyrazí hned, další místa projde popořadě', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    for (const [tx, ty] of [[10, 2], [10, 10], [2, 10]]) applyCommand(s, { type: 'move', ids: [m.id], tx, ty, queue: true })
    expect(m.path.length).toBeGreaterThan(0)
    expect(m.plan).toHaveLength(2)
    expect(visits(s, m, [[10, 2], [10, 10], [2, 10]])).toBe(true)
    run(s, 1)
    expect([m.plan, m.task, m.path]).toEqual([[], 'idle', []])
  })

  it('rozkaz bez Shiftu frontu zahodí, stop taky', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    const queue = (): void => {
      applyCommand(s, { type: 'move', ids: [m.id], tx: 10, ty: 2 })
      applyCommand(s, { type: 'move', ids: [m.id], tx: 10, ty: 10, queue: true })
      expect(m.plan).toHaveLength(1)
    }
    queue()
    applyCommand(s, { type: 'move', ids: [m.id], tx: 5, ty: 5 })
    expect(m.plan).toEqual([])
    queue()
    applyCommand(s, { type: 'stop', ids: [m.id] })
    expect(m.plan).toEqual([])
  })

  it('víc než strop se do fronty nevejde', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    for (let i = 0; i < 50; i++) applyCommand(s, { type: 'move', ids: [m.id], tx: 10, ty: i % 20, queue: true })
    expect(m.plan).toHaveLength(MAX_PLAN)
  })

  it('útočí jednoho po druhém, mrtvý cíl přeskočí a mezitím si sám nevybírá', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'champion', 2, 2)
    const [a, b, c, other] = [[6, 2], [6, 8], [12, 8], [7, 3]].map(([x, y]) => spawn(s, 1, 'house', x, y))
    for (const f of [a, b, c]) applyCommand(s, { type: 'attack', ids: [m.id], targetId: f.id, queue: true })
    expect(m.target).toBe(a.id)
    b.hp = 0
    a.hp = 1
    for (let t = 0; t < 20 && m.target !== c.id; t += SIM_DT) {
      step(s, SIM_DT)
      expect(m.target).not.toBe(other.id)
    }
    expect(m.target).toBe(c.id)
  })

  it('zdroj, který mezitím došel, přeskočí', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    putResource(s.map, 8, 8, 'gold')
    putResource(s.map, 4, 12, 'stone')
    applyCommand(s, { type: 'move', ids: [v.id], tx: 8, ty: 2, queue: true })
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 8, gy: 8, queue: true })
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 4, gy: 12, queue: true })
    Object.assign(s.map.tiles[8 * 20 + 8], { resource: null, amount: 0, blocked: false })
    run(s, 8)
    expect(v.gather).toMatchObject({ gx: 4, gy: 12, kind: 'stone' })
  })

  it('zdroj ve frontě vytěží, náklad odnese a jde dál, místo aby hledal náhradu', () => {
    const s = emptyGame()
    spawn(s, 0, 'lumberCamp', 6, 2)
    const v = spawn(s, 0, 'villager', 8, 4)
    putResource(s.map, 9, 5, 'wood', 5)
    putResource(s.map, 9, 7, 'wood', 100)
    const { wood } = s.players[0]
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 9, gy: 5, queue: true })
    applyCommand(s, { type: 'move', ids: [v.id], tx: 15, ty: 15, queue: true })
    run(s, 25)
    expect(near(v, 15, 15)).toBe(true)
    expect(s.players[0].wood).toBeGreaterThanOrEqual(wood + 4)
    expect(s.map.tiles[7 * 20 + 9].amount).toBe(100)
  })

  it('pole ve frontě jednou sklidí a jde dál', () => {
    const s = emptyGame()
    spawn(s, 0, 'mill', 6, 2)
    const farm = spawn(s, 0, 'farm', 6, 6)
    farm.food = 5
    const v = spawn(s, 0, 'villager', 8, 4)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 6, gy: 6 })
    applyCommand(s, { type: 'move', ids: [v.id], tx: 15, ty: 15, queue: true })
    run(s, 25)
    expect(near(v, 15, 15)).toBe(true)
  })

  it('stavby se Shiftem dostaví popořadě, i když je další daleko', () => {
    const s = emptyGame(40)
    const v = spawn(s, 0, 'villager', 2, 2)
    const at = [[6, 2], [34, 2], [6, 8]]
    for (const [gx, gy] of at) applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx, gy, queue: true })
    const houses = s.entities.filter((e) => e.kind === 'house')
    expect(houses).toHaveLength(3)
    expect([v.site, v.plan.length]).toEqual([houses[0].id, 2])
    const done: number[] = []
    for (let t = 0; t < 120 && done.length < 3; t += SIM_DT) {
      step(s, SIM_DT)
      for (const h of houses) if (!h.buildLeft && !done.includes(h.id)) done.push(h.id)
    }
    expect(done).toEqual(houses.map((h) => h.id))
  })

  it('kdo těží a nic dalšího nemá, jde stavět hned', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    putResource(s.map, 4, 4, 'gold')
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 4, gy: 4 })
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 9, gy: 9, queue: true })
    expect(v.task).toBe('build')
  })

  it('zeď dostaví celou a teprve pak jde dál, hotovou stavbu přeskočí', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    applyCommand(s, { type: 'buildLine', player: 0, ids: [v.id], kind: 'palisadeWall', gx: 5, gy: 5, tx: 9, ty: 5, queue: true })
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'house', gx: 14, gy: 5, queue: true })
    applyCommand(s, { type: 'move', ids: [v.id], tx: 2, ty: 15, queue: true })
    s.entities.find((e) => e.kind === 'house')!.buildLeft = 0
    s.entities.find((e) => e.kind === 'house')!.hp = s.entities.find((e) => e.kind === 'house')!.maxHp
    run(s, 60)
    expect(s.entities.filter((e) => e.kind === 'palisadeWall').every((w) => !w.buildLeft)).toBe(true)
    expect(near(v, 2, 15)).toBe(true)
  })

  it('opraví dvě budovy za sebou', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    const all = [spawn(s, 0, 'house', 6, 2), spawn(s, 0, 'house', 14, 14)]
    for (const h of all) {
      h.hp -= 20
      applyCommand(s, { type: 'assist', ids: [v.id], buildingId: h.id, queue: true })
    }
    run(s, 40)
    expect(all.map((h) => h.hp)).toEqual(all.map((h) => h.maxHp))
  })

  it('útok za pochodu a schování ve frontě', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    const tc = spawn(s, 0, 'townCenter', 14, 14)
    applyCommand(s, { type: 'move', ids: [m.id], tx: 8, ty: 2, queue: true })
    applyCommand(s, { type: 'attackMove', ids: [m.id], tx: 8, ty: 8, queue: true })
    applyCommand(s, { type: 'garrison', ids: [m.id], targetId: tc.id, queue: true })
    expect(visits(s, m, [[8, 2], [8, 8]])).toBe(true)
    run(s, 8)
    expect(tc.garrison).toEqual([m])
  })

  it('loď proplouvá body a na konci vyloží', () => {
    const s = emptyGame()
    flood(s.map, 0, 5, 19, 14)
    const ship = spawn(s, 0, 'transportShip', 3, 10)
    const m = spawn(s, 0, 'soldier', 3, 3)
    s.entities = [ship]
    ship.garrison.push(m)
    applyCommand(s, { type: 'move', ids: [ship.id], tx: 16, ty: 10, queue: true })
    applyCommand(s, { type: 'unload', ids: [ship.id], tx: 16, ty: 17, queue: true })
    run(s, 30)
    expect(ship.garrison).toEqual([])
    expect(m.y).toBeGreaterThan(14)
  })

  it('skupina se na každém místě rozestoupí', () => {
    const s = emptyGame(40)
    const men = Array.from({ length: 30 }, (_, i) => spawn(s, 0, 'soldier', 2 + (i % 6), 2 + Math.floor(i / 6)))
    const ids = men.map((e) => e.id)
    for (const [tx, ty] of [[30, 5], [30, 30]]) applyCommand(s, { type: 'move', ids, tx, ty, queue: true })
    run(s, 40)
    expect(men.every((e) => near(e, 30, 30, 6))).toBe(true)
    const tiles = new Set(men.map((e) => `${Math.round(e.x)},${Math.round(e.y)}`))
    expect(tiles.size).toBeGreaterThan(24)
  })

  it('co je ve frontě, přežije uložení a hra pokračuje stejně', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    for (const [tx, ty] of [[10, 2], [10, 10], [2, 10]]) applyCommand(s, { type: 'move', ids: [m.id], tx, ty, queue: true })
    applyCommand(s, { type: 'patrol', ids: [m.id], tx: 15, ty: 15, queue: true })
    const copy = JSON.parse(JSON.stringify(s)) as GameState
    run(s, 20)
    run(copy, 20)
    expect(JSON.stringify(copy.entities)).toBe(JSON.stringify(s.entities))
  })

  it('přetažená jednotka cizí frontu neplní', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 5, 5)
    const monk = spawn(s, 1, 'monk', 8, 5)
    applyCommand(s, { type: 'patrol', ids: [m.id], tx: 6, ty: 5 })
    applyCommand(s, { type: 'move', ids: [m.id], tx: 15, ty: 15, queue: true })
    m.stun = 20
    applyCommand(s, { type: 'attack', ids: [monk.id], targetId: m.id })
    run(s, 11)
    expect([m.owner, m.plan]).toEqual([1, []])
  })
})

describe('práva ve frontě', () => {
  it('po spojenectví se na bývalého nepřítele nezaútočí', () => {
    const s = freeGame()
    const m = spawn(s, 0, 'soldier', 20, 20)
    const foe = spawn(s, 1, 'house', 28, 20)
    applyCommand(s, { type: 'move', ids: [m.id], tx: 22, ty: 20, queue: true })
    applyCommand(s, { type: 'attack', ids: [m.id], targetId: foe.id, queue: true })
    befriend(s, 0, 1)
    run(s, 5)
    expect([m.target, m.plan, foe.hp]).toEqual([null, [], foe.maxHp])
  })

  it('na koho není vidět, na toho se nejde', () => {
    const s = foggyGame()
    const m = spawn(s, 0, 'soldier', 10, 30)
    const foe = spawn(s, 1, 'soldier', 13, 30)
    applyCommand(s, { type: 'move', ids: [m.id], tx: 10, ty: 32, queue: true })
    applyCommand(s, { type: 'attack', ids: [m.id], targetId: foe.id, queue: true })
    Object.assign(foe, { x: 30, y: 8 })
    run(s, 4)
    expect([m.target, m.task, m.plan]).toEqual([null, 'idle', []])
  })

  it('server pustí do fronty jen to, co by pustil hned', () => {
    const s = emptyGame()
    const [mine, foe] = [spawn(s, 0, 'soldier', 2, 2), spawn(s, 1, 'soldier', 5, 5)]
    expect(authorize(s, { type: 'move', ids: [mine.id, foe.id], tx: 5, ty: 5, queue: true }, 0)).toEqual({ type: 'move', ids: [mine.id], tx: 5, ty: 5, queue: true })
    expect(authorize(s, { type: 'attack', ids: [mine.id], targetId: mine.id, queue: true }, 0)).toBe(null)
  })
})

describe('fronta ve zprávě od klienta', () => {
  it('projde jen u rozkazů jednotkám a jen jako true', () => {
    const move = { type: 'move', ids: [1], tx: 5, ty: 5 }
    expect(parseCommand({ ...move, queue: true })).toEqual({ ...move, queue: true })
    expect(parseCommand({ ...move, type: 'patrol', queue: true })).toEqual({ ...move, type: 'patrol', queue: true })
    for (const queue of [false, 1, 'ano', null, []]) expect(parseCommand({ ...move, queue })).toBe(null)
    expect(parseCommand({ type: 'stop', ids: [1], queue: true })).toBe(null)
    expect(parseCommand({ type: 'demolish', id: 1, queue: true })).toBe(null)
  })
})

describe('hlídka', () => {
  it('chodí mezi svým místem a cílem pořád dokola', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 5)
    applyCommand(s, { type: 'patrol', ids: [m.id], tx: 12, ty: 5 })
    expect(visits(s, m, [[12, 5], [2, 5], [12, 5], [2, 5]])).toBe(true)
    expect(m.task).toBe('patrol')
  })

  it('cestou se pustí do nepřítele a pak se vrátí na trasu', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'champion', 2, 5)
    const foe = spawn(s, 1, 'villager', 7, 8)
    applyCommand(s, { type: 'patrol', ids: [m.id], tx: 12, ty: 5 })
    run(s, 8)
    expect(entityById(s, foe.id)).toBe(undefined)
    expect(visits(s, m, [[12, 5], [2, 5]])).toBe(true)
  })

  it('s dalším rozkazem ve frontě skončí na nejbližším konci trasy', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 5)
    applyCommand(s, { type: 'patrol', ids: [m.id], tx: 12, ty: 5 })
    applyCommand(s, { type: 'move', ids: [m.id], tx: 12, ty: 15, queue: true })
    expect(visits(s, m, [[12, 5], [12, 15]], 15)).toBe(true)
    run(s, 1)
    expect(m.task).toBe('idle')
  })

  it('kam se nedá dojít, tam hlídka stojí a nehledá cestu pořád dokola', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 5)
    applyCommand(s, { type: 'patrol', ids: [m.id], tx: 2, ty: 5 })
    run(s, 1)
    expect(m.task).toBe('idle')
  })
})

describe('fronta po síti', () => {
  it('majitel ji dostane i s tím, co zrovna plní, soupeř ne', () => {
    const s = emptyGame()
    const m = spawn(s, 0, 'soldier', 2, 2)
    const foe = spawn(s, 1, 'house', 12, 12)
    applyCommand(s, { type: 'move', ids: [m.id], tx: 10, ty: 2, queue: true })
    applyCommand(s, { type: 'attack', ids: [m.id], targetId: foe.id, queue: true })
    applyCommand(s, { type: 'patrol', ids: [m.id], tx: 3, ty: 9, queue: true })
    const seenBy = (me: number): Entity => {
      const copy = createState(emptyGame().map)
      new SnapshotDecoder(me).apply(copy, JSON.parse(JSON.stringify(new SnapshotEncoder(me).encode(s))))
      return entityById(copy, m.id)!
    }
    expect(seenBy(0).plan).toEqual([{ type: 'attack', targetId: foe.id }, { type: 'patrol', tx: 3, ty: 9 }])
    expect(seenBy(0).goal).toEqual({ type: 'move', tx: 10, ty: 2 })
    expect([seenBy(1).plan, seenBy(1).goal]).toEqual([[], null])
  })
})
