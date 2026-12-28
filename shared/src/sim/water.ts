import { BUILDINGS } from '../data/buildings'
import { UNITS } from '../data/units'
import { GameMap, tileAt } from '../types'
import { Ground, groundOf, walkable } from './pathfinding'
import { Entity, EntityKind, isUnit } from './state'

/** Pluje po vodě? */
export const afloat = (kind: EntityKind): boolean => isUnit(kind) && UNITS[kind].domain === 'water'

/** Mapa, jak ji vidí tahle jednotka: loď vodu, ostatní souš. */
export const groundFor = (map: GameMap, e: Pick<Entity, 'owner' | 'kind'>): Ground => groundOf(map, e.owner, afloat(e.kind))

export const onShore = (kind: EntityKind): boolean => !isUnit(kind) && BUILDINGS[kind].domain === 'water'

/** Jde na břeh postavit přístav? Střed je ve vodě, kus na souši, a vedle zbude místo pro loď i pro stavitele. */
export function shoreFree(map: GameMap, cx: number, cy: number, radius: number): boolean {
  if (tileAt(map, cx, cy)?.terrain !== 'water') return false
  let land = 0
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      const t = tileAt(map, x, y)
      if (!t || t.resource || t.built || t.farm || t.terrain === 'shallow' || (t.blocked && t.terrain !== 'water')) return false
      if (t.terrain !== 'water') land++
    }
  }
  return land > 0 && touches(map, cx, cy, radius, false) && touches(map, cx, cy, radius, true)
}

/** Je hned vedle půdorysu volná souš nebo volná voda? */
function touches(map: GameMap, cx: number, cy: number, radius: number, water: boolean): boolean {
  const [ground, r] = [groundOf(map, -1, water), radius + 1]
  for (let y = cy - r; y <= cy + r; y++)
    for (let x = cx - r; x <= cx + r; x++) if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) === r && walkable(ground, x, y)) return true
  return false
}
