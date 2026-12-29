import { describe, expect, it } from 'vitest'
import { CoverGrid, Placed, QUAD, writeOverlap } from '../client/src/render/cover'

const box = (x0: number, y0: number, x1: number, y1: number): Placed => ({ x0, y0, x1, y1, u0: 0, v0: 0, u1: 1, v1: 1 })
const near = (g: CoverGrid<string>, b: Placed, order = 5): string[] => {
  const out: string[] = []
  g.near(b, order, (c) => void out.push(c.item))
  return out.sort()
}

describe('co jednotku zakrývá', () => {
  it('jen to, co se s ní kryje a kreslí se po ní', () => {
    const g = new CoverGrid<string>()
    g.add({ ...box(0, 0, 50, 50), order: 9, item: 'dům' })
    g.add({ ...box(0, 0, 50, 50), order: 1, item: 'vzadu' })
    g.add({ ...box(60, 0, 90, 50), order: 9, item: 'vedle' })
    g.add({ ...box(5000, 0, 5050, 50), order: 9, item: 'daleko' })
    expect(near(g, box(40, 40, 60, 80))).toEqual(['dům'])
  })

  it('velká budova přes víc polí mřížky přijde jednou, i se zápornými souřadnicemi', () => {
    const g = new CoverGrid<string>()
    g.add({ ...box(-600, -600, 600, 600), order: 9, item: 'hrad' })
    expect(near(g, box(-300, -300, 300, 300))).toEqual(['hrad'])
    expect(near(g, box(-590, -590, -580, -580))).toEqual(['hrad'])
  })

  it('odebraná věc už nezakrývá', () => {
    const g = new CoverGrid<string>()
    const c = { ...box(0, 0, 300, 50), order: 9, item: 'strom' }
    g.add(c)
    g.remove(c)
    expect(near(g, box(0, 0, 300, 50))).toEqual([])
  })
})

describe('společný výřez', () => {
  it('má rohy průniku a v obou obrázcích správná místa', () => {
    const unit = { x0: 0, y0: 0, x1: 40, y1: 80, u0: 0.5, v0: 0, u1: 0.7, v1: 0.4 }
    const wall = { x0: 20, y0: 40, x1: 120, y1: 140, u0: 0, v0: 0.5, u1: 1, v1: 1 }
    const f32 = new Float32Array(QUAD)
    const u32 = new Uint32Array(f32.buffer)
    writeOverlap(f32, u32, 0, unit, wall, 0xff0000ff)
    const corner = (i: number): number[] => [...f32.slice((i * QUAD) / 4, (i * QUAD) / 4 + 6)].map((v) => Math.round(v * 1000) / 1000)
    expect(corner(0)).toEqual([20, 40, 0.6, 0.2, 0, 0.5])
    expect(corner(2)).toEqual([40, 80, 0.7, 0.4, 0.2, 0.7])
    expect(u32[QUAD - 1]).toBe(0xff0000ff)
  })
})
