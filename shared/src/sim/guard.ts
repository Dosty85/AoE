import { Entity, GameState, clearOrders, entityById, footprintDist } from './state'
import { allied } from './diplomacy'
import { canSee } from './sight'
import { spotFinder } from './spots'
import { isMerchant } from './wild'

// Doprovod: jednotka chodí za chráněným (`site`) a pustí se do toho, kdo mu ublíží (viz alarm v combat.ts).

const BESIDE = 2 // jak blízko se drží
const STRAY = 1 // o kolik smí cíl cesty zaostat, než se hledá nová
const LOOK_EVERY = 10 // kroků mezi pohledy, kde chráněný je

/** Koho jde doprovázet: vlastního, spojence a kupce, dokud ho nikdo neokradl. */
export const mayGuard = (state: GameState, player: number, ward: Entity): boolean => allied(state, player, ward.owner) || (isMerchant(ward) && ward.carry > 0)

export const guards = (e: Entity, ward: Entity): boolean => e.task === 'guard' && e.site === ward.id && e.target === null

export function guardSystem(state: GameState): void {
  for (const e of state.entities) {
    if (e.task !== 'guard' || e.target !== null) continue
    const ward = entityById(state, e.site!)
    if (!ward || ward.hp <= 0 || !mayGuard(state, e.owner, ward)) {
      clearOrders(e)
      continue
    }
    if ((state.tick + e.id) % LOOK_EVERY) continue
    if (isMerchant(ward) && !canSee(state, e.owner, ward)) {
      if (!e.path.length) clearOrders(e) // kupec se mu ztratil v mlze
      continue
    }
    const end = e.path[e.path.length - 1] ?? e
    if (footprintDist(ward, end.x, end.y) <= BESIDE + STRAY) {
      // sám neskončí, ale na další rozkaz ve frontě pustí
      if (!e.path.length && e.plan.length) clearOrders(e)
      continue
    }
    const path = spotFinder(state, e)(ward, BESIDE)
    if (path) e.path = path
    else if (e.plan.length) clearOrders(e)
  }
}
