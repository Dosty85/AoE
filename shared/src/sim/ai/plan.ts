import { MAX_POP } from '../../constants'
import { BUILDINGS, BuildingKind } from '../../data/buildings'
import { Cost } from '../../data/defs'
import { UNITS, UnitKind } from '../../data/units'
import { ResourceKind, tileAt } from '../../types'
import { buildBlock, trainBlock } from '../availability'
import { damageTo } from '../combat'
import { Entity, Vec, defOf, footprintDist, isDropoff, isUnit, popCap, popUsed } from '../state'
import { FAR, findSite, homeField, unsafe } from './ground'
import { CENTERS, FIGHTERS, HOUSES, RESOURCES, WORKERS, campsFor, isCenter, isFighter, total } from './roles'
import { haul, reachOf, share, yieldAt } from './sources'
import { View, dist, once, workerCount } from './view'

const BASE_REACH = 14 // jak daleko od středu základny smí stát domy a kasárna
const WORKER_PART = 0.4 // jaká část surovin smí padnout na vesničany
const FEW = 10 // tolik jich chce vždycky
const PAYBACK = 150 // s, za jak dlouho se musí nový sklad vrátit
const NEAR = 4 // blíž než tolik dlaždic ke skladu se další nestaví
const RICH = 3 // poloměr, ve kterém se sčítá bohatství ložiska

/** Budova, kterou chce, a kde ji postaví. Místo se hledá, až když na ni má. */
export interface Wish {
  kind: BuildingKind
  crew: number
  site: () => Vec | null
}

/** Kolik vesničanů má smysl mít. Když je surovin málo, většina jich musí zbýt na vojsko. */
export const workerGoal = (v: View): number => once(v, 'goal', () => computeGoal(v))

function computeGoal(v: View): number {
  const { cost } = UNITS[WORKERS[0]]
  const limits = RESOURCES.filter((r) => cost[r]).map((r) => {
    const spent = [...v.workers, ...v.army].reduce((n, e) => n + (defOf(e.kind).cost[r] ?? 0), 0)
    return ((share(v, r) + spent) * WORKER_PART) / cost[r]!
  })
  return Math.min(v.profile.workers, Math.max(FEW, Math.floor(Math.min(...limits))))
}

/** Dá se budova postavit hned, jak na ni budou suroviny? */
const allowed = (v: View, kind: BuildingKind): boolean => {
  const block = buildBlock(v.state, v.me, kind)
  return !block || block.why === 'resources'
}

const count = (v: View, test: (e: Entity) => boolean): number => v.built.filter(test).length + v.sites.filter(test).length

/** Nejlepší bojovník do téhle chvíle: výdrž a síla proti tomu, co má nepřítel, za jeho cenu. */
export function bestFighter(v: View, from: readonly UnitKind[]): UnitKind | null {
  const foes = v.foes.filter((f) => isFighter(f.kind))
  let best: UnitKind | null = null
  let top = 0
  for (const kind of from) {
    const { attack, hp, cost } = UNITS[kind]
    if (!attack) continue
    // bez známého nepřítele se poměřuje sám se sebou
    const against = foes.length ? foes : [{ kind } as Entity]
    let dealt = 0
    let taken = 0
    for (const f of against) {
      const back = defOf(f.kind).attack!
      dealt += damageTo(f, attack) / attack.reload
      taken += damageTo({ kind } as Entity, back) / back.reload
    }
    const score = Math.sqrt((hp * dealt) / taken) / total(cost)
    if (score > top) {
      top = score
      best = kind
    }
  }
  return best
}

/** Koho umí budova cvičit, i když na to zrovna nejsou suroviny nebo místo. */
export const trainable = (v: View, b: Entity, kinds: readonly UnitKind[]): UnitKind[] =>
  kinds.filter((k) => {
    const block = trainBlock(v.state, b, k)
    return !block || block.why === 'resources' || block.why === 'population'
  })

/** Nejlepší bojovník, kterého umí budova cvičit. Stejné budovy umějí totéž. */
export const fighterOf = (v: View, b: Entity): UnitKind | null =>
  once(v, `fighter ${b.kind}`, () => bestFighter(v, trainable(v, b, FIGHTERS)))

const trains = (b: Entity): boolean => !isUnit(b.kind) && FIGHTERS.some((k) => UNITS[k].trainedAt === b.kind)

/** Od kolika vesničanů se cvičí vojsko. */
export const armyAt = (v: View): number => Math.min(v.profile.armyAt, workerGoal(v))

/** Kolik jednotek za sekundu teď základna umí vyrobit. */
function pace(v: View): number {
  const worker = workerCount(v) < workerGoal(v) ? v.centers.length / UNITS[WORKERS[0]].time : 0
  return worker + v.built.filter(trains).length / UNITS[FIGHTERS[0]].time
}

function house(v: View): Wish | null {
  const kind = HOUSES.find((k) => allowed(v, k))
  if (!kind) return null
  const cap = popCap(v.state, v.me)
  const coming = v.sites.reduce((n, s) => n + BUILDINGS[s.kind as BuildingKind].pop, 0)
  const ahead = 1 + Math.ceil(pace(v) * (BUILDINGS[kind].time + 8))
  if (cap + coming >= MAX_POP || cap + coming - popUsed(v.state, v.me) >= ahead) return null
  return { kind, crew: 1, site: () => findSite(v, kind, v.home, BASE_REACH) }
}

