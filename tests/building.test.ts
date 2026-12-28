import { describe, expect, it } from 'vitest'
import { BUILDING_COST, BUILD_TIME } from '@shared/constants'
import { BUILDINGS } from '@shared/data/buildings'
import { Entity, GameState, buildProgress, isUnit, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { tileAt } from '@shared/types'
import { emptyGame, putResource, run } from './helpers'

const place = (s: GameState, ids: number[], kind: 'house' | 'barracks' | 'lumberCamp', gx: number, gy: number): Entity => {
  applyCommand(s, { type: 'build', ids, player: 0, kind, gx, gy })
  return s.entities[s.entities.length - 1]
}
const timeToBuild = (crew: number): number => {
  const s = emptyGame()
  const ids = Array.from({ length: crew }, (_, i) => spawn(s, 0, 'villager', 3 + i, 8).id)
  const b = place(s, ids, 'barracks', 5, 5)
  for (let t = 0; t < 60; t += 0.05) {
    step(s, 0.05)
    if (b.buildLeft <= 0) return t
  }
  return Infinity
}

describe('H-03: stavění', () => {
  it('A14: budova se bez vesničana nepostaví', () => {
    const s = emptyGame()
    const b = place(s, [], 'house', 5, 5)
    run(s, 30)
    expect(b.buildLeft).toBe(BUILD_TIME.house)
  })

  it('víc stavitelů staví rychleji, každý další o třetinu', () => {
    const [one, two, four] = [1, 2, 4].map(timeToBuild)
    expect(one).toBeGreaterThan(BUILD_TIME.barracks)
    expect(one).toBeLessThan(BUILD_TIME.barracks + 3)
    expect(two / one).toBeGreaterThan(0.7)
    expect(two / one).toBeLessThan(0.85)
    expect(four / one).toBeLessThan(0.6)
  })

  it('přerušená stavba počká a jde dokončit', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 3, 8)
    const b = place(s, [v.id], 'barracks', 5, 5)
    run(s, 8)
    applyCommand(s, { type: 'move', ids: [v.id], tx: 15, ty: 15 })
    const half = buildProgress(b)
    expect(half).toBeGreaterThan(0.2)
    run(s, 10)
    expect(buildProgress(b)).toBe(half)
    applyCommand(s, { type: 'assist', ids: [v.id], buildingId: b.id })
    run(s, 25)
    expect([b.buildLeft, b.hp]).toEqual([0, b.maxHp])
  })

  it('bez určených stavitelů přijde nejbližší, přednostně nečinný', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 15, 15)
    putResource(s.map, 4, 3, 'wood')
    const busy = spawn(s, 0, 'villager', 5, 4)
    const idle = spawn(s, 0, 'villager', 10, 5)
    applyCommand(s, { type: 'gather', ids: [busy.id], gx: 4, gy: 3 })
    const b = place(s, [], 'house', 6, 6)
    expect([busy.task, idle.site]).toEqual(['gather', b.id])
  })

  it('kdo stavěl místo těžby, se k ní vrátí', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 15, 15)
    putResource(s.map, 4, 3, 'wood')
    const v = spawn(s, 0, 'villager', 5, 4)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 4, gy: 3 })
    place(s, [], 'house', 7, 6)
    expect(v.task).toBe('build')
    run(s, BUILD_TIME.house + 4)
    expect([v.task, v.gather]).toEqual(['gather', { gx: 4, gy: 3, kind: 'wood' }])
  })

  it('po dokončení jde na další staveniště, od skladu rovnou těžit', () => {
    const s = emptyGame(30)
    s.players[0].wood = 1000
    putResource(s.map, 16, 5, 'wood')
    const v = spawn(s, 0, 'villager', 4, 5)
    const camp = place(s, [v.id], 'lumberCamp', 14, 5)
    const house = place(s, [v.id], 'house', 6, 5)
    run(s, 40)
    expect([house.buildLeft, camp.buildLeft]).toEqual([0, 0])
    expect(v.task).toBe('gather')
    const { wood } = s.players[0]
    run(s, 20)
    expect(s.players[0].wood).toBeGreaterThan(wood)
  })

  it('oprava stojí část ceny a skončí na plném zdraví', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 3, 5)
    const b = spawn(s, 0, 'house', 5, 5)
    b.hp = b.maxHp / 2
    const { wood } = s.players[0]
    applyCommand(s, { type: 'assist', ids: [v.id], buildingId: b.id })
    run(s, 30)
    expect(b.hp).toBe(b.maxHp)
    expect(wood - s.players[0].wood).toBeCloseTo(BUILDING_COST.house.wood! / 4, 1)
    expect(v.task).toBe('idle')
  })

  it('oprava bez surovin se zastaví', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 3, 5)
    const b = spawn(s, 0, 'house', 5, 5)
    b.hp = 10
    s.players[0].wood = 0
    applyCommand(s, { type: 'assist', ids: [v.id], buildingId: b.id })
    run(s, 5)
    expect([b.hp, v.task, s.players[0].wood]).toEqual([10, 'idle', 0])
  })
})

