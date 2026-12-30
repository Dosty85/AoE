import { GameMap } from '../types'
import { Entity, GameState, Vec, footprintDist, isGate, isUnit } from './state'
import { explore, groundOf, labelRegions, nearestWalkable, walkable } from './pathfinding'
import { afloat, groundFor } from './water'

// Místa k stání: každá dlaždice má čtyři, po půl dlaždici. Kdo pracuje nebo bojuje, má svoje,
// takže se skupina rozestoupí kolem cíle a nestojí na jedné hromadě.

const HALF_TILE = 0.36 // o kolik může být místo blíž k cíli než střed jeho dlaždice

export interface Goal extends Vec {
  radius: number
}

const spotOf = (map: GameMap, x: number, y: number): number =>
  Math.floor((y + 0.5) * 2) * map.size * 2 + Math.floor((x + 0.5) * 2)

/** Která místa jednotka zabírá: tam, kde stojí, nebo kam dojde. */
function spotsOf(map: GameMap, e: Entity): number[] {
  const { x, y } = e.path[e.path.length - 1] ?? e
  const [cx, cy] = [Math.round(x), Math.round(y)]
  // kdo stojí uprostřed dlaždice, překáží na všech čtyřech místech, a loď je zabere vždy
  if (afloat(e.kind) || (Math.abs(x - cx) < 0.15 && Math.abs(y - cy) < 0.15)) return spotsIn(cx, cy).map((s) => spotOf(map, s.x, s.y))
  return [spotOf(map, x, y)]
}

const spotsIn = (gx: number, gy: number): Vec[] => [
  { x: gx - 0.25, y: gy - 0.25 },
  { x: gx + 0.25, y: gy - 0.25 },
  { x: gx - 0.25, y: gy + 0.25 },
  { x: gx + 0.25, y: gy + 0.25 },
]

interface Survey {
  tick: number
  regions: Map<string, Uint16Array> // oblast dosažitelnosti každé dlaždice podle hráče a zvlášť pro lodě
  gates: boolean // bez bran vidí mapu všichni stejně
  taken: Uint8Array // kolik jednotek si dělá nárok na místo
  held: Map<number, number[]> // místa podle jednotky
}

const surveys = new WeakMap<GameState, Survey>()

/** Přehled mapy platí jeden krok. V kroku se cesty jen otevírají, zavírají je příkazy (viz forgetSurvey). */
function surveyOf(state: GameState): Survey {
  let s = surveys.get(state)
  if (s?.tick === state.tick) return s
  s = { tick: state.tick, regions: new Map(), gates: state.entities.some(isGate), taken: new Uint8Array(4 * state.map.size ** 2), held: new Map() }
  for (const e of state.entities) if (isUnit(e.kind) && e.hp > 0) hold(s, e.id, spotsOf(state.map, e))
  surveys.set(state, s)
  return s
}

function hold({ taken, held }: Survey, id: number, spots: number[]): void {
  for (const i of held.get(id) ?? []) taken[i]--
  for (const i of spots) taken[i]++
  held.set(id, spots)
}

/** Oblasti, mezi kterými hráč nepřejde, 0 = neprůchodná dlaždice. V jednom kroku se počítají jednou. */
export function regionsFor(state: GameState, owner: number, water: boolean): Uint16Array {
  const { regions, gates } = surveyOf(state)
  const key = water ? 'water' : gates ? `${owner}` : 'all'
  let label = regions.get(key)
  if (!label) regions.set(key, (label = labelRegions(groundOf(state.map, gates ? owner : -1, water))))
  return label
}

export function forgetSurvey(state: GameState): void {
  surveys.delete(state)
}

/** Stojí jednotka na místě, kde se dá zůstat? Uvnitř staveniště ne. */
export const onFreeTile = (state: GameState, e: Entity): boolean => walkable(groundFor(state.map, e), Math.round(e.x), Math.round(e.y))

/** Volné místo v dosahu cíle na jedné dlaždici, co nejblíž k cíli. Loď potřebuje celou dlaždici. */
function freeSpot(map: GameMap, free: (spot: number) => boolean, goal: Goal, range: number, gx: number, gy: number, ship: boolean, ring?: Vec & { within: number }): Vec | null {
  if (ship) return footprintDist(goal, gx, gy) <= range && spotsIn(gx, gy).every((s) => free(spotOf(map, s.x, s.y))) ? { x: gx, y: gy } : null
  let best: Vec | null = null
  let bd = range
  for (const s of spotsIn(gx, gy)) {
    const d = footprintDist(goal, s.x, s.y)
    if (d > bd || (best && d === bd) || !free(spotOf(map, s.x, s.y))) continue
    if (ring && Math.hypot(s.x - ring.x, s.y - ring.y) > ring.within) continue
    bd = d
    best = s
  }
  return best
}

