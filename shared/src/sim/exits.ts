import { groundOf, nearestWalkable, walkable } from './pathfinding'
import { Entity, GameState, Vec } from './state'

/** Volná dlaždice u budovy (nebo vozu) na straně, kam má jednotka jít. Bez cíle vyjde dolů. */
export function exitOf(state: GameState, b: Entity, to: Vec = { x: b.x, y: b.y + 100 }): Vec {
  const ground = groundOf(state.map, b.owner)
  const [cx, cy] = [Math.round(b.x), Math.round(b.y)]
  const r = b.radius + 1
  let best: Vec | null = null
  let bd = Infinity
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (!walkable(ground, x, y)) continue
      const d = (x - to.x) ** 2 + (y - to.y) ** 2
      if (d < bd) {
        bd = d
        best = { x, y }
      }
    }
  }
  return best ?? nearestWalkable(ground, cx, cy) ?? { x: cx, y: cy }
}
