import { GameMap, tileAt } from '@shared/types'
import { TRAINS } from '@shared/constants'
import { allied, hostile } from '@shared/sim/diplomacy'
import { Entity, GameState, footprintDist, isUnit } from '@shared/sim/state'
import { Command } from '@shared/sim/step'

export interface Tile {
  gx: number
  gy: number
}

/** Co je pod kurzorem. */
export interface Hover {
  enemy: Entity | null
  own: Entity | null
  ally?: Entity | null // spojencova budova se dá opravit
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
  const ids = units.map((e) => e.id)
  if (hover.enemy) return { kind: 'attack', commands: [{ type: 'attack', ids, targetId: hover.enemy.id }] }

  const villagers = units.filter((e) => e.kind === 'villager').map((e) => e.id)
  if (villagers.length) {
    const site = hover.own && needsHelp(hover.own) ? hover.own : hover.ally
    if (site && needsHelp(site) && (site === hover.own || site.buildLeft <= 0)) {
      return { kind: 'assist', commands: [{ type: 'assist', ids: villagers, buildingId: site.id }] }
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

export const isAlly = (state: GameState, me: number, e: Entity): boolean => e.owner !== me && allied(state, me, e.owner)

/** Co stojí na dlaždici. Pro příkazy zadané přes minimapu, kde není na co mířit přesně. */
export function hoverOnTile(state: GameState, me: number, ground: Tile): Hover {
  const at = (keep: (e: Entity) => boolean): Entity | null =>
    state.entities.find(
      (e) => e.owner >= 0 && keep(e) && footprintDist(e, ground.gx, ground.gy) <= (isUnit(e.kind) ? 0.7 : 0),
    ) ?? null
  return { enemy: at((e) => hostile(state, me, e.owner)), own: at((e) => e.owner === me), ally: at((e) => isAlly(state, me, e)), resource: null, ground }
}
