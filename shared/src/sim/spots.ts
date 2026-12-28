import { GameMap } from '../types'
import { Entity, GameState, Vec, footprintDist, isUnit } from './state'
import { explore, labelRegions, nearestWalkable, walkable } from './pathfinding'

// Místa k stání: každá dlaždice má čtyři, po půl dlaždici. Kdo pracuje nebo bojuje, má svoje,
// takže se skupina rozestoupí kolem cíle a nestojí na jedné hromadě.

const HALF_TILE = 0.36 // o kolik může být místo blíž k cíli než střed jeho dlaždice

export interface Goal extends Vec {
  radius: number
}

const spotOf = (map: GameMap, x: number, y: number): number =>
  Math.floor((y + 0.5) * 2) * map.size * 2 + Math.floor((x + 0.5) * 2)

/** Kde jednotka stojí, nebo kam dojde. */
const restOf = (e: Entity): Vec => e.path[e.path.length - 1] ?? e

function takenSpots(state: GameState, me: Entity): Set<number> {
  const out = new Set<number>()
  for (const e of state.entities) {
    if (!isUnit(e.kind) || e === me) continue
    const { x, y } = restOf(e)
    const [cx, cy] = [Math.round(x), Math.round(y)]
    // kdo stojí uprostřed dlaždice, překáží na všech čtyřech místech
    if (Math.abs(x - cx) < 0.15 && Math.abs(y - cy) < 0.15) for (const s of spotsIn(cx, cy)) out.add(spotOf(state.map, s.x, s.y))
    else out.add(spotOf(state.map, x, y))
  }
  return out
}

const spotsIn = (gx: number, gy: number): Vec[] => [
  { x: gx - 0.25, y: gy - 0.25 },
  { x: gx + 0.25, y: gy - 0.25 },
  { x: gx - 0.25, y: gy + 0.25 },
  { x: gx + 0.25, y: gy + 0.25 },
]

const regions = new WeakMap<GameState, { tick: number; label: Uint16Array }>()

/** Oblasti dosažitelnosti platí jeden krok. V kroku se cesty jen otevírají, zavírají je příkazy (viz forgetRegions). */
function regionsOf(state: GameState): Uint16Array {
  let r = regions.get(state)
  if (r?.tick !== state.tick) {
    r = { tick: state.tick, label: labelRegions(state.map) }
    regions.set(state, r)
  }
  return r.label
}

export function forgetRegions(state: GameState): void {
  regions.delete(state)
}

/** Stojí jednotka na místě, kde se dá zůstat? Uvnitř staveniště ne. */
export const onFreeTile = (state: GameState, e: Entity): boolean => walkable(state.map, Math.round(e.x), Math.round(e.y))

/** Volné místo v dosahu cíle na jedné dlaždici, co nejblíž k cíli. */
function freeSpot(state: GameState, taken: Set<number>, goal: Goal, range: number, gx: number, gy: number): Vec | null {
  let best: Vec | null = null
  let bd = range
  for (const s of spotsIn(gx, gy)) {
    const d = footprintDist(goal, s.x, s.y)
    if (d > bd || (best && d === bd) || taken.has(spotOf(state.map, s.x, s.y))) continue
    bd = d
    best = s
  }
  return best
}

export type SpotFinder = (goal: Goal, range: number) => Vec[] | null

/**
 * Hledá jednotce cestu na volné místo v dosahu cíle. Prázdná cesta = už tam stojí, null = nic volného nebo dostupného.
 * Obsazená místa zjistí jednou, takže jde zkusit víc cílů po sobě.
 */
export function spotFinder(state: GameState, e: Entity): SpotFinder {
  const { map } = state
  const taken = takenSpots(state, e)
  const standing = onFreeTile(state, e)
  const label = regionsOf(state)
  const home = standing ? { x: Math.round(e.x), y: Math.round(e.y) } : nearestWalkable(map, Math.round(e.x), Math.round(e.y))
  if (!home) return () => null
  const region = label[home.y * map.size + home.x]

  return (goal, range) => {
    if (standing && footprintDist(goal, e.x, e.y) <= range && !taken.has(spotOf(map, e.x, e.y))) return []
    // napřed levně: je v dosahu cíle vůbec nějaké volné místo ve stejné oblasti?
    const reach = goal.radius + Math.ceil(range + HALF_TILE)
    const [cx, cy] = [Math.round(goal.x), Math.round(goal.y)]
    const spots = new Map<number, Vec>()
    for (let gy = Math.max(0, cy - reach); gy <= Math.min(map.size - 1, cy + reach); gy++) {
      for (let gx = Math.max(0, cx - reach); gx <= Math.min(map.size - 1, cx + reach); gx++) {
        if (label[gy * map.size + gx] !== region) continue
        const s = freeSpot(state, taken, goal, range, gx, gy)
        if (s) spots.set(gy * map.size + gx, s)
      }
    }
    if (!spots.size) return null
    const r = explore(
      map,
      e.x,
      e.y,
      (gx, gy) => spots.has(gy * map.size + gx),
      (gx, gy) => Math.max(0, footprintDist(goal, gx, gy) - range - HALF_TILE),
    )
    if (r.end < 0) return null
    return [...r.pathTo(r.end).slice(0, -1), spots.get(r.end)!]
  }
}
