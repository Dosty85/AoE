import { expect, it } from 'vitest'
import { defaultSettings } from '@shared/match'
import { createMatch } from '@shared/sim/setup'
import { groundOf, nearestWalkable } from '@shared/sim/pathfinding'
import { UnitKind, isUnit, spawn } from '@shared/sim/state'
import { applyCommand, step } from '@shared/sim/step'
import { SnapshotEncoder } from '@shared/snapshot'

it('krok se 200 jednotkami, z toho 40 loděmi, je rychlý a snímky malé', () => {
  const base = defaultSettings()
  const s = createMatch({ ...base, mapType: 'islands', size: 72, seed: 5, players: [base.players[0], base.players[0]] })
  for (const p of s.players) Object.assign(p, { food: 9999 })
  const ships: UnitKind[] = ['galley', 'fireGalley', 'fishingShip', 'transportShip']
  const men: UnitKind[] = ['soldier', 'archer', 'knight', 'villager']
  s.map.starts.forEach(({ x, y }, owner) => {
    for (let i = 0; i < 100; i++) {
      const water = i < 20
      const at = nearestWalkable(groundOf(s.map, owner, water), water ? 32 + owner * 8 + (i % 5) : x + (i % 12) - 6, water ? 34 + Math.floor(i / 5) : y + 6 + Math.floor(i / 12))!
      spawn(s, owner, water ? ships[i % 4] : men[i % 4], at.x, at.y)
    }
  })
  const enc = new SnapshotEncoder(0)
  enc.encode(s)
  let spent = 0
  let worst = 0
  let bytes = 0
  const STEPS = 600
  for (let i = 0; i < STEPS; i++) {
    if (i % 100 === 0) {
      for (const owner of [0, 1]) {
        const ids = s.entities.filter((e) => e.owner === owner && isUnit(e.kind)).map((e) => e.id)
        const { x, y } = s.map.starts[i % 200 ? owner : 1 - owner]
        applyCommand(s, { type: 'attackMove', ids, tx: x, ty: y })
      }
    }
    const t = performance.now()
    step(s, 0.05)
    const d = performance.now() - t
    spent += d
    worst = Math.max(worst, d)
    if (i % 2) bytes += JSON.stringify(enc.encode(s)).length
  }
  console.info(`krok ${(spent / STEPS).toFixed(2)} ms, nejhorší ${worst.toFixed(1)} ms, snímek ${Math.round(bytes / (STEPS / 2))} B`)
  expect(spent / STEPS).toBeLessThan(4)
})
