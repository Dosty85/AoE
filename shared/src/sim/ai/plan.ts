import { BUILDINGS, BuildingKind } from '../../data/buildings'
import { Cost } from '../../data/defs'
import { TECHS, TECH_IDS } from '../../data/techs'
import { UNITS } from '../../data/units'
import { ResourceKind, tileAt } from '../../types'
import { Entity, Vec, footprintDist, isDropoff, popCap, popUsed } from '../state'
import { buildingDef, defFor } from '../stats'
import { choice, fighterOf, nowDef } from './choice'
import { field } from './farming'
import { fishing, landed, warfleet } from './harbor'
import { FAR, findSite, homeField, terrain, unsafe } from './ground'
import { crater } from './gifts'
import { lodge } from './hunting'
import { advance, improve, pays } from './progress'
import { BREAKERS, CENTERS, FIGHTERS, HOUSES, RESOURCES, WORKERS, campsFor, isCenter, total } from './roles'
import { haul, reachOf, scarce, share, sources, supply, yieldAt } from './sources'
import { clergy, tower } from './support'
import { View, dist, once, workerCount } from './view'
import { Wish, allowed, raise } from './wish'

const BASE_REACH = 14 // jak daleko od středu základny smí stát domy a kasárna
const CASTLE_REACH = 24 // hrad je velký, místo se pro něj hledá i dál
const MASONS = 5 // hrad se staví dlouho
const WORKER_PART = 0.4 // jaká část surovin smí padnout na vesničany
const FEW = 10 // tolik jich chce vždycky
const PAYBACK = 150 // s, za jak dlouho se musí nový sklad vrátit
const NEAR = 4 // blíž než tolik dlaždic ke skladu se další nestaví
const RICH = 3 // poloměr, ve kterém se sčítá bohatství ložiska
const TIMBER = 2500 // dřeva na ostrově, při kterém je čas na tržiště: až dojde, nebude z čeho ho postavit
const SPARE = 600 // zlata, které už je nazbyt
const TROOP = 8 // s tolika vojáky už má smysl kovárna a obléhací dílna

/** Kolik vesničanů má smysl mít. Když je surovin málo, většina jich musí zbýt na vojsko. */
export const workerGoal = (v: View): number => once(v, 'goal', () => computeGoal(v))

function computeGoal(v: View): number {
  const { cost } = nowDef(v, WORKERS[0])
  const limits = RESOURCES.filter((r) => cost[r]).map((r) => {
    const spent = [...v.workers, ...v.army].reduce((n, e) => n + (defFor(v.state, e).cost[r] ?? 0), 0)
    return ((share(v, r) + spent) * WORKER_PART) / cost[r]!
  })
  return Math.min(v.profile.workers, Math.max(FEW, Math.floor(Math.min(...limits))))
}

const near = (v: View, kind: BuildingKind) => (): Vec | null => findSite(v, kind, v.home, BASE_REACH)

const SCHOOLS: ReadonlySet<string> = new Set(FIGHTERS.map((k) => UNITS[k].trainedAt))
const trains = (b: Entity): boolean => SCHOOLS.has(b.kind)

const count = (v: View, test: (e: Entity) => boolean): number => v.built.filter(test).length + v.sites.filter(test).length

/** Od kolika vesničanů se cvičí vojsko. */
export const armyAt = (v: View): number => Math.min(v.profile.armyAt, workerGoal(v))

/** Kolik jednotek za sekundu teď základna umí vyrobit. */
function pace(v: View): number {
  const worker = workerCount(v) < workerGoal(v) ? v.centers.length / nowDef(v, WORKERS[0]).time : 0
  return worker + v.built.filter(trains).length / nowDef(v, choice(v)?.main ?? FIGHTERS[0]).time
}

