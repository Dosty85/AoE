import { isSoldier } from '@shared/sim/nature/merchant'
import { Entity, GameState } from '@shared/sim/state'
import { visitBlock, visitTarget } from '@shared/sim/visit'
import { isMerchant } from '@shared/sim/wild'
import { ESCORT_NOTE, ROB_RISK, VISIT_NOTE } from '../ui/names'
import type { Order } from './orders'

const idsOf = (all: Entity[]): number[] => all.map((e) => e.id)

/** Doprovod kupce. Jen vojáci a jen dokud má u sebe zlato, jinak poznámka řekne, proč to nejde. Null = není to kupec. */
export function escortOrder(units: Entity[], who: Entity): Order | null {
  if (!isMerchant(who)) return null
  const guards = units.filter(isSoldier)
  if (!who.carry || !guards.length) return { kind: 'none', commands: [], note: ESCORT_NOTE.no[who.carry ? 'wrongUnit' : 'gone'] }
  return { kind: 'guard', commands: [{ type: 'guard', ids: idsOf(guards), targetId: who.id }], note: ESCORT_NOTE.does }
}

/** Jednání na místě: jde ten, kdo smí. Když nesmí nikdo, poznámka řekne proč. `raids` = v zápase chodí nájezdníci. Null = tady se nejedná, jen se tam dojde. */
export function visitOrder(state: GameState, units: Entity[], targetId: number, raids = true): Order | null {
  const me = units[0].owner
  const seen = visitTarget(state, me, targetId)
  const note = seen && VISIT_NOTE[seen.kind]
  if (!note) return null
  const able = units.filter((e) => !visitBlock(state, me, targetId, undefined, e))
  if (!able.length) return { kind: 'none', commands: [], note: note.no[visitBlock(state, me, targetId) ?? 'wrongUnit'] }
  const rob = seen.kind === 'merchant'
  return { kind: rob ? 'rob' : 'visit', commands: [{ type: 'visit', ids: idsOf(able), targetId }], note: rob && raids ? `${note.does}. ${ROB_RISK}` : note.does }
}
