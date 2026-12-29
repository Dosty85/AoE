import { describe, expect, it } from 'vitest'
import { Nearby } from '@shared/sim/nearby'
import { spawn } from '@shared/sim/state'
import { newMatch } from './helpers'

describe('kdo je poblíž', () => {
  it('najde nejbližšího přes hranici políčka, při shodě staršího', () => {
    const s = newMatch()
    const near = (x: number, y: number) => new Nearby(s).best({ x, y }, 6, (o) => (o.kind === 'knight' && Math.hypot(o.x - x, o.y - y) < 6 ? Math.hypot(o.x - x, o.y - y) : Infinity))
    expect(near(24, 24)).toBe(null)
    const right = spawn(s, 1, 'knight', 27, 24)
    spawn(s, 1, 'knight', 21, 24)
    expect(near(24, 24)).toBe(right)
    expect(near(22, 24)!.x).toBe(21)
  })

  it('vidí i toho, kdo uprostřed kroku vylezl z budovy', () => {
    const s = newMatch()
    const grid = new Nearby(s)
    const out = spawn(s, 1, 'knight', 24, 24)
    s.entities = [...s.entities.filter((e) => e !== out)]
    const fresh = new Nearby(s)
    s.entities = [out, ...s.entities]
    for (const g of [fresh, grid]) expect(g.best({ x: 23, y: 24 }, 5, (o) => (o.kind === 'knight' ? 1 : Infinity))).toBe(out)
  })
})
