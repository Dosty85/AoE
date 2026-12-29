import { MERCENARY } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { settle as pay } from '../purse'
import type { Entity, GameState } from '../state'
import { depart, joinPlayer, meetingSpot, settle, tellPrize, untilTaken } from './visitors'

/** Žoldák sedí u ohně zhruba stejně daleko od všech. */
function place(state: GameState): Place | null {
  const at = meetingSpot(state)
  return at && { at, radius: MERCENARY.radius }
}

const begin = (state: GameState, ev: NatureEvent): void => void settle(state, ev, MERCENARY.looks, ev.at, 1)

/** Návštěvník zaplatil, žoldák je jeho. Jestli má hráč z čeho, ověřil visitBlock. */
export function hire(state: GameState, visitor: Entity, merc: Entity): void {
  const boss = state.players[visitor.owner]
  pay(boss, { gold: MERCENARY.price }, -1)
  joinPlayer(state, merc, boss, MERCENARY.troop[boss.age])
  tellPrize(state, 'mercenary', boss.id, merc)
}

export const mercenary: Rule = { place, begin, tick: untilTaken, end: depart }
