import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { Hover, hoverOnTile, resolveAttackMove, resolveOrder } from '../client/src/input/orders'
import { OrderMarks } from '../client/src/render/orderMarks'
import { emptyGame, putResource } from './helpers'

function setup() {
  const s = emptyGame()
  const vil = spawn(s, 0, 'villager', 2, 2)
  const sol = spawn(s, 0, 'soldier', 3, 2)
  const foe = spawn(s, 1, 'villager', 9, 9)
  putResource(s.map, 6, 6, 'wood')
  const hover = (h: Partial<Hover>): Hover => ({ enemy: null, own: null, resource: null, ground: { gx: 5, gy: 5 }, ...h })
  return { s, vil, sol, foe, hover }
}

describe('pravý klik', () => {
  it('na nepřítele = útok všech jednotek', () => {
    const { s, vil, sol, foe, hover } = setup()
    expect(resolveOrder(s.map, [vil, sol], hover({ enemy: foe }))).toEqual({
      kind: 'attack',
      commands: [{ type: 'attack', ids: [vil.id, sol.id], targetId: foe.id }],
    })
  })

  it('na strom = těží jen vesničané', () => {
    const { s, vil, sol, hover } = setup()
    expect(resolveOrder(s.map, [vil, sol], hover({ resource: { gx: 6, gy: 6 } }))).toEqual({
      kind: 'gather',
      commands: [{ type: 'gather', ids: [vil.id], gx: 6, gy: 6 }],
    })
  })

  it('koruna stromu samotným vojákům nepřekáží, jdou na zem pod kurzorem', () => {
    const { s, sol, hover } = setup()
    expect(resolveOrder(s.map, [sol], hover({ resource: { gx: 6, gy: 6 } }))).toMatchObject({
      kind: 'move',
      commands: [{ tx: 5, ty: 5 }],
    })
  })

  it('na dlaždici se zdrojem vedle spritu = také těžba', () => {
    const { s, vil, hover } = setup()
    expect(resolveOrder(s.map, [vil], hover({ ground: { gx: 6, gy: 6 } })).kind).toBe('gather')
  })

  it('mimo mapu nebo bez jednotek se nestane nic', () => {
    const { s, vil, hover } = setup()
    const none = { kind: 'none', commands: [] }
    expect(resolveOrder(s.map, [vil], hover({ ground: { gx: -3, gy: 5 } }))).toEqual(none)
    expect(resolveOrder(s.map, [], hover({}))).toEqual(none)
  })
})

describe('pravý klik na vlastní budovu', () => {
  it('nedostavěná nebo poškozená = vesničané jdou pomoct', () => {
    const { s, vil, sol, hover } = setup()
    const site = spawn(s, 0, 'house', 12, 12, 5)
    expect(resolveOrder(s.map, [vil, sol], hover({ own: site }))).toEqual({
      kind: 'assist',
      commands: [{ type: 'assist', ids: [vil.id], buildingId: site.id }],
    })
    const hurt = spawn(s, 0, 'house', 15, 12)
    hurt.hp -= 1
    expect(resolveOrder(s.map, [vil], hover({ own: hurt })).kind).toBe('assist')
    expect(resolveOrder(s.map, [sol], hover({ own: hurt })).kind).toBe('move')
  })

  it('zdravá budova = obyčejný pohyb', () => {
    const { s, vil, hover } = setup()
    expect(resolveOrder(s.map, [vil], hover({ own: spawn(s, 0, 'house', 12, 12) })).kind).toBe('move')
  })
})

describe('shromaždiště', () => {
  it('pravý klik s budovou, která cvičí, i přímo na surovinu', () => {
    const { s, hover } = setup()
    const a = spawn(s, 0, 'barracks', 12, 12)
    const b = spawn(s, 0, 'barracks', 16, 12)
    expect(resolveOrder(s.map, [a, b], hover({}))).toEqual({
      kind: 'rally',
      commands: [
        { type: 'rally', buildingId: a.id, gx: 5, gy: 5 },
        { type: 'rally', buildingId: b.id, gx: 5, gy: 5 },
      ],
    })
    expect(resolveOrder(s.map, [a], hover({ resource: { gx: 6, gy: 6 } })).commands).toMatchObject([{ gx: 6, gy: 6 }])
  })

  it('dům ho nemá a mimo mapu se nedá', () => {
    const { s, hover } = setup()
    expect(resolveOrder(s.map, [spawn(s, 0, 'house', 12, 12)], hover({})).kind).toBe('none')
    expect(resolveOrder(s.map, [spawn(s, 0, 'barracks', 16, 12)], hover({ ground: { gx: -1, gy: 0 } })).kind).toBe('none')
  })
})

describe('útok za pochodu', () => {
  it('na zem = attackMove, přímo na nepřítele = útok', () => {
    const { s, sol, foe, hover } = setup()
    expect(resolveAttackMove(s.map, [sol], hover({}))).toEqual({
      kind: 'attackMove',
      commands: [{ type: 'attackMove', ids: [sol.id], tx: 5, ty: 5 }],
    })
    expect(resolveAttackMove(s.map, [sol], hover({ enemy: foe })).kind).toBe('attack')
    expect(resolveAttackMove(s.map, [], hover({})).kind).toBe('none')
  })
})

describe('příkaz přes minimapu', () => {
  it('najde budovu na dlaždici, vlastní i cizí', () => {
    const { s } = setup()
    const mine = spawn(s, 0, 'barracks', 12, 12)
    const theirs = spawn(s, 1, 'barracks', 16, 12)
    expect(hoverOnTile(s, 0, { gx: 13, gy: 13 })).toMatchObject({ own: mine, enemy: null })
    expect(hoverOnTile(s, 0, { gx: 16, gy: 12 })).toMatchObject({ own: null, enemy: theirs })
    expect(hoverOnTile(s, 0, { gx: 1, gy: 1 })).toEqual({ own: null, ally: null, enemy: null, resource: null, ground: { gx: 1, gy: 1 } })
  })
})

describe('značky příkazů', () => {
  it('značka postupně zmizí', () => {
    const m = new OrderMarks()
    m.add({ x: 1, y: 2, rx: 20, kind: 'move' })
    m.tick(0.1)
    const early = m.visible()[0].alpha
    m.tick(0.3)
    expect(m.visible()[0].alpha).toBeLessThan(early)
    m.tick(1)
    expect(m.visible()).toEqual([])
  })
})

describe('spojenci', () => {
  it('na spojence se neútočí, jeho poškozenou budovu jde opravit, stavbu ne', () => {
    const { s, vil, sol, hover } = setup()
    const house = spawn(s, 1, 'house', 12, 12)
    const site = spawn(s, 1, 'house', 15, 12, 20)
    house.hp = 10
    s.pacts[0].state = 'ally'
    const on = hoverOnTile(s, 0, { gx: 12, gy: 12 })
    expect([on.enemy, on.ally]).toEqual([null, house])
    expect(resolveOrder(s.map, [vil, sol], on)).toEqual({ kind: 'assist', commands: [{ type: 'assist', ids: [vil.id], buildingId: house.id }] })
    expect(resolveOrder(s.map, [sol], on).kind).toBe('move')
    expect(resolveOrder(s.map, [vil], hover({ ally: site })).kind).toBe('move')
  })
})
