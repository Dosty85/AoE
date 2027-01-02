import { describe, expect, it } from 'vitest'
import { BUILDINGS } from '@shared/data/buildings'
import { explore, groundOf, straightPath } from '@shared/sim/pathfinding'
import { Axis, Entity, GameState, Vec, entityById, footprintDist, footprintTiles, popUsed, spawn } from '@shared/sim/state'
import { applyCommand, gateAxis, lineTiles, siteFree, step } from '@shared/sim/step'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { quote } from '@shared/sim/market'
import { parseCommand } from '../server/src/validate'
import { authorize } from '../server/src/authorize'
import { befriend, emptyGame, freeGame, putResource, run } from './helpers'

const rich = (s: GameState): void => s.players.forEach((p) => Object.assign(p, { wood: 9999, food: 9999, gold: 9999, stone: 9999 }))
/** Zeď přes celou mapu na sloupci x, na řádku gateY je brána. */
const wall = (s: GameState, x: number, gateY = -1): void => {
  for (let y = 0; y < s.map.size; y++) if (gateY < 0 || Math.abs(y - gateY) > 1) spawn(s, 0, 'stoneWall', x, y)
  if (gateY >= 0) spawn(s, 0, 'gate', x, gateY, 0, 'y')
}
const AXES: Axis[] = ['x', 'y']
const spot = (axis: Axis, along: number, across: number): Vec => (axis === 'x' ? { x: along, y: across } : { x: across, y: along })
const move = (s: GameState, e: Entity, tx: number, ty: number): void => applyCommand(s, { type: 'move', ids: [e.id], tx, ty })

describe('B-01: farma', () => {
  it('jeden sedlák na pole, jídlo nosí do mlýna a po poli se dá chodit', () => {
    const s = emptyGame()
    spawn(s, 0, 'mill', 5, 8)
    const farms = [spawn(s, 0, 'farm', 5, 5), spawn(s, 0, 'farm', 9, 5)]
    const men = [spawn(s, 0, 'villager', 5, 10), spawn(s, 0, 'villager', 6, 10), spawn(s, 0, 'villager', 7, 10)]
    applyCommand(s, { type: 'gather', ids: men.map((e) => e.id), gx: 5, gy: 5 })
    expect(men.map((e) => e.gather?.farm)).toEqual([farms[0].id, farms[1].id, undefined])
    const before = s.players[0].food
    run(s, 30)
    expect(s.players[0].food).toBeGreaterThan(before + 20)
    expect(men[0].act === 'forage' || men[0].act === 'walk').toBe(true)
    const walker = spawn(s, 1, 'villager', 5, 2)
    move(s, walker, 5, 6)
    run(s, 4)
    expect(Math.round(walker.y)).toBe(6)
  })

  it('prázdné pole se za dřevo oseje samo, bez dřeva sedlák počká', () => {
    const s = emptyGame()
    spawn(s, 0, 'mill', 5, 8)
    const farm = spawn(s, 0, 'farm', 5, 5)
    const v = spawn(s, 0, 'villager', 5, 5)
    s.players[0].wood = 0
    farm.food = 3
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 5, gy: 5 })
    run(s, 10)
    expect([farm.food, v.task, v.act]).toEqual([0, 'gather', 'idle'])
    s.players[0].wood = 60
    run(s, 2)
    expect([s.players[0].wood, v.act]).toEqual([0, 'forage'])
    expect(farm.food).toBeGreaterThan(170)
  })

  it('kdo pole dostaví, hned ho obdělává, a přes pole se nestaví', () => {
    const s = emptyGame()
    rich(s)
    spawn(s, 0, 'mill', 5, 8)
    const v = spawn(s, 0, 'villager', 5, 5)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'farm', gx: 5, gy: 5 })
    run(s, 8)
    expect(v.task).toBe('gather')
    expect(siteFree(s, 0, 'house', 6, 6)).toBe(false)
    s.entities.find((e) => e.kind === 'farm')!.hp = 0
    run(s, 0.1)
    expect(siteFree(s, 0, 'house', 6, 6)).toBe(true)
  })
})

