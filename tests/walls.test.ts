import { describe, expect, it } from 'vitest'
import { BUILDINGS } from '@shared/data/buildings'
import { Entity, GameState, entityById, popUsed, spawn } from '@shared/sim/state'
import { applyCommand, lineTiles, siteFree, step } from '@shared/sim/step'
import { quote } from '@shared/sim/market'
import { parseCommand } from '../server/src/validate'
import { authorize } from '../server/src/authorize'
import { emptyGame, run } from './helpers'

const rich = (s: GameState): void => s.players.forEach((p) => Object.assign(p, { wood: 9999, food: 9999, gold: 9999, stone: 9999 }))
/** Zeď přes celou mapu na sloupci x, na řádku gateY je brána. */
const wall = (s: GameState, x: number, gateY = -1): void => {
  for (let y = 0; y < s.map.size; y++) spawn(s, 0, y === gateY ? 'gate' : 'stoneWall', x, y)
}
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
