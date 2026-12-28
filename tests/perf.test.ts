import { describe, expect, it } from 'vitest'
import { generateMap } from '@shared/sim/mapgen'
import { initMatch } from '@shared/sim/setup'
import { GameState, createState, spawn } from '@shared/sim/state'
import { nearestWalkable } from '@shared/sim/pathfinding'
import { applyCommand, step } from '@shared/sim/step'

// Hranice jsou volné, aby test nepadal na vytíženém stroji. Skutečná čísla vypisuje.

function battle(size: 48 | 96): { s: GameState; ids: number[][] } {
  const s = createState(generateMap(11, size, 'arabia', 2))
  initMatch(s)
  const ids = s.map.starts.map(({ x, y }, p) =>
    Array.from({ length: 100 }, (_, i) => {
      const at = nearestWalkable(s.map, Math.min(size - 1, x - 5 + (i % 12)), Math.min(size - 1, y - 5 + Math.floor(i / 12)))!
      return spawn(s, p, 'soldier', at.x, at.y).id
    }),
  )
  return { s, ids }
}

const best = (runs: number, fn: () => number): number => Math.min(...Array.from({ length: runs }, fn))

describe('výkon', () => {
  it('rozkaz pro 200 jednotek na velké mapě', () => {
    const ms = best(5, () => {
      const { s, ids } = battle(96)
      const t = performance.now()
      applyCommand(s, { type: 'move', ids: ids.flat(), tx: 48, ty: 48 })
      return performance.now() - t
    })
    console.log(`přesun 200 jednotek ${ms.toFixed(1)} ms`)
    expect(ms).toBeLessThan(50)
  })

  it('krok bitvy 200 jednotek', () => {
    let worst = 0
    const ms = best(3, () => {
      const { s, ids } = battle(48)
      applyCommand(s, { type: 'attackMove', ids: ids[0], tx: 24, ty: 24 })
      applyCommand(s, { type: 'attackMove', ids: ids[1], tx: 24, ty: 24 })
      const t = performance.now()
      worst = 0
      for (let i = 0; i < 400; i++) {
        const u = performance.now()
        step(s, 0.05)
        worst = Math.max(worst, performance.now() - u)
      }
      return (performance.now() - t) / 400
    })
    console.log(`krok ${ms.toFixed(2)} ms, nejhorší ${worst.toFixed(1)} ms`)
    expect(ms).toBeLessThan(3)
  })
})