describe('B-02: zdi a brány', () => {
  it('zeď drží všechny, brána pustí jen majitele', () => {
    const s = emptyGame()
    wall(s, 10, 10)
    const [mine, foe] = [spawn(s, 0, 'villager', 5, 5), spawn(s, 1, 'villager', 5, 7)]
    move(s, mine, 15, 5)
    move(s, foe, 15, 7)
    run(s, 12)
    expect(mine.x).toBe(15)
    expect(foe.x).toBeLessThan(10)
  })

  it('šikmá řada je neprůchozí', () => {
    expect(lineTiles(2, 2, 5, 3)).toEqual([{ gx: 2, gy: 2 }, { gx: 3, gy: 3 }, { gx: 4, gy: 3 }, { gx: 5, gy: 3 }])
    const s = emptyGame()
    for (const { gx, gy } of lineTiles(0, 19, 19, 0)) spawn(s, 0, 'palisadeWall', gx, gy)
    const v = spawn(s, 0, 'villager', 3, 3)
    move(s, v, 17, 17)
    run(s, 12)
    expect(v.x + v.y).toBeLessThan(19)
  })

  it('řada se postaví jedním příkazem, dokud je za co, a stavitel ji dodělá celou', () => {
    const s = emptyGame()
    s.players[0].wood = 3 * 6 + 1
    const v = spawn(s, 0, 'villager', 5, 5)
    applyCommand(s, { type: 'buildLine', player: 0, ids: [v.id], kind: 'palisadeWall', gx: 4, gy: 8, tx: 14, ty: 8 })
    const line = s.entities.filter((e) => e.kind === 'palisadeWall')
    expect(line.map((e) => e.x)).toEqual([4, 5, 6, 7, 8, 9])
    run(s, 30)
    expect(line.every((e) => e.buildLeft === 0)).toBe(true)
    expect(s.players[0].wood).toBe(1)
  })

  it('brána nahradí vlastní dílek zdi', () => {
    const s = emptyGame()
    rich(s)
    wall(s, 10)
    const v = spawn(s, 0, 'villager', 8, 5)
    expect(siteFree(s, 1, 'palisadeGate', 10, 5)).toBe(false)
    applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'palisadeGate', gx: 10, gy: 5 })
    run(s, 15)
    expect(s.entities.filter((e) => e.x === 10 && e.y === 5).map((e) => [e.kind, e.buildLeft])).toEqual([['palisadeGate', 0]])
    move(s, v, 15, 5)
    run(s, 6)
    expect(v.x).toBe(15)
  })

  it.each(AXES)('brána podél %s má tři dlaždice, každou projde majitel a žádnou nepřítel', (axis) => {
    const s = emptyGame()
    for (let i = 0; i < 20; i++) if (Math.abs(i - 10) > 1) spawn(s, 0, 'stoneWall', spot(axis, i, 10).x, spot(axis, i, 10).y)
    const gate = spawn(s, 0, 'gate', 10, 10, 0, axis)
    expect(footprintTiles(gate)).toEqual([9, 10, 11].map((i) => spot(axis, i, 10)))
    const from = (i: number, across: number): number => footprintDist(gate, spot(axis, i, across).x, spot(axis, i, across).y)
    expect([from(9, 10), from(11, 11), from(12, 10), from(10, 12)]).toEqual([0, 1, 1, 2])
    for (const i of [9, 10, 11]) {
      const [a, b] = [spot(axis, i, 8), spot(axis, i, 12)]
      expect(straightPath(groundOf(s.map, 0), a, b)).toHaveLength(4)
      expect(straightPath(groundOf(s.map, 1), a, b)).toBe(null)
    }
    const men = [0, 1].flatMap((owner) => [9, 10, 11].map((i) => spawn(s, owner, 'villager', spot(axis, i, 7 - owner).x, spot(axis, i, 7 - owner).y)))
    men.forEach((e, k) => move(s, e, spot(axis, 9 + (k % 3), 13).x, spot(axis, 9 + (k % 3), 13).y))
    run(s, 12)
    expect(men.map((e) => (axis === 'x' ? e.y : e.x) > 10)).toEqual([true, true, true, false, false, false])
  })

  it.each(AXES)('do zdi podél %s jde brána přes dílky i volná místa, zaplatí se jen ona', (axis) => {
    for (const walls of [[7, 8, 9, 10, 11, 12, 13], [10, 11, 12], [9, 12], [8, 12], [12]]) {
      const s = emptyGame()
      rich(s)
      for (const i of walls) spawn(s, 0, 'stoneWall', spot(axis, i, 10).x, spot(axis, i, 10).y)
      const v = spawn(s, 0, 'villager', 5, 5)
      const at = `${walls}`
      expect([gateAxis(s, 0, 10, 10), siteFree(s, 0, 'gate', 10, 10)], at).toEqual([axis, true])
      s.players[0].age = 'feudal'
      applyCommand(s, { type: 'build', player: 0, ids: [v.id], kind: 'gate', gx: 10, gy: 10 })
      expect(s.entities.filter((e) => e.kind === 'gate').map((e) => [e.x, e.y, e.axis]), at).toEqual([[10, 10, axis]])
      expect(s.entities.filter((e) => e.kind === 'stoneWall').map((e) => (axis === 'x' ? e.x : e.y)), at).toEqual(walls.filter((i) => Math.abs(i - 10) > 1))
      expect(s.players[0].stone, at).toBe(9999 - BUILDINGS.gate.cost.stone!)
      expect([8, 9, 10, 11, 12].map((i) => s.map.tiles[spot(axis, i, 10).y * 20 + spot(axis, i, 10).x].gate), at).toEqual([undefined, 0, 0, 0, undefined])
    }
  })

  it.each(AXES)('podél %s bránu zastaví překážka na kterékoli dlaždici', (axis) => {
    const blocks: ((s: GameState, at: Vec) => void)[] = [
      (s, { x, y }) => putResource(s.map, x, y, 'wood'),
      (s, { x, y }) => spawn(s, 0, 'house', x, y),
      (s, { x, y }) => spawn(s, 1, 'stoneWall', x, y),
      (s, { x, y }) => spawn(s, 1, 'soldier', x, y),
    ]
    for (const block of blocks) for (const i of [9, 10, 11]) {
      const s = emptyGame()
      rich(s)
      for (const k of [7, 8, 9, 10, 11, 12, 13]) if (k !== i) spawn(s, 0, 'palisadeWall', spot(axis, k, 10).x, spot(axis, k, 10).y)
      block(s, spot(axis, i, 10))
      const before = s.entities.length
      expect(siteFree(s, 0, 'palisadeGate', 10, 10), `${i}`).toBe(false)
      applyCommand(s, { type: 'build', player: 0, ids: [], kind: 'palisadeGate', gx: 10, gy: 10 })
      expect([s.entities.length, s.players[0].wood], `${i}`).toEqual([before, 9999])
    }
  })

  it('brána v šikmé zdi nenechá mezeru a zbořená uvolní všechny tři dlaždice', () => {
    const s = emptyGame()
    rich(s)
    for (const { gx, gy } of lineTiles(0, 19, 19, 0)) spawn(s, 0, 'palisadeWall', gx, gy)
    applyCommand(s, { type: 'build', player: 0, ids: [], kind: 'palisadeGate', gx: 10, gy: 9 })
    const gate = s.entities.find((e) => e.kind === 'palisadeGate')!
    const across = (owner: number): boolean => explore(groundOf(s.map, owner), 3, 3, (x, y) => x === 17 && y === 17).end >= 0
    expect([across(0), across(1)]).toEqual([true, false])
    applyCommand(s, { type: 'demolish', id: gate.id })
    run(s, 0.1)
    for (const { x, y } of footprintTiles(gate)) expect(s.map.tiles[y * 20 + x]).toMatchObject({ blocked: false, built: false, gate: undefined })
    expect(across(1)).toBe(true)
  })

  it('klient zná natočení brány a blokuje stejné dlaždice', () => {
    const s = emptyGame()
    wall(s, 10, 10)
    const [encoder, decoder, seen] = [new SnapshotEncoder(1), new SnapshotDecoder(1), emptyGame()]
    const sync = (): void => decoder.apply(seen, JSON.parse(JSON.stringify(encoder.encode(s))))
    const marks = (g: GameState) => g.map.tiles.map((t) => [t.blocked, t.gate])
    sync()
    expect(seen.entities.find((e) => e.kind === 'gate')!.axis).toBe('y')
    expect(marks(seen)).toEqual(marks(s))
    s.entities.find((e) => e.kind === 'gate')!.hp = 0
    run(s, 0.1)
    sync()
    expect(marks(seen)).toEqual(marks(s))
  })

  it('útok za pochodu se přes zeď prokope', () => {
    const s = emptyGame()
    for (let y = 0; y < 20; y++) spawn(s, 1, 'palisadeWall', 10, y)
    const target = spawn(s, 1, 'house', 13, 10)
    const men = Array.from({ length: 5 }, (_, i) => spawn(s, 0, 'soldier', 5, 8 + i))
    applyCommand(s, { type: 'attackMove', ids: men.map((e) => e.id), tx: 13, ty: 12 })
    run(s, 100)
    expect(target.hp).toBeLessThan(target.maxHp)
  })
})

