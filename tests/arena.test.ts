import { describe, expect, it } from 'vitest'
import { arenaGate, arenaRing, arenaWall } from '@shared/data/maps'
import { defaultSettings, MapSize, PlayerSetup } from '@shared/match'
import { explore, groundOf, walkable } from '@shared/sim/pathfinding'
import { createMatch } from '@shared/sim/setup'
import { footprintTiles, isGate } from '@shared/sim/state'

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

  it('obě brány jsou rovné, tři dlaždice široké, a každou se dá vyjít, i když je druhá zavřená', () => {
    for (const [size, n] of [[60, 4], [90, 4], [120, 8], [210, 3]] as [MapSize, number][]) {
      const s = arena(2, size, n)
      const c = Math.round((size - 1) / 2)
      const out = (gx: number, gy: number): boolean => Math.hypot(gx - c, gy - c) <= 8 && s.map.starts.every((b) => Math.hypot(gx - b.x, gy - b.y) > arenaRing(s.map).to)
      s.map.starts.forEach((_, owner) => {
        const gates = s.entities.filter((e) => e.owner === owner && isGate(e))
        const v = s.entities.find((e) => e.owner === owner && e.kind === 'villager')!
        for (const gate of gates) {
          const at = `${size}/${owner}/${gate.x},${gate.y}`
          const ground = groundOf(s.map, owner)
          for (const { x, y } of footprintTiles(gate)) {
            expect([s.map.tiles[y * size + x].gate, walkable(ground, x, y)], at).toEqual([owner, true])
            const sides = gate.axis === 'x' ? [walkable(ground, x, y - 1), walkable(ground, x, y + 1)] : [walkable(ground, x - 1, y), walkable(ground, x + 1, y)]
            expect(sides, at).toEqual([true, true])
          }
          const other = footprintTiles(gates.find((g) => g !== gate)!).map((t) => t.y * size + t.x)
          const tiles = s.map.tiles.map((t, i) => (other.includes(i) ? { ...t, gate: undefined } : t))
          expect(explore({ ...ground, tiles }, v.x, v.y, out).end, at).toBeGreaterThanOrEqual(0)
        }
      })
    }
  })

  it('hradba s rovnou šikmou bránou je uzavřená pro každý poloměr', () => {
    for (let wall = 12; wall <= 40; wall++) {
      const seen = new Set(['0,0'])
      const queue = [[0, 0]]
      for (const [x, y] of queue) {
        expect(Math.hypot(x, y), `${wall}`).toBeLessThan(wall + 1.2)
        for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (seen.has(`${a},${b}`) || arenaWall(wall, a, b)) continue
          seen.add(`${a},${b}`)
          queue.push([a, b])
        }
      }
      const gate = arenaGate(wall)
      expect([-2, -1, 0, 1, 2].map((i) => arenaWall(wall, gate + i, gate)), `${wall}`).toEqual([true, true, true, true, true])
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
