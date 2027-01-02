import { describe, expect, it } from 'vitest'
import { BUILDING_COST, BUILD_TIME, CARRY_CAP, TRAIN_TIME, UNIT_COST } from '@shared/constants'
import { damageTo } from '@shared/sim/combat'
import { UNITS } from '@shared/data/units'
import { generateMap } from '@shared/sim/mapgen'
import { findPath } from '@shared/sim/pathfinding'
import { popCap, popUsed, spawn } from '@shared/sim/state'
import { applyCommand, canPlace, step } from '@shared/sim/step'
import { emptyGame, newMatch, putResource, run } from './helpers'

describe('mapa', () => {
  it('stejný seed dá stejnou mapu, jiný seed jinou', () => {
    expect(generateMap(7, 60)).toEqual(generateMap(7, 60))
    expect(generateMap(7, 60)).not.toEqual(generateMap(8, 60))
  })

  it('začátek zápasu: každý hráč má Town Center, dům, kasárna, 3 vesničany a průzkumníka', () => {
    const s = newMatch()
    for (const owner of [0, 1]) {
      const kinds = s.entities.filter((e) => e.owner === owner).map((e) => e.kind).sort()
      expect(kinds).toEqual(['barracks', 'house', 'scoutCavalry', 'townCenter', 'villager', 'villager', 'villager'])
    }
  })
})

describe('pohyb', () => {
  it('jednotka dojde do cíle', () => {
    const s = emptyGame()
    const v = spawn(s, 0, 'villager', 2, 2)
    applyCommand(s, { type: 'move', ids: [v.id], tx: 9, ty: 6 })
    run(s, 6)
    expect([v.x, v.y]).toEqual([9, 6])
  })

  it('cesta obejde překážku', () => {
    const s = emptyGame()
    for (let y = 0; y < 19; y++) s.map.tiles[y * 20 + 5].blocked = true
    const path = findPath(s.map, 2, 2, 8, 2)
    expect(path[path.length - 1]).toEqual({ x: 8, y: 2 })
    expect(path.some((p) => s.map.tiles[p.y * 20 + p.x].blocked)).toBe(false)
  })

  it('skupina se rozmístí na různé dlaždice', () => {
    const s = emptyGame()
    const ids = [2, 3, 4, 5].map((x) => spawn(s, 0, 'soldier', x, 2).id)
    applyCommand(s, { type: 'move', ids, tx: 10, ty: 10 })
    run(s, 10)
    expect(new Set(s.entities.map((e) => `${e.x},${e.y}`)).size).toBe(4)
  })
})

describe('ekonomika', () => {
  it('vesničan natěží plný náklad a odnese ho do Town Center', () => {
    const s = emptyGame()
    spawn(s, 0, 'townCenter', 5, 5)
    const v = spawn(s, 0, 'villager', 8, 5)
    putResource(s.map, 10, 5, 'wood')
    const before = s.players[0].wood
    applyCommand(s, { type: 'gather', ids: [v.id], gx: 10, gy: 5 })
    run(s, 14)
    expect(s.players[0].wood).toBe(before + CARRY_CAP)
  })

  it('výcvik strhne cenu a po uplynutí času přidá jednotku', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    const food = s.players[0].food
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    expect(s.players[0].food).toBe(food - UNIT_COST.villager.food!)
    run(s, TRAIN_TIME.villager - 0.5)
    expect(s.entities.length).toBe(1)
    run(s, 1)
    expect(s.entities.filter((e) => e.kind === 'villager').length).toBe(1)
  })

  it('bez surovin se necvičí', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    s.players[0].food = UNIT_COST.villager.food! - 1
    applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    expect(tc.queue).toEqual([])
  })

  it('plná populace zastaví výcvik, fronta se počítá', () => {
    const s = emptyGame()
    const tc = spawn(s, 0, 'townCenter', 5, 5)
    s.players[0].food = 10000
    for (let i = 0; i < 20; i++) applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
    expect(popUsed(s, 0)).toBe(popCap(s, 0))
  })

  it('dům strhne cenu, zablokuje dlaždici a po dostavění zvedne populaci', () => {
    const s = emptyGame()
    const cap = popCap(s, 0)
    const wood = s.players[0].wood
    const v = spawn(s, 0, 'villager', 6, 4)
    applyCommand(s, { type: 'build', ids: [v.id], player: 0, kind: 'house', gx: 4, gy: 4 })
    expect(s.players[0].wood).toBe(wood - BUILDING_COST.house.wood!)
    expect(canPlace(s.map, 4, 4, 0)).toBe(false)
    expect(popCap(s, 0)).toBe(cap)
    run(s, BUILD_TIME.house + 1)
    expect(popCap(s, 0)).toBe(cap + 5)
  })
})

describe('boj a konec hry', () => {
  it('voják sám napadne nepřítele v dohledu', () => {
    const s = emptyGame()
    spawn(s, 0, 'soldier', 5, 5)
    const foe = spawn(s, 1, 'villager', 6, 5)
    run(s, 0.3)
    expect(foe.hp).toBe(foe.maxHp - damageTo(foe, UNITS.soldier.attack!))
  })

  it('zničená budova zmizí a uvolní dlaždice', () => {
    const s = emptyGame()
    const h = spawn(s, 1, 'house', 6, 6)
    h.hp = 0
    step(s, 0.05)
    expect(s.entities).toEqual([])
    expect(canPlace(s.map, 6, 6, 0)).toBe(true)
  })

  it('ztráta Town Center ukončí hru', () => {
    const s = newMatch()
    s.entities.find((e) => e.owner === 1 && e.kind === 'townCenter')!.hp = 0
    step(s, 0.05)
    expect([s.over, s.winners]).toEqual([true, [0]])
  })
})
