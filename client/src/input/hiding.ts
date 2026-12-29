import { canHide } from '@shared/sim/garrison'
import { Entity, GameState, createEntity, isUnit } from '@shared/sim/state'
import { defFor } from '@shared/sim/stats'

const CASTLE = createEntity(-1, -1, 'castle', 0, 0)

/** Schová se jednotka aspoň do budovy? Stroje nikam. */
export const canHideAnywhere = (e: Entity): boolean => canHide(e, CASTLE)

/** Vejde se do budovy nebo vozu ještě někdo? */
export const hasRoom = (state: GameState, host: Entity): boolean =>
  host.buildLeft <= 0 && host.heldBy === null && host.garrison.length < defFor(state, host).garrison

/**
 * Kam se jde schovat obyčejným pravým klikem: obranné stavby a vozy. Do kasáren nebo tržiště jen s Altem,
 * jinak by v nich mizelo vojsko, které mělo jen projít kolem.
 */
export const isShelter = (host: Entity, state: GameState): boolean => {
  const { garrison, attack } = defFor(state, host)
  return garrison > 0 && (isUnit(host.kind) || attack !== null)
}
