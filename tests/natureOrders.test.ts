import { describe, expect, it } from 'vitest'
import { Entity, spawn } from '@shared/sim/state'
import { Hover, resolveOrder } from '../client/src/input/orders'
import { boxSelection, isMilitary } from '../client/src/input/selection'
import { emptyGame, flood } from './helpers'

function scene() {
  const s = emptyGame(30)
  flood(s.map, 10, 0, 29, 29)
  const hover = (gx: number, gy: number, over: Partial<Hover> = {}): Hover => ({ enemy: null, own: null, resource: null, ground: { gx, gy }, ...over })
  const order = (who: Entity[], h: Hover) => resolveOrder(s, who, h)
  return { s, hover, order }
}

describe('rozkazy pro lov a lodě', () => {
  it('vesničan loví divočinu i vlastní ovci, voják útočí jen na živé', () => {
    const { s, hover, order } = scene()
    const [v, man] = [spawn(s, 0, 'villager', 3, 3), spawn(s, 0, 'soldier', 3, 4)]
    const [deer, sheep, wolf] = [spawn(s, -1, 'deer', 6, 6), spawn(s, 0, 'sheep', 7, 7), spawn(s, -1, 'wolf', 8, 2)]
    expect(order([v, man], hover(6, 6, { enemy: deer }))).toEqual({ kind: 'gather', commands: [{ type: 'attack', ids: [v.id], targetId: deer.id }] })
    expect(order([v], hover(7, 7, { own: sheep })).commands).toEqual([{ type: 'attack', ids: [v.id], targetId: sheep.id }])
    expect(order([v], hover(8, 2, { enemy: wolf })).kind).toBe('attack')
    expect(order([man], hover(6, 6, { enemy: deer })).kind).toBe('attack')
    expect(order([man], hover(7, 7, { own: sheep })).kind).toBe('move')
    deer.hp = 0
    expect(order([man], hover(6, 6, { enemy: deer })).kind).toBe('move')
  })

  it('rybářská loď loví jen ryby, ostatní lodě jedou', () => {
    const { s, hover, order } = scene()
    Object.assign(s.map.tiles[5 * 30 + 15], { resource: 'food', amount: 200 })
    const [boat, galley] = [spawn(s, 0, 'fishingShip', 12, 5), spawn(s, 0, 'galley', 12, 7)]
    expect(order([boat, galley], hover(15, 5))).toEqual({
      kind: 'gather',
      commands: [{ type: 'gather', ids: [boat.id], gx: 15, gy: 5 }, { type: 'move', ids: [galley.id], tx: 15, ty: 5 }],
    })
    expect(order([boat], hover(16, 5)).kind).toBe('move')
  })

  it('rybářská loď loví i na hejnu, na kterém sedí chobotnice, válečná na ni útočí', () => {
    const { s, hover, order } = scene()
    Object.assign(s.map.tiles[5 * 30 + 15], { resource: 'food', amount: 200 })
    const [boat, galley, kraken] = [spawn(s, 0, 'fishingShip', 12, 5), spawn(s, 0, 'galley', 12, 7), spawn(s, -1, 'kraken', 15, 5)]
    expect(order([boat], hover(14, 4, { enemy: kraken }))).toEqual({ kind: 'gather', commands: [{ type: 'gather', ids: [boat.id], gx: 15, gy: 5 }] })
    expect(order([boat, galley], hover(14, 4, { enemy: kraken }))).toEqual({ kind: 'attack', commands: [{ type: 'attack', ids: [galley.id], targetId: kraken.id }] })
    s.map.tiles[5 * 30 + 15].resource = null
    expect(order([boat], hover(14, 4, { enemy: kraken })).kind).toBe('none')
  })

  it('klik na transport naloží, klik na břeh s nákladem vyloží', () => {
    const { s, hover, order } = scene()
    const [ship, man] = [spawn(s, 0, 'transportShip', 11, 5), spawn(s, 0, 'knight', 5, 5)]
    expect(order([man], hover(11, 5, { own: ship })).commands).toEqual([{ type: 'garrison', ids: [man.id], targetId: ship.id }])
    expect(order([ship], hover(5, 9)).kind).toBe('move')
    ship.garrison = [man]
    expect(order([ship], hover(5, 9)).commands).toEqual([{ type: 'unload', ids: [ship.id], tx: 5, ty: 9 }])
    expect(order([ship], hover(15, 9)).kind).toBe('move')
  })

  it('rámeček nebere ovce, když je tam někdo jiný', () => {
    const { s } = scene()
    const [v, sheep] = [spawn(s, 0, 'villager', 3, 3), spawn(s, 0, 'sheep', 4, 4)]
    expect(boxSelection(s, new Set(), [v, sheep], false)).toEqual([v.id])
    expect(boxSelection(s, new Set(), [sheep], false)).toEqual([sheep.id])
    expect((['sheep', 'fishingShip', 'galley'] as const).map(isMilitary)).toEqual([false, false, true])
  })
})
