import { allied } from '../diplomacy'
import { GameState, isAnimal, isUnit } from '../state'
import type { Site } from './sites'

// Stonehenge: kdo je u kamenů sám nebo jen se spojenci, vidí z jejich středu široko daleko. Výhled z nich počítá sight.ts.

/** Kdo má právě teď výhled od kamenů. S nepřítelem u nich nikdo. */
export function watchers(state: GameState, { x, y, radius }: Site): number[] {
  const here = new Set<number>()
  for (const e of state.entities) {
    if (e.owner >= 0 && (e.x - x) ** 2 + (e.y - y) ** 2 <= radius ** 2 && isUnit(e.kind) && !isAnimal(e.kind) && e.hp > 0) here.add(e.owner)
  }
  const owners = [...here]
  return owners.every((a) => owners.every((b) => allied(state, a, b))) ? owners : []
}
