import { describe, expect, it } from 'vitest'
import { burning, firesOn, flame, puffs } from '../client/src/render/smoke'

describe('oheň na budově', () => {
  it('hradba a staveniště nemají místa pro oheň, od blesku chytnou jedním plamenem u paty, jinak nehoří', () => {
    const spots = [[1, -2], [3, -4], [5, -6]] as const
    const at = (hp: number, buildLeft = 0) => ({ hp, maxHp: 100, buildLeft })
    expect(firesOn([], at(80), true)).toEqual([[0, 0]])
    expect(firesOn([], at(10), false)).toEqual([])
    expect(firesOn(spots, at(20, 5), true)).toEqual([[0, 0]])
    expect(firesOn(spots, at(20, 5), false)).toEqual([])
    expect(firesOn(spots, at(20), false)).toEqual(spots)
    expect(firesOn(spots, at(90), true)).toEqual([spots[0]])
    expect(firesOn([], at(0), true)).toEqual([])
  })

  it('když nic nehoří, nevzniká v každém snímku nové pole', () => {
    const at = (hp: number, buildLeft = 0) => ({ hp, maxHp: 100, buildLeft })
    const none = firesOn([[1, -2]], at(100), false)
    expect(none).toEqual([])
    for (const same of [firesOn([], at(10), false), firesOn([[3, 4]], at(90, 5), false), firesOn([], at(0), true)]) expect(same).toBe(none)
  })

  it('zdravá nehoří, čím hůř na tom je, tím víc ohňů', () => {
    expect([100, 80, 75].map((hp) => burning(hp, 100, 4))).toEqual([0, 0, 0])
    const lit = [70, 60, 45, 30, 20, 1].map((hp) => burning(hp, 100, 4))
    expect(lit[0]).toBe(1)
    expect(lit).toEqual([...lit].sort())
    expect(lit.at(-1)).toBe(4)
    expect(burning(10, 100, 0)).toBe(0)
  })

  it('zapálená bleskem hoří hned, i když je skoro celá', () => {
    expect([100, 80, 20].map((hp) => burning(hp, 100, 4, true))).toEqual([1, 1, 4])
    expect(burning(80, 100, 0, true)).toBe(0)
  })

  it('kouř stoupá, větší a slabší, a začíná i končí průhledný', () => {
    const track = Array.from({ length: 200 }, (_, i) => puffs(i * 0.02, 1, true)[0]).sort((a, b) => b.y - a.y)
    expect(track[0].alpha).toBeLessThan(0.2)
    expect(track.at(-1)!.alpha).toBeLessThan(0.05)
    expect(track.at(-1)!.scale).toBeGreaterThan(track[0].scale)
    expect(puffs(3, 2, false)[0].tint).toBeGreaterThan(puffs(3, 2, true)[0].tint)
  })

  it('plamen má jen snímky, které v sadě jsou', () => {
    for (let t = 0; t < 5; t += 0.07) expect(flame(t, 4, 1).sprite).toMatch(/^flame_[0-7]$/)
  })
})
