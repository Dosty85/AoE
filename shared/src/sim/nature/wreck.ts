import { WRECK } from '../../data/nature'
import type { Rule } from '../nature'
import { ashore, dropGold, spotsOf } from './places'

/** Moře vyplaví loď se zlatem. Trup kreslí klient z události, hromádky leží, dokud je někdo nesebere. */
export const wreck: Rule = {
  place(state) {
    const spot = ashore(state)
    return spot && { ...spot, radius: 2 }
  },
  begin(state, ev) {
    for (const at of spotsOf(ev)) dropGold(state, at, WRECK.piles, WRECK.each)
  },
}