describe('zámek brány', () => {
  const lock = (s: GameState, gate: Entity, on = true): void => applyCommand(s, { type: 'lock', id: gate.id, on })
  const barrier = (s: GameState, axis: Axis, kind: 'gate' | 'palisadeGate' = 'gate'): Entity => {
    for (let i = 0; i < s.map.size; i++) if (Math.abs(i - 10) > 1) spawn(s, 0, 'stoneWall', spot(axis, i, 10).x, spot(axis, i, 10).y)
    return spawn(s, 0, kind, 10, 10, 0, axis)
  }
  const across = (axis: Axis, e: Entity): number => (axis === 'x' ? e.y : e.x)
  const send = (s: GameState, e: Entity, axis: Axis, along: number, to: number): void => move(s, e, spot(axis, along, to).x, spot(axis, along, to).y)

  it.each(AXES)('zamčenou podél %s neprojde majitel, spojenec ani nepřítel, odemčenou zase majitel a spojenec', (axis) => {
    const s = freeGame(3)
    s.entities = []
    const size = s.map.size
    s.map.tiles.forEach((t) => Object.assign(t, { blocked: false, built: false }))
    befriend(s, 0, 1)
    const gate = barrier(s, axis)
    const passes = (owner: number): boolean[] => [9, 10, 11].map((i) => !!straightPath(groundOf(s.map, owner), spot(axis, i, 8), spot(axis, i, 12)))
    const all = (on: boolean): boolean[] => [on, on, on]
    expect([0, 1, 2].map(passes)).toEqual([all(true), all(true), all(false)])
    lock(s, gate)
    expect([0, 1, 2].map(passes)).toEqual([all(false), all(false), all(false)])
    expect(footprintTiles(gate).map(({ x, y }) => s.map.tiles[y * size + x])).toMatchObject(Array(3).fill({ blocked: true, gate: 0, locked: true }))
    lock(s, gate, false)
    expect([0, 1, 2].map(passes)).toEqual([all(true), all(true), all(false)])
  })

  it.each(AXES)('kdo jde přes bránu podél %s, před zamčenou zastaví a po odemčení ho další rozkaz pustí', (axis) => {
    const s = emptyGame()
    const gate = barrier(s, axis)
    const men = [9, 10, 11].map((i) => spawn(s, 0, 'villager', spot(axis, i, 4).x, spot(axis, i, 4).y))
    for (const e of men) send(s, e, axis, 10, 16)
    run(s, 1)
    lock(s, gate)
    for (const e of men) expect(e.path.some((p) => footprintDist(gate, p.x, p.y) === 0)).toBe(false)
    run(s, 15)
    expect(men.map((e) => across(axis, e) < 10 && !e.path.length)).toEqual([true, true, true])
    lock(s, gate, false)
    for (const e of men) send(s, e, axis, 10, 16)
    run(s, 12)
    expect(men.every((e) => across(axis, e) > 10)).toBe(true)
  })

  it('komu zbývá jiná cesta, ten zamčenou bránu obejde', () => {
    const s = emptyGame()
    for (let y = 4; y < 17; y++) if (Math.abs(y - 10) > 1) spawn(s, 0, 'stoneWall', 10, y)
    const gate = spawn(s, 0, 'gate', 10, 10, 0, 'y')
    const v = spawn(s, 0, 'villager', 5, 10)
    move(s, v, 15, 10)
    run(s, 0.5)
    lock(s, gate)
    run(s, 25)
    expect([Math.round(v.x), Math.round(v.y)]).toEqual([15, 10])
  })

  it.each(AXES)('kdo stojí v bráně podél %s, vyjde tam, kam šel, jinak na bližší stranu', (axis) => {
    for (const [along, start, to, side] of [[9, 9.8, 15, 1], [11, 10.2, 4, -1], [10, 9.7, null, -1], [10, 10.3, null, 1]] as const) {
      const s = emptyGame()
      const gate = barrier(s, axis)
      const v = spawn(s, 0, 'villager', spot(axis, along, start).x, spot(axis, along, start).y)
      if (to !== null) send(s, v, axis, along, to)
      lock(s, gate)
      const at = `${along} ${start} ${to}`
      run(s, 8)
      expect(Math.sign(across(axis, v) - 10), at).toBe(side)
      expect([s.map.tiles[Math.round(v.y) * 20 + Math.round(v.x)].blocked, v.path.length], at).toEqual([false, 0])
      if (to !== null) expect(Math.round(across(axis, v)), at).toBe(to)
      send(s, v, axis, along, side > 0 ? 17 : 3)
      run(s, 8)
      expect(Math.round(across(axis, v)), at).toBe(side > 0 ? 17 : 3)
    }
  })

  it('skupina v bráně se nerozpadne na obě strany zdi', () => {
    const s = emptyGame()
    const gate = barrier(s, 'x')
    const men = [[9, 9], [10, 9], [9, 10], [10, 10], [11, 10], [10, 11]].map(([x, y]) => spawn(s, 0, 'soldier', x, y))
    applyCommand(s, { type: 'move', ids: men.map((e) => e.id), tx: 10, ty: 16 })
    lock(s, gate)
    run(s, 12)
    expect(men.map((e) => e.y > 10)).toEqual([false, false, true, true, true, true])
    for (const e of men) expect(s.map.tiles[Math.round(e.y) * 20 + Math.round(e.x)].blocked).toBe(false)
  })

  it('vesničan odříznutý od skladu nebo od suroviny zůstane volný a neprojde', () => {
    const s = emptyGame()
    const gate = barrier(s, 'x')
    spawn(s, 0, 'lumberCamp', 10, 5)
    putResource(s.map, 10, 15, 'wood')
    const [full, empty] = [spawn(s, 0, 'villager', 9, 14), spawn(s, 0, 'villager', 9, 6)]
    for (const e of [full, empty]) applyCommand(s, { type: 'gather', ids: [e.id], gx: 10, gy: 15 })
    Object.assign(full, { carry: 9, carryKind: 'wood' })
    run(s, 1)
    lock(s, gate)
    run(s, 20)
    expect([full.task, empty.task]).toEqual(['idle', 'idle'])
    expect([full.y > 10, empty.y < 10, full.carry >= 10]).toEqual([true, true, true])
    expect(s.players[0].wood).toBe(emptyGame().players[0].wood)
    lock(s, gate, false)
    applyCommand(s, { type: 'gather', ids: [full.id, empty.id], gx: 10, gy: 15 })
    run(s, 20)
    expect(s.players[0].wood).toBeGreaterThan(emptyGame().players[0].wood)
  })

  it('hlídka a zvon si se zamčenou bránou poradí', () => {
    const s = emptyGame()
    const gate = barrier(s, 'x')
    spawn(s, 0, 'townCenter', 10, 4)
    const [guard, v] = [spawn(s, 0, 'soldier', 5, 7), spawn(s, 0, 'villager', 10, 14)]
    applyCommand(s, { type: 'patrol', ids: [guard.id], tx: 10, ty: 15 })
    run(s, 2)
    lock(s, gate)
    applyCommand(s, { type: 'bell', player: 0, on: true })
    run(s, 20)
    expect([guard.y < 10, v.y > 10, s.entities.includes(v)]).toEqual([true, true, true])
    applyCommand(s, { type: 'bell', player: 0, on: false })
    expect(v.duty).toBe(null)
  })

  it('cizí, rozestavěnou a zbořenou bránu ani jinou budovu zamknout nejde', () => {
    const s = emptyGame()
    const [mine, site, dead, house] = [spawn(s, 0, 'gate', 5, 5), spawn(s, 0, 'palisadeGate', 5, 9, 20), spawn(s, 0, 'gate', 5, 13), spawn(s, 0, 'house', 12, 12)]
    dead.hp = 0
    for (const e of [site, dead, house]) lock(s, e)
    lock(s, { ...mine, id: 999 })
    expect([mine, site, dead, house].map((e) => e.locked)).toEqual([false, false, false, false])
    const cmd = { type: 'lock', id: mine.id, on: true }
    expect(authorize(s, parseCommand(cmd)!, 0)).toEqual(cmd)
    expect(authorize(s, parseCommand(cmd)!, 1)).toBe(null)
    for (const bad of [{ ...cmd, on: 1 }, { ...cmd, id: 'x' }, { ...cmd, queue: true }]) expect(parseCommand(bad)).toBe(null)
  })

  it('zámek přijde majiteli a spojenci i po novém připojení, nepříteli nikdy', () => {
    const s = freeGame(3)
    befriend(s, 0, 1)
    const gate = spawn(s, 0, 'palisadeGate', 20, 20, 0, 'y')
    const join = (me: number) => {
      const [encoder, decoder, state] = [new SnapshotEncoder(me), new SnapshotDecoder(me), freeGame(3)]
      let text = ''
      const sync = (): string => (decoder.apply(state, JSON.parse((text = JSON.stringify(encoder.encode(s))))), text)
      return { sync, sees: () => [state.entities.find((e) => e.id === gate.id)!.locked, !!state.map.tiles[20 * 40 + 20].locked] }
    }
    const [own, ally, foe] = [join(0), join(1), join(2)]
    for (const c of [own, ally, foe]) c.sync()
    lock(s, gate)
    own.sync()
    ally.sync()
    expect(JSON.parse(foe.sync())).not.toHaveProperty('set')
    expect([own, ally, foe].map((c) => c.sees())).toEqual([[true, true], [true, true], [false, false]])
    const late = [join(0), join(1), join(2)]
    for (const c of late) c.sync()
    expect(late.map((c) => c.sees()[0])).toEqual([true, true, false])
    lock(s, gate, false)
    own.sync()
    expect(own.sees()).toEqual([false, false])
  })
})