/** Sklad u ložiska, když se jím nošení zkrátí tak, že se brzy zaplatí. */
function camp(v: View, kind: ResourceKind): Wish | null {
  const crew = Math.max(3, v.workers.filter((w) => w.gather?.kind === kind).length)
  const building = campsFor(kind).find((k) => allowed(v, k))
  if (!building || v.sites.some((s) => BUILDINGS[s.kind as BuildingKind].drops.includes(kind))) return null
  const now = haul(v, kind, crew * 100)
  if (now <= NEAR) return null
  if (crew * (yieldAt(1) - yieldAt(now)) * PAYBACK < total(BUILDINGS[building].cost)) return null
  return { kind: building, crew: 2, site: () => campSite(v, building, kind, now) }
}

/** Nejbohatší ložisko, které je z domova po ruce. */
function campSite(v: View, building: BuildingKind, kind: ResourceKind, now: number): Vec | null {
  const { map } = v.state
  const field = homeField(v)
  const drops = v.built.filter((b) => isDropoff(b.kind, kind))
  const rivals = v.foes.filter((f) => isCenter(f.kind))
  const spots: { x: number; y: number; score: number }[] = []
  for (let y = 0; y < map.size; y++) {
    for (let x = 0; x < map.size; x++) {
      if (map.tiles[y * map.size + x].resource !== kind) continue
      const away = reachOf(field, map.size, x, y)
      if (away === FAR || drops.some((b) => footprintDist(b, x, y) < Math.min(NEAR, now) + 1)) continue
      // k cizí základně blíž než k vlastní se nechodí
      if (rivals.some((r) => dist(r, { x, y }) < Math.max(14, dist(v.home, { x, y }) * 0.8))) continue
      let rich = 0
      for (let b = -RICH; b <= RICH; b++) {
        for (let a = -RICH; a <= RICH; a++) {
          const t = tileAt(map, x + a, y + b)
          if (t?.resource === kind) rich += t.amount
        }
      }
      if (rich >= 250) spots.push({ x, y, score: Math.min(rich, 1000) - away * 25 })
    }
  }
  spots.sort((a, b) => b.score - a.score)
  for (const s of spots.slice(0, 5)) {
    if (unsafe(v, s)) continue
    const at = findSite(v, building, s, 2 + BUILDINGS[building].radius, true)
    if (at) return at
  }
  return null
}

/** Další kasárna, když ta dosavadní nestíhají utratit, co se vytěží. */
function producer(v: View): Wish | null {
  const have = count(v, trains)
  if (have >= v.profile.producers || v.sites.some(trains) || workerCount(v) < armyAt(v)) return null
  const kinds = FIGHTERS.filter((k) => allowed(v, UNITS[k].trainedAt))
  const kind = bestFighter(v, kinds)
  if (!kind) return null
  const { cost, trainedAt } = UNITS[kind]
  const busy = v.built.filter(trains).every((b) => b.queue.length > 0)
  const spare = RESOURCES.every((r) => v.player[r] >= 2 * (cost[r] ?? 0))
  if (have && !(busy && spare)) return null
  return { kind: trainedAt, crew: 3, site: () => findSite(v, trainedAt, v.home, BASE_REACH) }
}

function center(v: View): Wish | null {
  const kind = CENTERS.find((k) => allowed(v, k))
  const have = count(v, (e) => isCenter(e.kind))
  if (!kind || have >= v.profile.centers) return null
  if (!have) return { kind, crew: 8, site: () => findSite(v, kind, v.home, BASE_REACH) }
  if (workerCount(v) < armyAt(v)) return null
  return { kind, crew: 4, site: () => campSite(v, kind, 'food', 99) ?? findSite(v, kind, v.home, BASE_REACH) }
}

/** Co postavit, od nejdůležitějšího. */
export function wishes(v: View): Wish[] {
  const lost = !v.centers.length
  const list = lost ? [center(v)] : [house(v), camp(v, 'food'), camp(v, 'wood'), camp(v, 'gold'), producer(v), center(v)]
  return list.filter((w): w is Wish => w !== null)
}

/** Kolik čeho bude potřeba v příštích `horizon` sekundách navíc k zásobám. */
export function demand(v: View, plan: readonly Wish[], horizon: number): Record<ResourceKind, number> {
  const need: Record<ResourceKind, number> = { food: 0, wood: 0, gold: 0, stone: 0 }
  const add = (cost: Cost, times: number): void => RESOURCES.forEach((r) => (need[r] += (cost[r] ?? 0) * times))
  const missing = Math.max(0, workerGoal(v) - workerCount(v))
  const worker = UNITS[WORKERS[0]]
  add(worker.cost, Math.min(missing, (v.centers.length * horizon) / worker.time))
  if (workerCount(v) >= armyAt(v) * 0.7) {
    for (const b of v.built.filter(trains)) {
      const kind = fighterOf(v, b)
      if (kind) add(UNITS[kind].cost, horizon / UNITS[kind].time)
    }
  }
  const home = HOUSES[0] && BUILDINGS[HOUSES[0]]
  if (home) add(home.cost, (pace(v) * horizon) / home.pop)
  for (const w of plan) add(BUILDINGS[w.kind].cost, 1)
  RESOURCES.forEach((r) => (need[r] = Math.max(0, need[r] - v.player[r])))
  return need
}
