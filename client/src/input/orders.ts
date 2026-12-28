import { GameMap, tileAt } from '@shared/types'
import { TRAINS } from '@shared/constants'
import { Entity, GameState, footprintDist, isUnit } from '@shared/sim/state'
import { Command } from '@shared/sim/step'
import { natureOrder } from './natureOrders'

export interface Tile {
  gx: number
  gy: number
}

/** Co je pod kurzorem. */
export interface Hover {
  enemy: Entity | null
  own: Entity | null
  resource: Tile | null // zdroj trefený přes sprite (koruna stromu přesahuje svou dlaždici)
  ground: Tile
}

export type OrderKind = 'move' | 'gather' | 'attack' | 'attackMove' | 'assist' | 'rally' | 'none'
export interface Order {
  kind: OrderKind
  commands: Command[]
}

const NONE: Order = { kind: 'none', commands: [] }

const needsHelp = (b: Entity): boolean => !isUnit(b.kind) && (b.buildLeft > 0 || b.hp < b.maxHp)

/** Co udělá pravý klik s daným výběrem. Jediné místo, kde se to rozhoduje. */
export function resolveOrder(map: GameMap, selection: Entity[], hover: Hover): Order {
  const units = selection.filter((e) => isUnit(e.kind))
  if (!units.length) return rallyOrder(map, selection, hover)
  const special = natureOrder(map, units, hover)
  if (special) return special
  const ids = units.map((e) => e.id)
  if (hover.enemy) return { kind: 'attack', commands: [{ type: 'attack', ids, targetId: hover.enemy.id }] }

  const villagers = units.filter((e) => e.kind === 'villager').map((e) => e.id)
  if (villagers.length) {
    if (hover.own && needsHelp(hover.own)) {
      return { kind: 'assist', commands: [{ type: 'assist', ids: villagers, buildingId: hover.own.id }] }
    }
    const { gx, gy } = hover.resource ?? hover.ground
    const tile = tileAt(map, gx, gy)
    if (tile?.resource && tile.amount > 0) {
      return { kind: 'gather', commands: [{ type: 'gather', ids: villagers, gx, gy }] }
    }
  }

  const { gx, gy } = hover.ground
  if (!tileAt(map, gx, gy)) return NONE
  return { kind: 'move', commands: [{ type: 'move', ids, tx: gx, ty: gy }] }
}

/** Kam půjdou vycvičené jednotky, u všech vybraných budov, které něco cvičí. */
function rallyOrder(map: GameMap, selection: Entity[], hover: Hover): Order {
  const { gx, gy } = hover.resource ?? hover.ground
  const from = selection.filter((e) => !isUnit(e.kind) && TRAINS[e.kind].length > 0)
  if (!from.length || !tileAt(map, gx, gy)) return NONE
  return { kind: 'rally', commands: from.map((b) => ({ type: 'rally', buildingId: b.id, gx, gy })) }
}

/** Klik v režimu útoku za pochodu: na nepřítele útočí, jinak jdou a cestou napadnou, koho potkají. */
export function resolveAttackMove(map: GameMap, selection: Entity[], hover: Hover): Order {
  const ids = selection.filter((e) => isUnit(e.kind)).map((e) => e.id)
  const { gx, gy } = hover.ground
  if (!ids.length) return NONE
  if (hover.enemy) return { kind: 'attack', commands: [{ type: 'attack', ids, targetId: hover.enemy.id }] }
  if (!tileAt(map, gx, gy)) return NONE
  return { kind: 'attackMove', commands: [{ type: 'attackMove', ids, tx: gx, ty: gy }] }
}

/** Co stojí na dlaždici. Pro příkazy zadané přes minimapu, kde není na co mířit přesně. */
export function hoverOnTile(state: GameState, me: number, ground: Tile): Hover {
  const at = (mine: boolean): Entity | null =>
    state.entities.find(
      (e) => e.owner >= 0 && (e.owner === me) === mine && footprintDist(e, ground.gx, ground.gy) <= (isUnit(e.kind) ? 0.7 : 0),
    ) ?? null
  return { enemy: at(false), own: at(true), resource: null, ground }
}