describe('B-03: posádka', () => {
  it('schovaní jsou v bezpečí, počítají se do populace a přidají věži šípy', () => {
    const s = emptyGame()
    const tower = spawn(s, 0, 'watchTower', 10, 10)
    const men = Array.from({ length: 7 }, (_, i) => spawn(s, 0, 'archer', 5 + i, 12))
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: tower.id })
    run(s, 6)
    expect([tower.garrison.length, popUsed(s, 0)]).toEqual([5, 7])
    const left = men.filter((e) => s.entities.includes(e))
    expect(left.map((e) => e.task)).toEqual(['idle', 'idle'])
    for (const e of left) e.hp = 0
    spawn(s, 1, 'villager', 14, 10)
    run(s, 0.1)
    expect(s.shots).toHaveLength(BUILDINGS.watchTower.maxArrows)
    const hidden = tower.garrison
    applyCommand(s, { type: 'ungarrison', id: tower.id })
    expect(tower.garrison).toEqual([])
    const ids = s.entities.map((e) => e.id)
    expect(ids).toEqual([...ids].sort((a, b) => a - b))
    for (const e of hidden) expect(entityById(s, e.id)).toBe(e)
  })

  it('po zboření vyjdou ven, stroje a jízda do vozu nesmí', () => {
    const s = emptyGame()
    const ram = spawn(s, 0, 'batteringRam', 10, 10)
    const all = (['soldier', 'knight', 'mangonel'] as const).map((k, i) => spawn(s, 0, k, 8, 8 + i))
    applyCommand(s, { type: 'garrison', ids: all.map((e) => e.id), targetId: ram.id })
    run(s, 4)
    expect(ram.garrison.map((e) => e.kind)).toEqual(['soldier'])
    move(s, ram, 15, 10)
    run(s, 5)
    ram.hp = 0
    step(s, 0.05)
    expect(s.entities).toContain(all[0])
    expect(Math.abs(all[0].x - ram.x)).toBeLessThanOrEqual(1)
  })
})

