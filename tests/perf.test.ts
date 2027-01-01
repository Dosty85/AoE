import { describe, expect, it } from 'vitest'
import { SIM_HZ } from '@shared/constants'
import { defaultSettings } from '@shared/match'
import { generateMap } from '@shared/sim/mapgen'
import { natureSystem, startEvent } from '@shared/sim/nature'
import { rememberBubbles } from '@shared/sim/nature/kraken'
import { rememberSites } from '@shared/sim/legends/sites'
import { createMatch, initMatch } from '@shared/sim/setup'
import { GameState, UnitKind, createState, spawn } from '@shared/sim/state'
import { nearestWalkable } from '@shared/sim/pathfinding'
import { applyCommand, step } from '@shared/sim/step'

// Hranice jsou volné, aby test nepadal na vytíženém stroji: naměřeno 10 ms na rozkaz, 0,9 ms na krok a 18 ms na nejhorší krok s frontou rozkazů.

function battle(size: 60 | 120, kinds: readonly UnitKind[] = ['soldier']): { s: GameState; ids: number[][] } {
  const s = createState(generateMap(11, size, 'arabia', 2))
  initMatch(s)
  const ids = s.map.starts.map(({ x, y }, p) =>
    Array.from({ length: 100 }, (_, i) => {
      const at = nearestWalkable(s.map, Math.min(size - 1, x - 5 + (i % 12)), Math.min(size - 1, y - 5 + Math.floor(i / 12)))!
      return spawn(s, p, kinds[i % kinds.length], at.x, at.y).id
    }),
  )
  return { s, ids }
}

const best = (runs: number, fn: () => number): number => Math.min(...Array.from({ length: runs }, fn))

describe('výkon', () => {
  it('rozkaz pro 200 jednotek na velké mapě', () => {
    const ms = best(5, () => {
      const { s, ids } = battle(120)
      const t = performance.now()
      applyCommand(s, { type: 'move', ids: ids.flat(), tx: 60, ty: 60 })
      return performance.now() - t
    })
    expect(ms).toBeLessThan(50)
  })

  it('200 jednotek s dlouhou frontou rozkazů', () => {
    const ms = best(3, () => {
      const { s, ids } = battle(120)
      for (const p of [0, 1]) for (const [tx, ty] of [[60, 60], [12, 100], [100, 12], [60, 25]]) applyCommand(s, { type: 'move', ids: ids[p], tx, ty, queue: true })
      let worst = 0
      for (let i = 0; i < 1500; i++) {
        const t = performance.now()
        step(s, 0.05)
        worst = Math.max(worst, performance.now() - t)
      }
      return worst
    })
    expect(ms).toBeLessThan(50)
  })

  it('zeď přes cestu velké armády', () => {
    const ms = best(3, () => {
      const { s, ids } = battle(120)
      const { x, y } = s.map.starts[0]
      const [east, south] = [x < 60 ? 1 : -1, y < 60 ? 1 : -1]
      s.players[0].wood = 9999
      applyCommand(s, { type: 'move', ids: ids[0], tx: x + 60 * east, ty: y + 40 * south })
      const t = performance.now()
      applyCommand(s, { type: 'buildLine', player: 0, ids: [], kind: 'palisadeWall', gx: x + 12 * east, gy: y - 8 * south, tx: x + 12 * east, ty: y + 50 * south })
      return performance.now() - t
    })
    expect(ms).toBeLessThan(150)
  })

  it('krok bitvy 200 jednotek', () => {
    const ms = best(3, () => {
      const { s, ids } = battle(60)
      applyCommand(s, { type: 'attackMove', ids: ids[0], tx: 24, ty: 24 })
      applyCommand(s, { type: 'attackMove', ids: ids[1], tx: 24, ty: 24 })
      const t = performance.now()
      for (let i = 0; i < 400; i++) step(s, 0.05)
      return (performance.now() - t) / 400
    })
    expect(ms).toBeLessThan(3)
  })

  it('krysař, kterého cestou nikdo neuslyší', () => {
    const [p] = defaultSettings().players
    const s = createMatch(defaultSettings({ mapType: 'arabia', size: 180, seed: 3, legends: true, nature: 'off', players: Array.from({ length: 8 }, () => ({ ...p })) }), 3)
    const at = s.map.starts[1]
    s.entities = s.entities.filter((e) => e.owner !== 1 || e.kind === 'townCenter')
    s.tick = 10 * 60 * SIM_HZ
    // nečinný vesničan na druhém konci mapy, celý okruh se tak prohledává zbytečně
    const far = nearestWalkable(s.map, 143 - at.x, 143 - at.y)!
    spawn(s, 1, 'villager', far.x, far.y)
    const ms = best(5, () => {
      const t = performance.now()
      expect(startEvent(s, 'piper', 1)).toBeNull()
      return performance.now() - t
    })
    expect(ms).toBeLessThan(50)
  })

  it('příroda a legendy s osmi hráči', () => {
    const [p] = defaultSettings().players
    const ms = best(3, () => {
      const s = createMatch(defaultSettings({ mapType: 'coast', size: 180, seed: 3, legends: true, nature: 'high', players: Array.from({ length: 8 }, () => ({ ...p })) }), 3)
      for (const { x, y } of s.map.starts) for (let i = 0; i < 50; i++) spawn(s, i % 8, 'soldier', x, y)
      s.tick = 6 * 60 * SIM_HZ
      startEvent(s, 'storm', 1)
      natureSystem(s, 0.05)
      const krakens = s.entities.filter((e) => e.kind === 'kraken')
      expect(krakens).toHaveLength(2)
      for (const { x, y } of krakens) for (let i = 0; i < 40; i++) spawn(s, i % 8, 'galley', x + (i % 8) - 4, y)
      const t = performance.now()
      for (let i = 0; i < 200; i++, s.tick++) {
        natureSystem(s, 0.05)
        rememberSites(s)
        rememberBubbles(s)
      }
      return (performance.now() - t) / 200
    })
    // hrubá pojistka, ne měření: přírody je v kroku pár setin až desetin ms, celý krok s osmi hráči stojí kolem 2 ms
    expect(ms).toBeLessThan(0.5)
  })

  it('krok bitvy se střelami, stroji a mnichy', () => {
    const ms = best(3, () => {
      const { s, ids } = battle(60, ['champion', 'arbalester', 'paladin', 'onager', 'scorpion', 'halberdier', 'monk', 'cappedRam'])
      for (const p of [0, 1]) applyCommand(s, { type: 'attackMove', ids: ids[p], tx: 24, ty: 24 })
      const t = performance.now()
      for (let i = 0; i < 400; i++) step(s, 0.05)
      return (performance.now() - t) / 400
    })
    expect(ms).toBeLessThan(4)
  })
})
