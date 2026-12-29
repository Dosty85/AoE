import { describe, expect, it } from 'vitest'
import { Critter, Fauna } from '../client/src/render/fauna'
import { tileToWorld } from '../client/src/render/iso'
import { emptyGame } from './helpers'

const { map } = emptyGame(30)
for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) map.tiles[y * 30 + x].terrain = 'water'
const c = tileToWorld(15, 15)
const view = { x0: c.x - 700, y0: c.y - 450, x1: c.x + 700, y1: c.y + 450 }

function watch(fauna: Fauna, seconds: number): Critter[] {
  const seen: Critter[] = []
  for (let t = 0; t < seconds; t += 0.05) {
    fauna.step(0.05, view)
    seen.push(...fauna.critters.filter((q) => q.alpha > 0).map((q) => ({ ...q })))
  }
  return seen
}
const kinds = (seen: Critter[]) => new Set(seen.map((q) => q.sprite.replace(/_.*/, '')))

describe('život kolem', () => {
  it('do minuty přeletí ptáci i se stínem a vyskočí ryba', () => {
    const seen = kinds(watch(new Fauna(map, 1), 60))
    for (const k of ['bird', 'fish', 'splash', 'shoal', 'butterfly']) expect(seen).toContain(k)
  })

  it('ryby jsou jen ve vodě', () => {
    const water = watch(new Fauna(map, 2), 60).filter((q) => /^(splash|shoal)/.test(q.sprite))
    expect(water.length).toBeGreaterThan(0)
    for (const q of water) expect(Math.abs(q.x - c.x) / 64 + Math.abs(q.y - c.y) / 32).toBeLessThan(11)
  })

  it('počet zvířat je omezený a stálý, ať se nepřestavuje scéna', () => {
    const fauna = new Fauna(map, 3)
    const n = fauna.critters.length
    watch(fauna, 40)
    expect(fauna.critters.length).toBe(n)
    expect(n).toBeLessThan(160)
  })

  it('v zimě padá sníh, na podzim listí', () => {
    expect(kinds(watch(new Fauna({ ...map, biome: 'snow' }, 1), 2))).toContain('flake')
    expect(kinds(watch(new Fauna({ ...map, biome: 'autumn' }, 1), 2))).toContain('leaf')
  })
})
