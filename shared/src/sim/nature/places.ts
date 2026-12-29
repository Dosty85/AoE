import { nearestWalkable, walkable } from '../pathfinding'
import { dist } from '../shots'
import { regionsFor } from '../spots'
import type { Entity, GameState, Vec } from '../state'
import { afloat, groundFor } from '../water'
import { chance, pick } from './luck'

const TRIES = 400 // dlaždic, než se hledání vzdá
const AROUND: readonly Vec[] = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]].map(([x, y]) => ({ x, y }))

/** Náhodná dlaždice, která vyhovuje. Null = ani po mnoha pokusech žádná. */
export function findSpot(state: GameState, fits: (at: Vec) => boolean): Vec | null {
  const { size } = state.map
  for (let i = 0; i < TRIES; i++) {
    const at = { x: Math.floor(chance(state) * size), y: Math.floor(chance(state) * size) }
    if (fits(at)) return at
  }
  return null
}

/** Kam jednotka dopadne, když ji něco odhodí od `from`: nejdál `tiles` dlaždic a jen tam, odkud se dostane zpátky. Null = není kam. */
export function landing(state: GameState, e: Entity, from: Vec, tiles: number): Vec | null {
  const ground = groundFor(state.map, e)
  const { size } = ground
  const start = nearestWalkable(ground, Math.round(e.x), Math.round(e.y))
  if (!start) return null
  const label = regionsFor(state, e.owner, afloat(e.kind))
  const home = label[start.y * size + start.x]
  if (!home) return null // dlaždice se otevřela až v tomhle kroku
  const far = dist(e, from)
  const way = far > 0 ? { x: (e.x - from.x) / far, y: (e.y - from.y) / far } : pick(state, AROUND)
  for (let d = tiles; d >= 1; d--) {
    const [x, y] = [Math.round(e.x) + Math.round(way.x * d), Math.round(e.y) + Math.round(way.y * d)]
    if (walkable(ground, x, y) && label[y * size + x] === home) return { x, y }
  }
  return null
}

/** Dlaždice mapy v kruhu. */
export function tilesAround({ map: { size } }: GameState, at: Vec, radius: number): Vec[] {
  const out: Vec[] = []
  for (let y = Math.max(0, Math.ceil(at.y - radius)); y <= Math.min(size - 1, at.y + radius); y++) {
    for (let x = Math.max(0, Math.ceil(at.x - radius)); x <= Math.min(size - 1, at.x + radius); x++) if (dist({ x, y }, at) <= radius) out.push({ x, y })
  }
  return out
}
