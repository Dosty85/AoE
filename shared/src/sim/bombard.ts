import { Attack } from '../data/defs'
import { UNITS, UnitDef } from '../data/units'
import { Entity, EntityKind, GameState, Vec, clearOrders, isUnit } from './state'
import { dist, launchAt } from './shots'
import { spotFinder, onFreeTile } from './spots'
import { REACH_SLACK } from './stance'
import { defFor } from './stats'

// Útok na zem: stroj střílí na místo, ať na něm je kdokoli, a sám od sebe nepřestane.

const RETRY = 1 // s, za jak dlouho zkusí cestu znovu, kdo se na dostřel nevešel

/** Umí střílet na místo? Kdo střílí a jeho střela zasáhne plochu. Trebuchet ne, jeho kámen trefí jen svůj cíl. */
export const canBombard = (k: EntityKind): boolean => isUnit(k) && !!UNITS[k].attack?.shot && !!UNITS[k].attack.blast

/** Je místo tak blízko, že tam stroj nedostřelí? */
export const tooNear = (state: GameState, e: Entity, at: Vec): boolean => dist(e, at) < (defFor(state, e).attack?.minRange ?? 0)

export function startBombarding(state: GameState, units: Entity[], at: Vec): void {
  for (const e of units) {
    if (!canBombard(e.kind) || tooNear(state, e, at)) continue
    clearOrders(e)
    Object.assign(e, { task: 'bombard', dest: { ...at } })
  }
}

/** Už stojí na dostřel a pálí. */
export const inPlace = (state: GameState, e: Entity): boolean =>
  e.task === 'bombard' && e.dest !== null && !e.path.length && dist(e, e.dest) <= defFor(state, e).attack!.range + REACH_SLACK

/** Jeden krok stroje, který má střílet na místo. Dojede na dostřel a pálí. Čeká-li další rozkaz, vystřelí jednou. */
export function bombard(state: GameState, e: Entity, def: UnitDef, attack: Attack): void {
  const at = e.dest!
  if (tooNear(state, e, at)) return clearOrders(e)
  if (dist(e, at) <= attack.range + REACH_SLACK && onFreeTile(state, e)) {
    e.path = []
    if (e.atkCd > 0) return
    e.atkCd = attack.reload
    launchAt(state, e, at, attack)
    if (e.plan.length) clearOrders(e)
    return
  }
  if (e.path.length || e.pathCd > 0) return
  const find = spotFinder(state, e)
  const goal = { ...at, radius: 0 }
  const path = find(goal, attack.range)
  if (path) e.path = path
  else if (find(goal, attack.range + def.sight)) e.pathCd = RETRY // místa jsou obsazená, počká
  else clearOrders(e)
}
