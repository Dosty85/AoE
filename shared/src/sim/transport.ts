import { Vec, Entity, GameState, clearOrders } from './state'
import { doorOf } from './exits'
import { letOut } from './garrison'
import { groupMove } from './movement'
import { explore, groundOf, labelRegions, nearestWalkable } from './pathfinding'
import { afloat, groundFor } from './water'

// Transportní loď: přijede si k břehu pro jednotky a vyloží je co nejblíž místu, které hráč ukázal.

const NEAR = 1 // kolik dlaždic od lodi je břeh, na který se vystupuje

/** Cesta k místu u břehu, odkud je na `to` po souši co nejblíž. Null = tam se loď nedostane. */
function toShore(state: GameState, ship: Entity, to: Vec): Vec[] | null {
  const { size } = state.map
  const ground = groundOf(state.map, ship.owner)
  const goal = nearestWalkable(ground, Math.round(to.x), Math.round(to.y))
  if (!goal) return null
  const walk = explore(ground, goal.x, goal.y) // jak je kam daleko pěšky od cíle
  const sail = explore(groundFor(state.map, ship), ship.x, ship.y)
  let best = -1
  let bd = Infinity
  for (let i = 0; i < size * size; i++) {
    if (sail.cost[i] === Infinity) continue
    const [x, y] = [i % size, Math.floor(i / size)]
    let shore = Infinity
    for (let b = Math.max(0, y - NEAR); b <= Math.min(size - 1, y + NEAR); b++)
      for (let a = Math.max(0, x - NEAR); a <= Math.min(size - 1, x + NEAR); a++) shore = Math.min(shore, walk.cost[b * size + a])
    // o kousek dál po souši nevadí, když je to o hodně blíž po vodě
    const d = shore * 2 + sail.cost[i] * 0.1
    if (d < bd) {
      bd = d
      best = i
    }
  }
  return best < 0 ? null : sail.pathTo(best)
}

/** Kdo se k lodi nedostane suchou nohou, pro toho si přijede. */
export function fetchCrew(state: GameState, ship: Entity, first: Entity): void {
  ship.plan = [] // nástup má přednost před dalšími zastávkami
  const { size } = state.map
  const label = labelRegions(groundOf(state.map, ship.owner))
  const region = (p: Vec | null): number => (p ? label[Math.round(p.y) * size + Math.round(p.x)] : 0)
  const landing = doorOf(state, ship, first)
  if (landing && !ship.path.length && region(landing) === region(first)) return
  const path = toShore(state, ship, first)
  if (!path) return
  clearOrders(ship)
  ship.path = path
}

export function startUnloading(state: GameState, ship: Entity, to: Vec): void {
  const path = toShore(state, ship, to)
  if (!path) return
  clearOrders(ship)
  Object.assign(ship, { task: 'unload', dest: to, path })
}

export function transportSystem(state: GameState): void {
  for (const e of state.entities) {
    if (e.task !== 'unload' || e.path.length || !afloat(e.kind)) continue
    const [men, to] = [e.garrison, e.dest!]
    clearOrders(e)
    letOut(state, e, men, to)
    // od vody hned dál, ať je kde vystupovat i ostatním
    if (!e.garrison.length) groupMove(state, men, to.x, to.y)
  }
}
