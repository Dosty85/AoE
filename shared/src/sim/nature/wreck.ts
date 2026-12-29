import { WRECK } from '../../data/nature'
import type { Rule } from '../nature'
import { ashore, dropGold } from './places'

/** Moře vyplaví loď se zlatem. Trup kreslí klient z události, hromádky leží, dokud je někdo nesebere. */
export const wreck: Rule = {
  place: (state) => ashore(state, 2),
  begin: (state, { at }) => dropGold(state, at, WRECK.piles, WRECK.each),
}
