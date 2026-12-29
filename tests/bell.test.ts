import { describe, expect, it } from 'vitest'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { bellRings } from '@shared/sim/bell'
import { Entity, GameState, createState, entityById, spawn } from '@shared/sim/state'
import { applyCommand } from '@shared/sim/step'
import { authorize } from '../server/src/authorize'
import { parseCommand } from '../server/src/validate'
import { emptyGame, putResource, run } from './helpers'

const ring = (s: GameState, on: boolean, player = 0): void => applyCommand(s, { type: 'bell', player, on })

/** Město uprostřed, les vlevo a pár vesničanů, kteří v něm kácejí. */
function town(villagers = 3): { s: GameState; tc: Entity; men: Entity[] } {
  const s = emptyGame(40)
  spawn(s, 1, 'townCenter', 36, 3)
  const tc = spawn(s, 0, 'townCenter', 20, 20)
  for (let y = 10; y < 30; y++) putResource(s.map, 10, y, 'wood')
  const men = Array.from({ length: villagers }, (_, i) => spawn(s, 0, 'villager', 12 + (i % 3), 12 + Math.floor(i / 3)))
  applyCommand(s, { type: 'gather', ids: men.map((e) => e.id), gx: 10, gy: 20 })
  run(s, 6)
  return { s, tc, men }
}

describe('zvon v Town Center', () => {
  it('vesničané se schovají, voják zůstane a druhé zazvonění je vrátí k práci', () => {
    const { s, tc, men } = town()
    const soldier = spawn(s, 0, 'soldier', 13, 25)
    const foreign = spawn(s, 1, 'villager', 30, 30)
    ring(s, true)
    expect(bellRings(s, 0)).toBe(true)
    expect(bellRings(s, 1)).toBe(false)
    run(s, 15)
    expect(tc.garrison.map((e) => e.id)).toEqual(expect.arrayContaining(men.map((e) => e.id)))
    expect([soldier.task, soldier.path.length, foreign.task]).toEqual(['idle', 0, 'idle'])
    ring(s, false)
    expect(bellRings(s, 0)).toBe(false)
    expect(tc.garrison).toEqual([])
    for (const e of men) expect(entityById(s, e.id)).toMatchObject({ task: 'gather', gather: { kind: 'wood' } })
  })

  it('kdo se nevejde, jde do nejbližší jiné budovy, a když není kam, počká u ní', () => {
    const { s, tc, men } = town(24)
    const tower = spawn(s, 0, 'watchTower', 16, 14)
    spawn(s, 0, 'barracks', 14, 18) // do kasáren se před zvonem neutíká
    ring(s, true)
    run(s, 25)
    expect([tc.garrison.length, tower.garrison.length]).toEqual([15, 5])
    const out = men.filter((e) => s.entities.includes(e))
    expect(out).toHaveLength(4)
    for (const e of out) expect(Math.min(...[tc, tower].map((b) => Math.hypot(e.x - b.x, e.y - b.y)))).toBeLessThan(5)
    ring(s, false)
    expect(men.every((e) => e.task === 'gather')).toBe(true)
  })

  it('vrátí se i stavba, pole a rozkazy ve frontě', () => {
    const { s } = town(0)
    const farm = spawn(s, 0, 'farm', 25, 20)
    const site = spawn(s, 0, 'house', 28, 26, 25)
    const [farmer, builder, walker] = [spawn(s, 0, 'villager', 25, 21), spawn(s, 0, 'villager', 26, 26), spawn(s, 0, 'villager', 22, 30)]
    applyCommand(s, { type: 'gather', ids: [farmer.id], gx: 25, gy: 20 })
    applyCommand(s, { type: 'assist', ids: [builder.id], buildingId: site.id })
    applyCommand(s, { type: 'gather', ids: [builder.id], gx: 10, gy: 20, queue: true })
    applyCommand(s, { type: 'move', ids: [walker.id], tx: 30, ty: 35 })
    run(s, 1)
    ring(s, true)
    run(s, 10)
    ring(s, false)
    run(s, 0.1)
    expect(farmer).toMatchObject({ task: 'gather', gather: { farm: farm.id } })
    expect(builder).toMatchObject({ task: 'build', site: site.id, plan: [{ type: 'gather', gx: 10, gy: 20 }] })
    run(s, 15)
    expect(Math.hypot(walker.x - 30, walker.y - 35)).toBeLessThan(1)
  })

  it('když práce mezitím zmizela, najde se nejbližší stejná', () => {
    const { s } = town(0)
    const [a, b] = [spawn(s, 0, 'house', 28, 26, 25), spawn(s, 0, 'house', 28, 30, 25)]
    const builder = spawn(s, 0, 'villager', 26, 26)
    const cutter = spawn(s, 0, 'villager', 12, 20)
    applyCommand(s, { type: 'assist', ids: [builder.id], buildingId: a.id })
    applyCommand(s, { type: 'gather', ids: [cutter.id], gx: 10, gy: 20 })
    run(s, 1)
    const { gx, gy } = cutter.gather!
    ring(s, true)
    run(s, 12)
    a.hp = 0
    a.hurtBy = 1
    Object.assign(s.map.tiles[gy * 40 + gx], { resource: null, amount: 0, blocked: false })
    run(s, 0.1)
    ring(s, false)
    expect(builder).toMatchObject({ task: 'build', site: b.id })
    expect(cutter.gather).toMatchObject({ kind: 'wood' })
    expect([cutter.gather!.gx, cutter.gather!.gy]).not.toEqual([gx, gy])
  })

  it('nový rozkaz platí víc než zvon a po něm se nikdo nevrací', () => {
    const { s, men } = town()
    ring(s, true)
    applyCommand(s, { type: 'move', ids: [men[0].id], tx: 30, ty: 30 })
    run(s, 15)
    ring(s, false)
    expect(men[0].task).toBe('idle')
    expect(men[1].task).toBe('gather')
  })

  it('zazvonit znovu nic nezkazí a bez hotového Town Center to nejde', () => {
    const { s, tc, men } = town()
    ring(s, true)
    run(s, 2)
    ring(s, true)
    run(s, 13)
    ring(s, false)
    expect(men.every((e) => e.task === 'gather')).toBe(true)
    tc.buildLeft = 10
    ring(s, true)
    expect(bellRings(s, 0)).toBe(false)
  })

  it('spadlá budova je vypustí, ale do práce jdou, až když je po poplachu', () => {
    const { s, tc, men } = town()
    spawn(s, 0, 'townCenter', 30, 30)
    ring(s, true)
    run(s, 15)
    tc.hp = 0
    run(s, 1)
    expect(men.every((e) => s.entities.includes(e) && e.task === 'idle')).toBe(true)
    ring(s, false)
    expect(men.every((e) => e.task === 'gather')).toBe(true)
  })

  it('oznámí se jen tomu, kdo zvoní', () => {
    const { s } = town()
    ring(s, true)
    ring(s, false)
    expect(s.news.map((n) => [n.kind, n.player, n.to])).toEqual([['alarm', 0, [0]], ['calm', 0, [0]]])
  })

  it('klient ví, že jeho zvon zvoní, a o cizím nic', () => {
    const { s } = town()
    const [mine, theirs] = [0, 1].map((me) => {
      const [enc, dec, view] = [new SnapshotEncoder(me), new SnapshotDecoder(me), createState(structuredClone(s.map))]
      return { view, sync: () => dec.apply(view, enc.encode(s)) }
    })
    const now = (): boolean[] => [mine, theirs].map((c) => (c.sync(), bellRings(c.view, 0)))
    expect(now()).toEqual([false, false])
    ring(s, true)
    expect(now()).toEqual([true, false])
    run(s, 15)
    expect(now()).toEqual([true, false])
    ring(s, false)
    expect(now()).toEqual([false, false])
  })
})

