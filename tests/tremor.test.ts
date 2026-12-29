import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import type { SeenEvent } from '@shared/sim/nature'
import { ahead, omenShake, thud } from '../client/src/render/tremor'

const giant: SeenEvent = { id: 1, kind: 'giant', start: 100, on: 100 + 30 * SIM_HZ, until: 100 + 120 * SIM_HZ, show: false }
const shake = (e: SeenEvent, sec: number): number => omenShake([e], 100 + sec * SIM_HZ)

describe('země se třese pod obrem', () => {
  it('během varování v rytmu dunění, kdo ví kde, tomu víc, pak přestane', () => {
    const here = { ...giant, at: { x: 5, y: 5 } }
    expect(shake(here, 2)).toBe(0)
    expect(shake(here, 4)).toBe(1)
    expect(shake(here, 5)).toBeLessThan(0.7)
    expect(shake(here, 8.5)).toBe(0)
    expect(shake(here, 9)).toBe(1)
    expect(shake(giant, 4)).toBeGreaterThan(0)
    expect(shake(giant, 4)).toBeLessThan(shake(here, 4))
    expect(shake(here, 34)).toBe(0)
    expect(omenShake([{ ...here, kind: 'raid' }], 100 + 4 * SIM_HZ)).toBe(0)
  })

  it('krok i rána otřesou obrazem jen na chvilku a s dálkou slábnou do ztracena', () => {
    expect(thud(0, 0)).toBe(1)
    expect(thud(0.15, 0)).toBeLessThan(0.7)
    expect(thud(0.5, 0)).toBe(0)
    expect(thud(0, 6)).toBeLessThan(1)
    expect(thud(0, 6)).toBeGreaterThan(0)
    expect(thud(0, 40)).toBe(0)
  })

  it('rána dopadá před něj podle toho, kam se dívá', () => {
    expect(ahead(0, 100).x).toBeCloseTo(0)
    expect(ahead(0, 100).y).toBeCloseTo(50)
    expect(ahead(2, 100).x).toBeCloseTo(-100) // dál po směru hodin je doleva
    expect(ahead(4, 100).y).toBeCloseTo(-50)
    expect(ahead(6, 100).x).toBeCloseTo(100)
  })
})