/** Všechna místa v dosahu cíle, která leží ve stejné oblasti, podle dlaždice. */
function spotsBy(map: GameMap, label: Uint16Array, region: number, free: (spot: number) => boolean, goal: Goal, range: number, ship: boolean, ring?: Vec & { within: number }): Map<number, Vec> {
  const reach = goal.radius + Math.ceil(range + HALF_TILE)
  const [cx, cy] = [Math.round(goal.x), Math.round(goal.y)]
  const spots = new Map<number, Vec>()
  for (let gy = Math.max(0, cy - reach); gy <= Math.min(map.size - 1, cy + reach); gy++) {
    for (let gx = Math.max(0, cx - reach); gx <= Math.min(map.size - 1, cx + reach); gx++) {
      if (label[gy * map.size + gx] !== region) continue
      const s = freeSpot(map, free, goal, range, gx, gy, ship, ring)
      if (s) spots.set(gy * map.size + gx, s)
    }
  }
  return spots
}

/** Dostala by se jednotka na dostřel, kdyby jí nikdo nestál v cestě? Totéž co spotFinder, jen bez hledání cesty. */
export function canClose(state: GameState, e: Entity, goal: Goal, range: number, ring?: Vec & { within: number }): boolean {
  const map = groundFor(state.map, e)
  const ship = afloat(e.kind)
  const home = nearestWalkable(map, Math.round(e.x), Math.round(e.y))
  if (!home) return false
  const label = regionsFor(state, e.owner, ship)
  return spotsBy(map, label, label[home.y * map.size + home.x], () => true, goal, range, ship, ring).size > 0
}

const CROWD = 8 // jak daleko od cíle ještě hledat volnou dlaždici

/** Dlaždice u cíle, na které nikdo nestojí a nikam na ni nejde. Rovnou ji jednotce zabere. */
export function roomNear(state: GameState, e: Entity, x: number, y: number): Vec {
  const map = groundFor(state.map, e)
  const ship = afloat(e.kind)
  const inMap = (v: number): number => Math.max(0, Math.min(map.size - 1, Math.round(v)))
  const goal = nearestWalkable(map, inMap(x), inMap(y))
  if (!goal) return { x, y }
  const survey = surveyOf(state)
  const label = regionsFor(state, e.owner, ship)
  const mine = survey.held.get(e.id) ?? []
  const spots = (gx: number, gy: number): number[] => spotsIn(gx, gy).map((s) => spotOf(map, s.x, s.y))
  let best = goal
  let bd = Infinity
  for (let gy = Math.max(0, goal.y - CROWD); gy <= Math.min(map.size - 1, goal.y + CROWD); gy++) {
    for (let gx = Math.max(0, goal.x - CROWD); gx <= Math.min(map.size - 1, goal.x + CROWD); gx++) {
      const d = (gx - goal.x) ** 2 + (gy - goal.y) ** 2
      if (d >= bd || label[gy * map.size + gx] !== label[goal.y * map.size + goal.x]) continue
      if (ship && (gx + gy + goal.x + goal.y) % 2) continue // lodě ob dlaždici, jsou dlouhé
      if (spots(gx, gy).some((i) => survey.taken[i] - (mine.includes(i) ? 1 : 0) > 0)) continue
      bd = d
      best = { x: gx, y: gy }
    }
  }
  hold(survey, e.id, spots(best.x, best.y))
  return best
}

export type SpotFinder = (goal: Goal, range: number) => Vec[] | null

/**
 * Hledá jednotce cestu na volné místo v dosahu cíle. Prázdná cesta = už tam stojí, null = nic volného nebo dostupného.
 * Nalezené místo si hned zabere. Jde zkusit víc cílů po sobě. `ring` = kam nejdál smí.
 */
export function spotFinder(state: GameState, e: Entity, ring?: Vec & { within: number }): SpotFinder {
  const map = groundFor(state.map, e)
  const ship = afloat(e.kind)
  const survey = surveyOf(state)
  const label = regionsFor(state, e.owner, ship)
  const { taken } = survey
  const mine = survey.held.get(e.id) ?? []
  const free = (i: number): boolean => taken[i] - (mine.includes(i) ? 1 : 0) === 0
  const standing = onFreeTile(state, e)
  const home = standing ? { x: Math.round(e.x), y: Math.round(e.y) } : nearestWalkable(map, Math.round(e.x), Math.round(e.y))
  if (!home) return () => null
  const region = label[home.y * map.size + home.x]

  return (goal, range) => {
    if (standing && footprintDist(goal, e.x, e.y) <= range && free(spotOf(map, e.x, e.y))) return []
    // napřed levně: je v dosahu cíle vůbec nějaké volné místo ve stejné oblasti?
    const spots = spotsBy(map, label, region, free, goal, range, ship, ring)
    if (!spots.size) return null
    const r = explore(
      map,
      e.x,
      e.y,
      (gx, gy) => spots.has(gy * map.size + gx),
      (gx, gy) => Math.max(0, footprintDist(goal, gx, gy) - range - HALF_TILE),
    )
    if (r.end < 0) return null
    const spot = spots.get(r.end)!
    hold(survey, e.id, ship ? spotsIn(spot.x, spot.y).map((s) => spotOf(map, s.x, s.y)) : [spotOf(map, spot.x, spot.y)])
    return [...r.pathTo(r.end).slice(0, -1), spot]
  }
}
