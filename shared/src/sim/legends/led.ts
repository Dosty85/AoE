import { SIM_HZ } from '../../constants'
import { PIPER } from '../../data/nature'
import { findPath } from '../pathfinding'
import { dist } from '../shots'
import { Entity, GameState, Vec, clearOrders, entityById } from '../state'
import { groundFor } from '../water'
import { isLured } from '../wild'

// Kdo šel za krysařem a jde zpátky. Dokud není doma, vlci ho nechají být a ovci si nikdo nepřivlastní.

/** Odkud krysař koho vzal. */
export interface Led extends Vec {
  lead: number | null // za kým ovce chodila
  until?: number // krok, kdy se cesta zpátky vzdá, chybí = ještě jde za krysařem
}

const LOOK = 10 // kroků mezi kontrolami, každý jindy
const RETRY = 2 // s, po kterých znovu hledá cestu, kdo se zasekl
const HOME = 1 // tak blízko svému místu už je doma

/** Pošle ho zpátky na jeho místo. Poslouchá hned a rozkazem cesta končí, viz clearOrders. */
export function sendHome(state: GameState, e: Entity, led: Led): void {
  clearOrders(e)
  e.led = { ...led, until: led.until ?? state.tick + PIPER.back * SIM_HZ }
  e.path = findPath(groundFor(state.map, e), e.x, e.y, led.x, led.y)
  e.pathCd = RETRY
}

/** Kdo došel domů nebo to po čase vzdal, je zase jako každý jiný. */
export function homingSystem(state: GameState): void {
  for (const e of state.entities) {
    const { led } = e
    if (!led || isLured(e) || (state.tick + e.id) % LOOK) continue
    if (dist(e, led) > HOME && state.tick < led.until!) {
      if (!e.path.length && e.pathCd <= 0) sendHome(state, e, led)
      continue
    }
    delete e.led
    const lead = led.lead === null ? undefined : entityById(state, led.lead)
    if (lead && lead.hp > 0 && lead.owner === e.owner) Object.assign(e, { task: 'follow', site: lead.id })
  }
}
