import { describe, expect, it } from 'vitest'
import { arenaRing } from '@shared/data/maps'
import { defaultSettings, MapSize, PlayerSetup } from '@shared/match'
import { explore, groundOf } from '@shared/sim/pathfinding'
import { createMatch } from '@shared/sim/setup'
import { isGate } from '@shared/sim/state'

const players = (n: number): PlayerSetup[] => Array.from({ length: n }, (_, i) => ({ name: '', civ: 'britons', color: i, bot: null }))
const arena = (seed: number, size: MapSize, n: number) => createMatch(defaultSettings({ mapType: 'arena', seed, size, players: players(n) }))

describe('aréna', () => {
  it('každý začíná za hradbou: sám projde branami ven, cizí se dovnitř nedostane', () => {
    for (const [size, n] of [[60, 2], [90, 4], [120, 3]] as [MapSize, number][]) {
      for (let seed = 1; seed <= 6; seed++) {
        const s = arena(seed, size, n)
        const c = Math.round((size - 1) / 2)
        s.map.starts.forEach(({ x, y }, owner) => {
          const v = s.entities.find((e) => e.owner === owner && e.kind === 'villager')!
          const at = `${size}/${seed}/${owner}`
          // střed může být ložisko, stačí se dostat do jeho okolí
          const out = (gx: number, gy: number): boolean => Math.hypot(gx - c, gy - c) <= 8 && s.map.starts.every((b) => Math.hypot(gx - b.x, gy - b.y) > arenaRing(s.map).to)
          const foe = (owner + 1) % n
          expect(explore(groundOf(s.map, owner), v.x, v.y, out).end, at).toBeGreaterThanOrEqual(0)
          expect(explore(groundOf(s.map, foe), v.x, v.y, out).end, at).toBe(-1)
          expect(s.entities.filter((e) => e.owner === owner && isGate(e)).length, at).toBe(2)
          expect(s.entities.filter((e) => e.owner === owner && e.kind === 'stoneWall').every((e) => Math.hypot(e.x - x, e.y - y) < arenaRing(s.map).to), at).toBe(true)
        })
      }
    }
  })

  it('hradbu dostanou všichni stejně velkou a jiné mapy žádnou', () => {
    const s = arena(3, 60, 2)
    const count = (owner: number): number => s.entities.filter((e) => e.owner === owner && e.kind === 'stoneWall').length
    expect(count(0)).toBeGreaterThan(0)
    expect(count(0)).toBe(count(1))
    expect(createMatch(defaultSettings({ seed: 3 })).entities.some((e) => e.kind === 'stoneWall')).toBe(false)
  })
})
