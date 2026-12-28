import { describe, expect, it } from 'vitest'
import { spawn } from '@shared/sim/state'
import { Placement } from '../client/src/input/placement'
import { hoverOnTile, resolveOrder } from '../client/src/input/orders'
import { DIM, FogLevels, multiply, tintOf } from '../client/src/render/fogLevels'
import { emptyGame, foggyGame, putResource, run } from './helpers'

const LOOK = 0.3

describe('mlha na obrazovce', () => {
  it('bez mlhy je všechno vidět', () => {
    const f = new FogLevels(emptyGame(), 0)
    f.update(1)
    expect([f.known(19, 19), f.light(19, 19), f.on]).toEqual([1, 1, false])
  })

  it('první obraz platí hned, další se plynule prolnou', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 10, 10)
    run(s, LOOK)
    const f = new FogLevels(s, 0)
    expect([f.known(10, 10), f.light(10, 10), f.known(20, 10)]).toEqual([1, 1, 0])
    Object.assign(v, { x: 20, y: 10 })
    run(s, LOOK)
    expect(f.update(0)).toBe(true)
    expect([f.known(20, 10), f.light(10, 10)]).toEqual([0, 1])
    f.update(0.15)
    expect(f.known(20, 10)).toBeGreaterThan(0.2)
    expect(f.known(20, 10)).toBeLessThan(0.9)
    f.update(1)
    expect([f.known(20, 10), f.light(20, 10), f.known(10, 10), f.light(10, 10)]).toEqual([1, 1, 1, 0])
    expect(f.update(1)).toBe(false) // klid nic nepřekresluje
  })

  it('zapamatovaná budova je ztlumená, vlastní nikdy', () => {
    const s = foggyGame()
    const [mine, foe] = s.entities
    const f = new FogLevels(s, 0)
    expect([f.lightOn(mine), f.lightOn(foe)]).toEqual([1, 0])
    expect([tintOf(1), tintOf(0)]).toEqual([0xffffff, DIM])
    expect(multiply(0xffffff, DIM)).toBe(DIM)
  })
})

describe('rozhraní neprozradí, co hráč nezná', () => {
  it('náhled stavby je v neznámu červený, i když je tam volno', () => {
    const s = foggyGame()
    run(s, LOOK)
    const p = new Placement()
    p.start('house')
    s.players[0].wood = 999
    expect(p.plan(s, 0, { gx: 25, gy: 25 }).count).toBe(0)
    expect(p.confirm(s, 0, 25, 25, false, [])).toBe(null)
  })

  it('pravý klik na zlato pod černou mapou je obyčejný přesun', () => {
    const s = foggyGame()
    const v = spawn(s, 0, 'villager', 10, 10)
    putResource(s.map, 25, 25, 'gold')
    putResource(s.map, 12, 10, 'gold')
    run(s, LOOK)
    const at = (gx: number, gy: number) => resolveOrder(s, [v], hoverOnTile(s, 0, { gx, gy })).kind
    expect([at(25, 25), at(12, 10)]).toEqual(['move', 'gather'])
  })
})
