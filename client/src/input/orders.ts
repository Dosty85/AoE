import { GameMap, tileAt } from '@shared/types'
import { Entity } from '@shared/sim/state'
import { Command } from '@shared/sim/step'

export interface Tile {
  gx: number
  gy: number
}

/** Co je pod kurzorem. */
export interface Hover {
  enemy: Entity | null
  resource: Tile | null // zdroj trefený přes sprite (koruna stromu přesahuje svou dlaždici)
  ground: Tile
}

export type OrderKind = 'move' | 'gather' | 'attack' | 'none'
export interface Order {
  kind: OrderKind
  command: Command | null
}

/** Co udělá pravý klik. Jediné místo, kde se to rozhoduje. */
export function resolveOrder(map: GameMap, units: Entity[], hover: Hover): Order {
  const ids = units.map((e) => e.id)
  if (!ids.length) return { kind: 'none', command: null }
  if (hover.enemy) return { kind: 'attack', command: { type: 'attack', ids, targetId: hover.enemy.id } }

  const villagers = units.filter((e) => e.kind === 'villager').map((e) => e.id)
  if (villagers.length) {
    const { gx, gy } = hover.resource ?? hover.ground
    const tile = tileAt(map, gx, gy)
    if (tile?.resource && tile.amount > 0) {
      return { kind: 'gather', command: { type: 'gather', ids: villagers, gx, gy } }
    }
  }

  const { gx, gy } = hover.ground
  if (!tileAt(map, gx, gy)) return { kind: 'none', command: null }
  return { kind: 'move', command: { type: 'move', ids, tx: gx, ty: gy } }
}
