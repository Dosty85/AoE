import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { Hover, resolveOrder } from '../client/src/input/orders'
import { OrderMarks } from '../client/src/render/orderMarks'
import { emptyGame, putResource } from './helpers'

function setup() {
  const s = emptyGame()
  const vil = spawn(s, 0, 'villager', 2, 2)
  const sol = spawn(s, 0, 'soldier', 3, 2)
  const foe = spawn(s, 1, 'villager', 9, 9)
  putResource(s.map, 6, 6, 'wood')
  const hover = (h: Partial<Hover>): Hover => ({ enemy: null, resource: null, ground: { gx: 5, gy: 5 }, ...h })
  return { s, vil, sol, foe, hover }
}

describe('pravý klik', () => {
  it('na nepřítele = útok všech jednotek', () => {
    const { s, vil, sol, foe, hover } = setup()
    expect(resolveOrder(s.map, [vil, sol], hover({ enemy: foe }))).toEqual({
      kind: 'attack',
      command: { type: 'attack', ids: [vil.id, sol.id], targetId: foe.id },
    })
  })

  it('na strom = těží jen vesničané', () => {
    const { s, vil, sol, hover } = setup()
    expect(resolveOrder(s.map, [vil, sol], hover({ resource: { gx: 6, gy: 6 } }))).toEqual({
      kind: 'gather',
      command: { type: 'gather', ids: [vil.id], gx: 6, gy: 6 },
    })
  })

  it('koruna stromu samotným vojákům nepřekáží, jdou na zem pod kurzorem', () => {
    const { s, sol, hover } = setup()
    expect(resolveOrder(s.map, [sol], hover({ resource: { gx: 6, gy: 6 } }))).toMatchObject({
      kind: 'move',
      command: { tx: 5, ty: 5 },
    })
  })

  it('na dlaždici se zdrojem vedle spritu = také těžba', () => {
    const { s, vil, hover } = setup()
    expect(resolveOrder(s.map, [vil], hover({ ground: { gx: 6, gy: 6 } })).kind).toBe('gather')
  })

  it('mimo mapu nebo bez jednotek se nestane nic', () => {
    const { s, vil, hover } = setup()
    const none = { kind: 'none', command: null }
    expect(resolveOrder(s.map, [vil], hover({ ground: { gx: -3, gy: 5 } }))).toEqual(none)
    expect(resolveOrder(s.map, [], hover({}))).toEqual(none)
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
