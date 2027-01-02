import { describe, expect, it } from 'vitest'
import { ResourceKind } from '@shared/types'
import { buildBlock, trainBlock } from '@shared/sim/availability'
import { Entity, GameState, isUnit, popCap, popUsed } from '@shared/sim/state'
import { applyCommand, siteFree, step } from '@shared/sim/step'
import { newMatch } from './helpers'

const VILLAGERS = 16

function nearest(s: GameState, tc: Entity, kind: ResourceKind): { gx: number; gy: number } {
  const { size, tiles } = s.map
  const all = tiles.flatMap((t, i) => (t.resource === kind ? [{ gx: i % size, gy: Math.floor(i / size) }] : []))
  return all.sort((a, b) => Math.hypot(a.gx - tc.x, a.gy - tc.y) - Math.hypot(b.gx - tc.x, b.gy - tc.y))[0]
}

/** Slušný hráč: vesničany bez prostojů, domy včas, pak vojáky. */
function play(s: GameState): void {
  const mine = s.entities.filter((e) => e.owner === 0)
  const tc = mine.find((e) => e.kind === 'townCenter')!
  const barracks = mine.filter((e) => e.kind === 'barracks')
  const men = mine.filter((e) => e.kind === 'villager')
  if (popCap(s, 0) - popUsed(s, 0) < 4 && !mine.some((e) => e.kind === 'house' && e.buildLeft > 0) && !buildBlock(s, 0, 'house')) {
    for (let r = 4, done = false; r < 9 && !done; r++) {
      for (let k = -r; k <= r && !done; k++) {
        if (!siteFree(s, 0, 'house', tc.x + k, tc.y + r)) continue
        applyCommand(s, { type: 'build', ids: [], player: 0, kind: 'house', gx: tc.x + k, gy: tc.y + r })
        done = true
      }
    }
  }
  if (men.length + tc.queue.length < VILLAGERS && tc.queue.length < 2) applyCommand(s, { type: 'train', buildingId: tc.id, unit: 'villager' })
  if (men.length >= 8) for (const b of barracks) if (b.queue.length < 2 && !trainBlock(s, b, 'soldier')) applyCommand(s, { type: 'train', buildingId: b.id, unit: 'soldier' })
  const want: ResourceKind[] = ['food', 'food', 'wood', 'food', 'gold']
  men.forEach((e, i) => {
    if (e.task === 'idle') applyCommand(s, { type: 'gather', ids: [e.id], ...nearest(s, tc, want[i % want.length]) })
  })
}

describe('N-07: první vážný útok', () => {
  it('kolem 5. minuty má slušný hráč armádu, která nebráněné Town Center zboří', () => {
    const s = newMatch()
    s.entities = s.entities.filter((e) => !(e.owner === 1 && e.kind === 'scoutCavalry'))
    const foe = s.entities.find((e) => e.owner === 1 && e.kind === 'townCenter')!
    let ready = 0
    while (s.tick < 20 * 60 * 9 && !s.over) {
      if (s.tick % 20 === 0) {
        play(s)
        const army = s.entities.filter((e) => e.owner === 0 && e.kind === 'soldier')
        if (!ready && army.length >= 18) {
          ready = s.tick / 20
          applyCommand(s, { type: 'attack', ids: army.map((e) => e.id), targetId: foe.id })
        }
      }
      step(s, 0.05)
    }
    expect(ready).toBeGreaterThan(3 * 60)
    expect(ready).toBeLessThan(6 * 60)
    expect(s.winners).toEqual([0])
    expect(s.entities.filter((e) => isUnit(e.kind)).length).toBeGreaterThan(0)
  })
})
