import { describe, expect, it } from 'vitest'
import { PanKey, clampToMap, panDirection } from '../client/src/render/camera'
import { tileToWorld, worldToGrid } from '../client/src/render/iso'

const none = new Set<PanKey>()
const pan = (keys: PanKey[], pointer: { x: number; y: number } | null) =>
  panDirection(new Set(keys), pointer, 1000, 800)

describe('směr posunu', () => {
  it('okraje okna posouvají na všechny strany, i přes horní lištu', () => {
    expect(pan([], { x: 500, y: 0 })).toEqual({ x: 0, y: -1 })
    expect(pan([], { x: 500, y: 799 })).toEqual({ x: 0, y: 1 })
    expect(pan([], { x: 0, y: 400 })).toEqual({ x: -1, y: 0 })
    expect(pan([], { x: 999, y: 400 })).toEqual({ x: 1, y: 0 })
  })

  it('nad panelem posouvá až úplný kraj okna, ať jde klikat na tlačítka', () => {
    const over = (y: number) => panDirection(none, { x: 500, y }, 1000, 800, true)
    expect(over(15)).toEqual({ x: 0, y: 0 })
    expect(over(0)).toEqual({ x: 0, y: -1 })
  })

  it('uprostřed okna a mimo okno se nic neděje', () => {
    expect(pan([], { x: 500, y: 400 })).toEqual({ x: 0, y: 0 })
    expect(panDirection(none, null, 1000, 800)).toEqual({ x: 0, y: 0 })
  })

  it('klávesa a okraj ve stejném směru rychlost nezdvojí', () => {
    expect(pan(['up'], { x: 500, y: 0 })).toEqual({ x: 0, y: -1 })
  })

  it('protichůdné klávesy se vyruší', () => {
    expect(pan(['left', 'right'], null)).toEqual({ x: 0, y: 0 })
  })
})

describe('hranice mapy', () => {
  it('střed uvnitř mapy nechá být', () => {
    const w = tileToWorld(10, 20)
    expect(clampToMap(w.x, w.y, 48)).toEqual(w)
  })

  it('střed mimo mapu vrátí na její okraj', () => {
    for (const [gx, gy] of [[-20, 10], [80, 10], [10, -20], [10, 80], [-30, -30]]) {
      const w = tileToWorld(gx, gy)
      const c = clampToMap(w.x, w.y, 48)
      const g = worldToGrid(c.x, c.y)
      expect(Math.min(g.gx, g.gy)).toBeGreaterThanOrEqual(-0.5)
      expect(Math.max(g.gx, g.gy)).toBeLessThanOrEqual(47.5)
    }
  })
})