describe('vypustit jen některé', () => {
  function full(): { s: GameState; tc: Entity; men: Entity[] } {
    const s = emptyGame(30)
    const tc = spawn(s, 0, 'townCenter', 10, 10)
    spawn(s, 1, 'townCenter', 25, 25)
    const men = [spawn(s, 0, 'villager', 12, 10), spawn(s, 0, 'villager', 12, 11), spawn(s, 0, 'soldier', 12, 12)]
    applyCommand(s, { type: 'garrison', ids: men.map((e) => e.id), targetId: tc.id })
    run(s, 3)
    expect(tc.garrison).toHaveLength(3)
    return { s, tc, men }
  }

  it('ven jde jen vybraný, cizí a neznámá čísla nic nedělají', () => {
    const { s, tc, men } = full()
    applyCommand(s, { type: 'ungarrison', id: tc.id, who: [men[1].id, 9999] })
    expect(tc.garrison.map((e) => e.id).sort()).toEqual([men[0].id, men[2].id].sort())
    applyCommand(s, { type: 'ungarrison', id: tc.id })
    expect(tc.garrison).toEqual([])
  })

  it('koho hráč při poplachu vypustí sám, ten jde k práci hned', () => {
    const { s, tc, men } = town()
    ring(s, true)
    run(s, 15)
    applyCommand(s, { type: 'ungarrison', id: tc.id, who: [men[0].id] })
    expect(men[0].task).toBe('gather')
    expect(tc.garrison).toHaveLength(2)
    expect(bellRings(s, 0)).toBe(true)
  })

  it('server příkaz ověří a pustí jen k vlastní budově', () => {
    const { s, tc, men } = full()
    const cmd = parseCommand({ type: 'ungarrison', id: tc.id, who: [men[0].id], navic: 1 })!
    expect(cmd).toEqual({ type: 'ungarrison', id: tc.id, who: [men[0].id] })
    expect(parseCommand({ type: 'ungarrison', id: tc.id, who: 'vsichni' })).toBe(null)
    expect(authorize(s, cmd, 0)).toEqual(cmd)
    expect(authorize(s, cmd, 1)).toBe(null)
    expect(authorize(s, parseCommand({ type: 'bell', on: true, player: 1 })!, 0)).toEqual({ type: 'bell', player: 0, on: true })
    expect(parseCommand({ type: 'bell', on: 'ano' })).toBe(null)
  })
})