function house(v: View): Wish | null {
  const kind = HOUSES.find((k) => allowed(v, k))
  if (!kind) return null
  const cap = popCap(v.state, v.me)
  const coming = v.sites.reduce((n, s) => n + buildingDef(v.player, s.kind as BuildingKind).pop, 0)
  const ahead = 1 + Math.ceil(pace(v) * (BUILDINGS[kind].time + 8))
  if (cap + coming >= v.state.maxPop || cap + coming - popUsed(v.state, v.me) >= ahead) return null
  return raise(v, kind, 1, near(v, kind))
}

/** Sklad u ložiska, když se jím nošení zkrátí tak, že se brzy zaplatí. */
function camp(v: View, kind: ResourceKind): Wish | null {
  const now = v.workers.filter((w) => w.gather?.kind === kind).length
  if (!sources(v, kind).length || (kind === 'stone' && !now)) return null // kámen je potřeba jen občas
  const crew = Math.max(3, now)
  const building = campsFor(kind).find((k) => allowed(v, k))
  if (!building || v.sites.some((s) => BUILDINGS[s.kind as BuildingKind].drops.includes(kind))) return null
  const far = haul(v, kind, crew * 100)
  if (far <= NEAR) return null
  if (crew * (yieldAt(v, kind, 1) - yieldAt(v, kind, far)) * PAYBACK < total(buildingDef(v.player, building).cost)) return null
  return raise(v, building, 2, () => campSite(v, building, kind, far))
}

