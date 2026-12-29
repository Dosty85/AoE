import { describe, expect, it } from 'vitest'
import { Shot } from '@shared/sim/state'
import { arrowAt } from '../client/src/render/flight'
import { tileToWorld } from '../client/src/render/iso'

const shot: Shot = { id: 1, kind: 'arrow', from: { x: 2, y: 2 }, to: { x: 8, y: 2 }, target: 5, start: 10, land: 20, damage: 5, by: 3, owner: 0, unit: 'townCenter' }

describe('let šípu', () => {
  it('letí od střelce k cíli obloukem', () => {
    const [a, mid, b] = [10, 15, 20].map((t) => arrowAt(shot, t, 100)!)
    const [from, to] = [tileToWorld(2, 2), tileToWorld(8, 2)]
    expect(a.x).toBeCloseTo(from.x)
    expect(a.y).toBeCloseTo(from.y - 100) // vystřelen z výšky věže
    expect(b.x).toBeCloseTo(to.x)
    expect(mid.x).toBeCloseTo((from.x + to.x) / 2)
    expect(mid.y).toBeLessThan((a.y + b.y) / 2)
  })
  it('hrot míří po dráze: nahoru a pak dolů vůči spojnici', () => {
    const line = Math.atan2(arrowAt(shot, 20, 0)!.y - arrowAt(shot, 10, 0)!.y, arrowAt(shot, 20, 0)!.x - arrowAt(shot, 10, 0)!.x)
    expect(arrowAt(shot, 11, 0)!.angle).toBeLessThan(line)
    expect(arrowAt(shot, 19, 0)!.angle).toBeGreaterThan(line)
  })
  it('před výstřelem a po dopadu není vidět', () => {
    expect(arrowAt(shot, 9, 0)).toBe(null)
    expect(arrowAt(shot, 21, 0)).toBe(null)
  })
})