describe('N-05: stavba a jednotky', () => {
  it('na cizí jednotku stavět nejde, vlastní uhne', () => {
    const s = emptyGame()
    spawn(s, 1, 'villager', 5, 5)
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'barracks', gx: 5, gy: 5 })
    expect(s.entities.length).toBe(1)
    const own = [[11, 11], [12, 12], [13, 12]].map(([x, y]) => spawn(s, 0, 'soldier', x, y))
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'barracks', gx: 12, gy: 12 })
    expect(s.entities.length).toBe(5)
    run(s, 2)
    for (const e of own) expect(tileAt(s.map, Math.round(e.x), Math.round(e.y))!.blocked).toBe(false)
  })

  it('i zastavená uvnitř staveniště vyjde ven', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'soldier', 12, 12)
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'barracks', gx: 12, gy: 12 })
    applyCommand(s, { type: 'stop', ids: [v.id] })
    run(s, 2)
    expect(tileAt(s.map, Math.round(v.x), Math.round(v.y))!.blocked).toBe(false)
  })

  it('kdo má cestu přes novou budovu, obejde ji', () => {
    const s = emptyGame(30)
    spawn(s, 0, 'townCenter', 26, 26) // bez něj by hráč 0 hned prohrál a nestavěl
    const v = spawn(s, 1, 'villager', 2, 10)
    applyCommand(s, { type: 'move', ids: [v.id], tx: 17, ty: 10 })
    run(s, 0.5)
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'barracks', gx: 10, gy: 10 })
    expect(s.entities.some((e) => e.kind === 'barracks')).toBe(true)
    for (let i = 0; i < 200; i++) {
      step(s, 0.05)
      expect(tileAt(s.map, Math.round(v.x), Math.round(v.y))!.blocked).toBe(false)
    }
    expect([v.x, v.y]).toEqual([17, 10])
  })

  it('v živém zápase nikdo nezůstane uvnitř budovy', () => {
    const s = emptyGame(40)
    s.players[0].wood = 100000
    spawn(s, 0, 'townCenter', 20, 20)
    const crowd = Array.from({ length: 40 }, (_, i) => spawn(s, 0, 'villager', 5 + (i % 8), 5 + Math.floor(i / 8)))
    for (let k = 0; k < 30; k++) {
      const [gx, gy] = [3 + ((k * 7) % 33), 3 + ((k * 11) % 33)]
      applyCommand(s, { type: 'move', ids: crowd.filter((_, i) => i % 3 === k % 3).map((e) => e.id), tx: gy, ty: gx })
      applyCommand(s, { type: 'build', ids: [crowd[k].id], player: 0, kind: k % 2 ? 'house' : 'barracks', gx, gy })
      run(s, 1)
    }
    run(s, 3)
    expect(s.entities.filter((e) => !isUnit(e.kind)).length).toBeGreaterThan(10)
    const inside = s.entities.filter((e) => isUnit(e.kind) && tileAt(s.map, Math.round(e.x), Math.round(e.y))!.blocked)
    expect(inside.map((e) => [e.x, e.y])).toEqual([])
  })

  it('na brodu se nestaví', () => {
    const s = emptyGame()
    tileAt(s.map, 5, 5)!.terrain = 'shallow'
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'house', gx: 5, gy: 5 })
    expect(s.entities).toEqual([])
  })
})

it('sklad bere jen své suroviny', () => {
  const s = emptyGame()
  spawn(s, 0, 'townCenter', 16, 16)
  spawn(s, 0, 'miningCamp', 5, 5)
  putResource(s.map, 3, 5, 'stone')
  const v = spawn(s, 0, 'villager', 4, 7)
  const { stone } = s.players[0]
  applyCommand(s, { type: 'gather', ids: [v.id], gx: 3, gy: 5 })
  run(s, 11)
  expect(s.players[0].stone).toBe(stone + 10)
  expect(BUILDINGS.miningCamp.drops).not.toContain('wood')
})
