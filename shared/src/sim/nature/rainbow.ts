import { RAINBOW } from '../../data/nature'
import type { Rule } from '../nature'
import type { GameState } from '../state'

/** Duha je nad celou mapou. */
export const rainbow: Rule = {
  place: ({ map: { size } }) => ({ at: { x: Math.floor(size / 2), y: Math.floor(size / 2) }, radius: size }),
}

/** Kolikrát rychleji teď nesou pole, všem stejně. */
export const fieldBoost = (state: GameState): number =>
  state.nature?.events.some((e) => e.kind === 'rainbow' && !e.show) ? RAINBOW.boost : 1
