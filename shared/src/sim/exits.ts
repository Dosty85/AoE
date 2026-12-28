import { groundOf, labelRegions, nearestWalkable, walkable } from './pathfinding'
import { Entity, GameState, Vec } from './state'

const south = (b: Entity): Vec => ({ x: b.x, y: b.y + 100 })

/** Volná dlaždice těsně u budovy (nebo vozu) na straně, kam má jednotka jít, pro loď na vodě. Null = žádná není. */
export function doorOf(state: GameState, b: Entity, to: Vec = south(b), water = false): Vec | null {
  const ground = groundOf(state.map, b.owner, water)
  const [cx, cy] = [Math.round(b.x), Math.round(b.y)]
  const r = b.radius + 1
  const doors: Vec[] = []
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if (walkable(ground, x, y)) doors.push({ x, y })
  if (!doors.length) return null
  const away = (d: Vec): number => (d.x - to.x) ** 2 + (d.y - to.y) ** 2
  const best = (list: Vec[]): Vec => list.reduce((a, d) => (away(d) < away(a) ? d : a))
  if (!water) return best(doors)
  // loď ať nevyjede do louže, když je vedle moře
  const label = labelRegions(ground)
  const area = new Map<number, number>()
  for (const l of label) if (l) area.set(l, (area.get(l) ?? 0) + 1)
  const size = (d: Vec): number => area.get(label[d.y * ground.size + d.x])!
  const largest = Math.max(...doors.map(size))
  return best(doors.filter((d) => size(d) === largest))
}

/** Kudy z budovy. Když je obestavěná, tak na nejbližší volné místo. */
export function exitOf(state: GameState, b: Entity, to?: Vec, water = false): Vec {
  const [x, y] = [Math.round(b.x), Math.round(b.y)]
  return doorOf(state, b, to, water) ?? nearestWalkable(groundOf(state.map, b.owner, water), x, y) ?? { x, y }
}