describe('B-04: tržiště', () => {
  it('nákup zdraží, prodej zlevní, bez tržiště nic', () => {
    const s = emptyGame()
    const p = s.players[0]
    Object.assign(p, { gold: 200, wood: 300 })
    applyCommand(s, { type: 'trade', player: 0, goods: 'food', buy: true })
    expect(p.gold).toBe(200)
    spawn(s, 0, 'market', 5, 5)
    const food = p.food
    applyCommand(s, { type: 'trade', player: 0, goods: 'food', buy: true })
    expect([p.gold, p.food, s.prices.food, quote(s, 'food', true)]).toEqual([70, food + 100, 103, 133])
    applyCommand(s, { type: 'trade', player: 0, goods: 'food', buy: true })
    expect(p.gold).toBe(70)
    applyCommand(s, { type: 'trade', player: 0, goods: 'wood', buy: false })
    expect([p.gold, p.wood, s.prices.wood]).toEqual([140, 200, 97])
  })
})

describe('nové příkazy na serveru', () => {
  it('ověří se tvar i vlastnictví', () => {
    const s = emptyGame()
    const [tower, man] = [spawn(s, 0, 'watchTower', 5, 5), spawn(s, 1, 'archer', 8, 8)]
    const line = { type: 'buildLine', ids: [], kind: 'stoneWall', gx: 1, gy: 1, tx: 4, ty: 1 }
    expect(authorize(s, parseCommand(line)!, 1)).toMatchObject({ player: 1 })
    expect(parseCommand({ ...line, tx: 0.5 })).toBe(null)
    expect(parseCommand({ type: 'trade', goods: 'gold', buy: true })).toBe(null)
    expect(authorize(s, parseCommand({ type: 'trade', goods: 'food', buy: true, player: 0 })!, 1)).toMatchObject({ player: 1 })
    expect(authorize(s, parseCommand({ type: 'garrison', ids: [man.id], targetId: tower.id })!, 1)).toBe(null)
    expect(authorize(s, parseCommand({ type: 'ungarrison', id: tower.id })!, 1)).toBe(null)
  })
})
