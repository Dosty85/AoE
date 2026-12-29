import { describe, expect, it } from 'vitest'
import { TRAIN_TIME, UNIT_COST } from '@shared/constants'
import { addPlayer, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { authorize } from '../server/src/authorize'
import { emptyGame, putResource, run } from './helpers'

describe('útok za pochodu a stop', () => {
  it('cestou porazí nepřítele a pokračuje k cíli', () => {
    const s = emptyGame(30)
    const a = spawn(s, 0, 'soldier', 3, 10)
    const foe = spawn(s, 1, 'villager', 12, 13)
    applyCommand(s, { type: 'attackMove', ids: [a.id], tx: 24, ty: 10 })
    run(s, 25)
    expect(s.entities).not.toContain(foe)
    expect([a.x, a.y, a.task]).toEqual([24, 10, 'idle'])
  })

  it('obyčejný přesun si nepřítele nevšímá', () => {
    const s = emptyGame(30)
    const a = spawn(s, 0, 'soldier', 3, 10)
    const foe = spawn(s, 1, 'villager', 12, 13)
    applyCommand(s, { type: 'move', ids: [a.id], tx: 24, ty: 10 })
    run(s, 9)
    expect(foe.hp).toBe(foe.maxHp)
  })

  it('stop zruší přesun, těžbu i útok', () => {
    const s = emptyGame()
    putResource(s.map, 15, 5, 'wood')
    const v = spawn(s, 0, 'villager', 2, 5)
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 15, gy: 5 })
    run(s, 1)
    applyCommand(s, { type: 'stop', ids: [v.id] })
    const { x } = v
    run(s, 2)
    expect([v.x, v.task, v.gather]).toEqual([x, 'idle', null])
  })
})

describe('výcvik', () => {
  it('zrušení vrátí celou cenu a zbytek fronty zůstane', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    s.players[0].food = 150
    for (let i = 0; i < 3; i++) applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    run(s, 2)
    applyCommand(s, { type: 'cancelTrain', buildingId: tc.id, index: 0 })
    expect(s.players[0].food).toBe(UNIT_COST.villager.food)
    expect(tc.queue.map((q) => q.left)).toEqual([TRAIN_TIME.villager, TRAIN_TIME.villager])
  })

  it('neplatné pořadí nic neudělá', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    const { food } = s.players[0]
    for (const index of [-1, 1, 99]) applyCommand(s, { type: 'cancelTrain', buildingId: tc.id, index })
    expect([tc.queue.length, s.players[0].food]).toEqual([1, food])
  })

  it('nová jednotka dojde na shromaždiště', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 14, gy: 12 })
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    run(s, 13)
    const v = s.entities.find((e) => e.kind === 'villager')!
    expect([v.x, v.y]).toEqual([14, 12])
  })

  it('shromaždiště na surovině pošle vesničana rovnou těžit', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    putResource(s.map, 11, 5, 'gold')
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 11, gy: 5 })
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    run(s, 9)
    const v = s.entities.find((e) => e.kind === 'villager')!
    expect([v.act, v.carryKind]).toEqual(['mine', 'gold'])
  })

  it('shromaždiště u ovcí pošle vesničany rovnou na maso, i když ovce mezitím popošly', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    const sheep = spawn(s, 0, 'sheep', 9.4, 5.2)
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 10, gy: 5 })
    Object.assign(sheep, { x: 9, y: 9 })
    const food = s.players[0].food - 50
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    run(s, 25)
    const v = s.entities.find((e) => e.kind === 'villager')!
    expect(v.gather).toMatchObject({ animal: sheep.id })
    expect(s.players[0].food).toBeGreaterThan(food)
  })

  it('shromaždiště u cizí ovce nebo živého kance je obyčejné, u srny se loví', () => {
    const rallyAt = (owner: number, kind: 'sheep' | 'boar' | 'deer'): string => {
      const s = emptyGame()
      const tc = spawn(s, 0, 'townCenter', 5, 5)
      spawn(s, 1, 'soldier', 15, 15) // cizí ovci hlídá
      spawn(s, owner, kind, 14, 14)
      applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 14, gy: 14 })
      applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
      run(s, 7)
      return s.entities.find((e) => e.kind === 'villager')!.task
    }
    expect([rallyAt(1, 'sheep'), rallyAt(-1, 'boar'), rallyAt(-1, 'deer')]).toEqual(['idle', 'idle', 'gather'])
  })

  it('když u shromaždiště zvířata došla, vesničan dojde aspoň na místo', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    const sheep = spawn(s, 0, 'sheep', 12, 5)
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 12, gy: 5 })
    s.entities = s.entities.filter((e) => e !== sheep)
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    run(s, 13)
    const v = s.entities.find((e) => e.kind === 'villager')!
    expect([v.x, v.y]).toEqual([12, 5])
  })

  it('shromaždiště na budově samotné se zruší', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 14, gy: 12 })
    applyCommand(s, { type: 'rally', buildingId: tc.id, gx: 6, gy: 5 })
    expect(tc.rally).toBe(null)
  })
})

describe('zboření a vzdání', () => {
  it('za nezačatou stavbu se vrátí celá cena, za hotovou nic', () => {
    const s = emptyGame()
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'house', gx: 5, gy: 5 })
    const site = s.entities[0]
    const { wood } = s.players[0]
    applyCommand(s, { type: 'demolish', id: site.id })
    expect(s.players[0].wood).toBe(wood + 30)
    const done = spawn(s, 0, 'house', 9, 9)
    applyCommand(s, { type: 'demolish', id: done.id })
    step(s, 0.05)
    expect(s.players[0].wood).toBe(wood + 30)
    expect(s.entities).toEqual([])
  })

  it('zboření poslané víckrát v jednom kroku vrátí cenu jen jednou', () => {
    const s = emptyGame()
    applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'house', gx: 5, gy: 5 })
    const { wood } = s.players[0]
    for (let i = 0; i < 5; i++) applyCommand(s, { type: 'demolish', id: s.entities[0].id })
    expect(s.players[0].wood).toBe(wood + 30)
  })

  it('kdo se vzdá, zmizí, a zbylí hrají dál', () => {
    const s = emptyGame(40)
    addPlayer(s)
    for (const [p, x] of [[0, 5], [1, 20], [2, 35]]) {
      spawn(s, p, 'townCenter', x, 5)
      spawn(s, p, 'villager', x, 9)
    }
    applyCommand(s, { type: 'resign', player: 1 })
    run(s, 0.1)
    expect(s.over).toBe(false)
    expect([...new Set(s.entities.map((e) => e.owner))]).toEqual([0, 2])
    applyCommand(s, { type: 'resign', player: 0 })
    run(s, 0.1)
    expect([s.over, s.winners]).toEqual([true, [2]])
  })
})

describe('server příkaz ověří', () => {
  it('cizí staveniště, frontu ani budovu nejde ovládat', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    const foreign = spawn(s, 1, 'townCenter', 10, 10)
    expect(authorize(s, { type: 'assist', ids: [v.id], buildingId: foreign.id }, 0)).toBe(null)
    expect(authorize(s, { type: 'cancelTrain', buildingId: foreign.id, index: 0 }, 0)).toBe(null)
    expect(authorize(s, { type: 'demolish', id: foreign.id }, 0)).toBe(null)
    expect(authorize(s, { type: 'resign', player: 1 }, 0)).toEqual({ type: 'resign', player: 0 })
  })
})