/** Nejbohatší ložisko, které je z domova po ruce. */
function campSite(v: View, building: BuildingKind, kind: ResourceKind, now: number): Vec | null {
  const map = terrain(v)
  const field = homeField(v)
  const drops = v.built.filter((b) => isDropoff(b.kind, kind))
  const rivals = [...v.foes, ...v.friends].filter((f) => isCenter(f.kind))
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

/** Budova pro vybrané vojáky, a další, když ty dosavadní nestíhají utratit, co se vytěží. */
function producer(v: View): Wish | null {
  const plan = choice(v)
  const have = count(v, trains)
  if (!plan || have >= v.profile.producers || v.sites.some(trains) || workerCount(v) < armyAt(v)) return null
  const home = (k: typeof plan.main): BuildingKind => UNITS[k].trainedAt
  const missing = (k: typeof plan.main | null): boolean => !!k && !v.built.some((b) => b.kind === home(k)) && allowed(v, home(k))
  if (missing(plan.main)) return raise(v, home(plan.main), 3, near(v, home(plan.main)))
  if (missing(plan.second) && v.army.length >= TROOP) return raise(v, home(plan.second!), 3, near(v, home(plan.second!)))
  const { cost } = nowDef(v, plan.main)
  const busy = v.built.filter(trains).every((b) => b.queue.length > 0)
  const spare = RESOURCES.every((r) => v.player[r] >= 2 * (cost[r] ?? 0))
  return busy && spare && allowed(v, home(plan.main)) ? raise(v, home(plan.main), 3, near(v, home(plan.main))) : null
}

/** Jedna budova svého druhu, když ještě žádná nestojí. */
function single(v: View, kind: BuildingKind): Wish | null {
  if (!allowed(v, kind) || count(v, (b) => b.kind === kind)) return null
  return raise(v, kind, 3, near(v, kind), { calm: true, late: true })
}

/** Hrad kvůli zvláštní jednotce. Když na něj kámen je, nečeká na vojsko ani na klid: hodí se i k obraně. */
function castle(v: View): Wish | null {
  const kind = 'castle'
  if (!v.profile.castle || !allowed(v, kind) || count(v, (b) => b.kind === kind)) return null
  const ready = v.player.stone >= (buildingDef(v.player, kind).cost.stone ?? 0)
  if (!ready && v.army.length < TROOP) return null
  return raise(v, kind, MASONS, () => near(v, kind)() ?? findSite(v, kind, v.home, CASTLE_REACH), { calm: !ready, late: true })
}

/** Na ostrově není kam pro další jídlo a dřevo, přebytek zlata za ně promění tržiště. */
const spareGold = (v: View): Wish | null => (v.apart && v.profile.kinds > 1 && v.player.gold > SPARE ? single(v, 'market') : null)

/** Na ostrov dřevo odjinud nepřijde, tržiště musí stát dřív, než dojde. */
function timber(v: View): Wish | null {
  const kind = 'market'
  if (!v.apart || supply(v, 'wood') > TIMBER || !allowed(v, kind) || count(v, (b) => b.kind === kind)) return null
  return raise(v, kind, 3, near(v, kind))
}

/** Kovárna k vylepšením, univerzita, když v ní čeká výhodný výzkum, dílna na beranidla, tržiště, než dojde zlato nebo dřevo. */
function extras(v: View): (Wish | null)[] {
  if (v.army.length < TROOP) return [spareGold(v)]
  const { profile } = v
  return [
    profile.upgrades ? single(v, 'blacksmith') : null,
    TECH_IDS.some((t) => TECHS[t].building === 'university' && pays(v, t)) ? single(v, 'university') : null,
    profile.rams ? single(v, UNITS[BREAKERS[0]].trainedAt) : null,
    profile.kinds > 1 && (scarce(v, 'gold') || scarce(v, 'wood')) ? single(v, 'market') : spareGold(v),
  ]
}

function center(v: View): Wish | null {
  const kind = CENTERS.find((k) => allowed(v, k))
  if (!kind || count(v, (e) => isCenter(e.kind)) >= v.profile.centers || workerCount(v) < armyAt(v)) return null
  return raise(v, kind, 4, () => campSite(v, kind, 'food', 99) ?? near(v, kind)(), { calm: true, late: true })
}

/** Kam s budovou, bez které nejde do dalšího věku. Sklad patří k surovině. */
function neededSite(v: View, kind: BuildingKind): Vec | null {
  const [drop] = BUILDINGS[kind].drops
  return (drop && campSite(v, kind, drop, 99)) || near(v, kind)()
}

/** Co zařídit, od nejdůležitějšího. */
export const wishes = (v: View): Wish[] =>
  once(v, 'wishes', () => {
    const list = [
      house(v),
      camp(v, 'food'),
      lodge(v),
      fishing(v),
      field(v),
      camp(v, 'wood'),
      camp(v, 'gold'),
      crater(v),
      producer(v),
      timber(v),
      warfleet(v),
      ...advance(v, workerGoal(v), (k) => neededSite(v, k)),
      improve(v),
      ...extras(v),
      castle(v),
      tower(v),
      clergy(v),
      center(v),
      camp(v, 'stone'),
    ]
    return list.filter((w): w is Wish => w !== null)
  })

/** Kolik čeho bude potřeba v příštích `horizon` sekundách navíc k zásobám. */
export function demand(v: View, plan: readonly Wish[], horizon: number): Record<ResourceKind, number> {
  const need: Record<ResourceKind, number> = { food: 0, wood: 0, gold: 0, stone: 0 }
  const add = (cost: Cost, times: number): void => RESOURCES.forEach((r) => (need[r] += (cost[r] ?? 0) * times))
  const missing = Math.max(0, workerGoal(v) - workerCount(v))
  const worker = nowDef(v, WORKERS[0])
  add(worker.cost, Math.min(missing, (v.centers.length * horizon) / worker.time))
  if (workerCount(v) >= armyAt(v) * 0.7) {
    for (const b of v.built.filter(trains)) {
      const kind = fighterOf(v, b)
      if (kind) add(nowDef(v, kind).cost, horizon / nowDef(v, kind).time)
    }
  }
  const home = HOUSES[0] && buildingDef(v.player, HOUSES[0])
  if (home) add(home.cost, (pace(v) * horizon) / home.pop)
  for (const w of plan) add(w.cost, 1)
  need.food -= landed(v) * horizon
  RESOURCES.forEach((r) => (need[r] = Math.max(0, need[r] - v.player[r])))
  return need
}
