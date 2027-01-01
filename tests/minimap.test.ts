import { describe, expect, it } from 'vitest'
import { areaOnMini, miniToTile, tileToMini, viewOnMini } from '../client/src/ui/minimapView'
import { tileToWorld } from '../client/src/render/iso'

const W = 240

describe('minimapa', () => {
  it('je natočená jako mapa: roh 0,0 nahoře, další po směru hodin', () => {
    const top = tileToMini(-0.5, -0.5, 48, W)
    const right = tileToMini(47.5, -0.5, 48, W)
    const bottom = tileToMini(47.5, 47.5, 48, W)
    expect([top.x, top.y]).toEqual([120, 0])
    expect([right.x, right.y]).toEqual([240, 60])
    expect([bottom.x, bottom.y]).toEqual([120, 120])
  })

  it('převod tam a zpět vrátí stejnou dlaždici na každé velikosti mapy', () => {
    for (const size of [60, 90, 120])
      for (const [gx, gy] of [[0, 0], [5, 40], [size - 1, 3], [size - 1, size - 1]]) {
        const p = tileToMini(gx, gy, size, W)
        const t = miniToTile(p.x, p.y, size, W)
        expect(t).toEqual({ gx, gy })
      }
  })

  it('roh čtverce mimo kosočtverec vrátí nejbližší kraj mapy', () => {
    const t = miniToTile(0, 0, 48, W)
    expect(t.gx).toBe(0)
    expect(t.gy).toBeGreaterThan(0)
    expect(t.gy).toBeLessThan(48)
  })

  it('obrys pohledu sedí na střed kamery a zmenší se při přiblížení', () => {
    const c = tileToWorld(10, 20)
    const view = (scale: number) => viewOnMini({ x: 640 - c.x * scale, y: 360 - c.y * scale, scale }, { width: 1280, height: 720 }, 48, W)
    const m = tileToMini(10, 20, 48, W)
    const v = view(1)
    expect(v.x + v.w / 2).toBeCloseTo(m.x)
    expect(v.y + v.h / 2).toBeCloseTo(m.y)
    expect(view(2).w).toBeCloseTo(v.w / 2)
  })

  it('obrys přes okraj mapy zůstane celý vidět', () => {
    const v = viewOnMini({ x: 640, y: 360, scale: 0.4 }, { width: 1280, height: 720 }, 48, W)
    expect(v.y).toBe(0)
    expect(v.h).toBeGreaterThan(0)
    expect(v.y + v.h).toBeLessThanOrEqual(W / 2)
  })
})

describe('oblast na minimapě', () => {
  it('kruh na mapě je elipsa 2 : 1 se středem na dlaždici', () => {
    const a = areaOnMini({ x: 10, y: 6 }, 10, 48, 192)
    expect(a).toMatchObject(tileToMini(10, 6, 48, 192))
    expect(a.rx).toBeCloseTo(tileToMini(10 + 10 / Math.SQRT2, 6 - 10 / Math.SQRT2, 48, 192).x - a.x)
    expect(a.ry).toBeCloseTo(a.rx / 2)
  })

  it('i malé místo je vidět', () => {
    expect(areaOnMini({ x: 10, y: 6 }, 0, 48, 180).rx).toBe(5)
  })
})
