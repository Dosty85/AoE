import { describe, expect, it } from 'vitest'
import { Entity, GameState, createState, spawn } from '@shared/sim/state'
import { SnapshotDecoder, SnapshotEncoder } from '@shared/snapshot'
import { Job, census } from '../client/src/ui/census'
import { emptyGame, flood, putResource } from './helpers'

const army = (s: GameState) => census(s, 0, 'military', new Map())
const work = (s: GameState, jobs = new Map<number, Job>()) => census(s, 0, 'economy', jobs)

function gatherer(s: GameState, gx: number, gy: number, over: Partial<Entity> = {}): Entity {
  return Object.assign(spawn(s, 0, 'villager', 1, 1), { task: 'gather', goal: { type: 'gather', gx, gy }, ...over })
}

describe('počty vojska', () => {
  it('každá jednotka se počítá jednou, v pevném pořadí', () => {
    const s = emptyGame()
    for (const k of ['golem', 'galley', 'transportShip', 'monk', 'trebuchet', 'batteringRam', 'hussiteWagon', 'knight', 'camelRider', 'cavalryArcher', 'skirmisher', 'spearman', 'brnoDragon'] as const) spawn(s, 0, k, 2, 2)
    expect(army(s)).toEqual([['Pěchota', 1], ['Lučištníci', 2], ['Jízda', 2], ['Obléhací stroje', 3], ['Mniši', 1], ['Lodě', 2], ['Ostatní', 2]])
  })

  it('bere schované, ale ne vesničany, zvířata, rybářské lodě, mrtvé, frontu ani cizí', () => {
    const s = emptyGame()
    const tower = spawn(s, 0, 'watchTower', 5, 5)
    tower.garrison.push(spawn(s, 0, 'archer', 5, 5))
    s.entities = s.entities.filter((e) => e !== tower.garrison[0])
    tower.queue.push({ kind: 'knight', left: 5, total: 5 })
    spawn(s, 0, 'villager', 2, 2)
    spawn(s, 0, 'sheep', 2, 3)
    spawn(s, 0, 'fishingShip', 2, 4)
    spawn(s, 0, 'soldier', 3, 3).hp = 0
    spawn(s, 1, 'soldier', 9, 9)
    expect(army(s)).toEqual([['Lučištníci', 1]])
  })
})

describe('počty vesničanů', () => {
  it('suroviny, pole a ryby', () => {
    const s = emptyGame()
    putResource(s.map, 3, 3, 'wood')
    putResource(s.map, 4, 3, 'gold')
    putResource(s.map, 5, 3, 'stone')
    putResource(s.map, 6, 3, 'food')
    flood(s.map, 8, 3, 8, 3)
    putResource(s.map, 8, 3, 'food')
    spawn(s, 0, 'farm', 12, 12)
    for (const x of [3, 4, 5, 6, 8]) gatherer(s, x, 3)
    gatherer(s, 12, 12)
    spawn(s, 0, 'fishingShip', 8, 3)
    expect(work(s)).toEqual([['Dřevorubci', 1], ['Sedláci', 1], ['Sběrači', 1], ['Rybáři', 1], ['Zlatokopové', 1], ['Kameníci', 1], ['Rybářské lodě', 1]])
  })

  it('cesta s nákladem do skladu práci nemění, ani když ložisko mezitím došlo', () => {
    const s = emptyGame()
    gatherer(s, 3, 3, { act: 'walk', carry: 10, carryKind: 'wood' })
    expect(work(s)).toEqual([['Dřevorubci', 1]])
  })

  it('lovec a pastevec u živé kořisti, u mrtvé i po jejím zmizení', () => {
    const s = emptyGame()
    const deer = spawn(s, 0, 'deer', 7, 7)
    const sheep = spawn(s, 0, 'sheep', 9, 9)
    const hunter = gatherer(s, 0, 0, { goal: { type: 'attack', targetId: deer.id } })
    const shepherd = gatherer(s, 0, 0, { goal: { type: 'attack', targetId: sheep.id } })
    const jobs = new Map<number, Job>()
    const both = [['Lovci', 1], ['Pastevci', 1]]
    expect(work(s, jobs)).toEqual(both)
    deer.hp = sheep.hp = 0
    hunter.goal = { type: 'gather', gx: 7, gy: 7 }
    shepherd.goal = { type: 'gather', gx: 9, gy: 9 }
    expect(work(s)).toEqual(both)
    s.entities = s.entities.filter((e) => e !== deer && e !== sheep)
    Object.assign(hunter, { carry: 10, carryKind: 'food' })
    Object.assign(shepherd, { carry: 10, carryKind: 'food' })
    expect(work(s, jobs)).toEqual(both)
  })

  it('stavitel, opravář, nečinný a ostatní úkoly', () => {
    const s = emptyGame()
    const site = spawn(s, 0, 'house', 5, 5, 10)
    const hurt = spawn(s, 0, 'house', 9, 9)
    for (const b of [site, hurt]) gatherer(s, 0, 0, { task: 'build', goal: { type: 'assist', buildingId: b.id } })
    spawn(s, 0, 'villager', 2, 2)
    gatherer(s, 0, 0, { task: 'garrison', goal: { type: 'garrison', targetId: hurt.id } })
    spawn(s, 1, 'villager', 3, 3)
    expect(work(s)).toEqual([['Nečinní vesničané', 1], ['Stavitelé', 1], ['Opraváři', 1]])
  })

  it('nečinní jsou hned za dřevorubci', () => {
    const s = emptyGame()
    putResource(s.map, 3, 3, 'wood')
    putResource(s.map, 4, 3, 'gold')
    gatherer(s, 3, 3)
    gatherer(s, 4, 3)
    spawn(s, 0, 'villager', 2, 2)
    expect(work(s)).toEqual([['Dřevorubci', 1], ['Nečinní vesničané', 1], ['Zlatokopové', 1]])
  })

  it('běžný režim nic nepočítá', () => {
    const s = emptyGame()
    spawn(s, 0, 'villager', 2, 2)
    expect(census(s, 0, 'normal', new Map())).toEqual([])
  })

  it('stav ze snapshotu dává stejná čísla', () => {
    const s = emptyGame()
    putResource(s.map, 3, 3, 'wood')
    Object.assign(spawn(s, 0, 'villager', 2, 3), { task: 'gather', gather: { gx: 3, gy: 3, kind: 'wood' } })
    const tower = spawn(s, 0, 'watchTower', 8, 8)
    tower.garrison.push(spawn(s, 0, 'archer', 8, 8))
    s.entities = s.entities.filter((e) => e !== tower.garrison[0])
    const client = createState(structuredClone(s.map))
    new SnapshotDecoder(0).apply(client, new SnapshotEncoder(0).encode(s))
    expect(work(client)).toEqual([['Dřevorubci', 1]])
    expect(army(client)).toEqual([['Lučištníci', 1]])
  })
})
