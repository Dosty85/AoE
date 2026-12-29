import { SIM_HZ } from '@shared/constants'
import { SWORD } from '@shared/data/nature'
import type { SeenSite } from '@shared/sim/legends/sites'
import { isFootman } from '@shared/sim/legends/sword'
import type { Entity, GameState } from '@shared/sim/state'
import { VisitBlock, visitBlock } from '@shared/sim/visit'
import type { Order } from './orders'

const TRY = `Zkusí vytáhnout Excalibur: ${SWORD.takes} s, šance ${Math.round(SWORD.chance * 100)} %, každý voják jen jednou`

/** Proč to teď nejde. */
function why(state: GameState, { readyAt }: SeenSite, blocked: VisitBlock): string {
  if (blocked === 'tried') return 'Tenhle voják už to zkusil, pošli jiného'
  if (readyAt > state.tick) return `Další pokus o meč máš za ${Math.ceil((readyAt - state.tick) / SIM_HZ)} s`
  return 'O meč se právě někdo pokouší, počkej chvilku'
}

/** Pokus o Excalibur. Hráč smí jednou za minutu, tak jde jen nejbližší, kdo to ještě nezkusil. Null = obyčejný rozkaz. */
export function swordOrder(state: GameState, units: Entity[], site: SeenSite | null | undefined): Order | null {
  if (site?.kind !== 'sword' || site.taken) return null
  const men = units.filter(isFootman)
  if (!men.length) return null
  const fit = men.filter((e) => !e.tried)
  const away = (e: Entity): number => Math.hypot(e.x - site.x, e.y - site.y)
  const man = (fit.length ? fit : men).reduce((a, b) => (away(b) < away(a) ? b : a))
  const blocked = visitBlock(state, man.owner, site.id, undefined, man)
  if (blocked) return { kind: 'none', commands: [], note: why(state, site, blocked) }
  return { kind: 'visit', commands: [{ type: 'visit', ids: [man.id], targetId: site.id }], note: TRY }
}
