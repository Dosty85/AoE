import { COMBAT } from '../constants'
import { Entity, GameState, entityById, footprintDist, isUnit, setBuildingBlocked } from './state'
import { pathWithin } from './pathfinding'

/** Nejbližší nepřátelská entita v dohledu (jiný hráč, ne příroda). */
function enemyInSight(state: GameState, e: Entity, sight: number): Entity | null {
  let best: Entity | null = null
  let bd = sight
  for (const o of state.entities) {
    if (o.owner === e.owner || o.owner < 0 || o.hp <= 0) continue
    const d = footprintDist(o, e.x, e.y)
    if (d < bd) {
      bd = d
      best = o
    }
  }
  return best
}

export function combatSystem(state: GameState, dt: number): void {
  for (const e of state.entities) {
    if (!isUnit(e.kind)) continue
    if (e.atkCd > 0) e.atkCd -= dt
    if (e.pathCd > 0) e.pathCd -= dt
    const stat = COMBAT[e.kind]

    let tgt = e.target != null ? entityById(state, e.target) ?? null : null
    if (tgt && tgt.hp <= 0) {
      tgt = null
      e.target = null
    }
    // auto-zaměření, když je voják nečinný
    if (!tgt && e.aggro && e.path.length === 0 && e.task !== 'gather') {
      tgt = enemyInSight(state, e, stat.sight)
      e.target = tgt ? tgt.id : null
    }
    if (!tgt) continue

    const d = footprintDist(tgt, e.x, e.y)
    if (d <= stat.range) {
      e.path = []
      if (e.atkCd <= 0) {
        tgt.hp -= stat.damage
        e.atkCd = stat.cooldown
      }
    } else if (e.path.length === 0 && e.pathCd <= 0) {
      const goal = tgt
      const path = pathWithin(state.map, e.x, e.y, stat.range, (x, y) => footprintDist(goal, x, y))
      if (path) e.path = path
      else e.pathCd = 1 // cíl je odříznutý, celou mapu neprohledávej každý krok
    }
  }
}

/** Odstraní entity s hp<=0, uvolní dlaždice po budovách. */
export function removeDead(state: GameState): void {
  if (!state.entities.some((e) => e.hp <= 0)) return
  for (const e of state.entities) {
    if (e.hp <= 0 && !isUnit(e.kind)) setBuildingBlocked(state, e, false)
  }
  state.entities = state.entities.filter((e) => e.hp > 0)
}
