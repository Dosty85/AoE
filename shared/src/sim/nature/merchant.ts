import { SIM_HZ } from '../../constants'
import { ARRIVE, CLEAR, MERCHANT } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { explore, groundOf, labelRegions } from '../pathfinding'
import { dist } from '../shots'
import { hasStance } from '../stance'
import type { Entity, GameState, Vec } from '../state'
import { afloat } from '../water'
import { chance } from './luck'
import { edgeNear, probe, skirting, wayTo } from './places'
import { depart, settle, tellPrize, waiting } from './visitors'

const TRIES = 8 // cest, než se to vzdá
const DRAWS = 100 // dlaždic u jednoho kraje
const RETRY = 1 // s, po kterých zazděný znovu zkusí, jestli se už dá projít

/** Kdo kupce hlídá nebo okrade: voják na souši. */
export const isSoldier = (e: Entity): boolean => hasStance(e.kind) && !afloat(e.kind)

/** Náhodná dlaždice v pruhu u kraje. 0 a 1 jsou proti sobě, 2 a 3 také. */
function edgeSpot(state: GameState, side: number, fits: (at: Vec) => boolean): Vec | null {
  const { size } = state.map
  for (let i = 0; i < DRAWS; i++) {
    const [off, along] = [Math.floor(chance(state) * MERCHANT.band), Math.floor(chance(state) * size)]
    const deep = side % 2 ? size - 1 - off : off
    const at = side < 2 ? { x: deep, y: along } : { x: along, y: deep }
    if (fits(at)) return at
  }
  return null
}

/** Od jednoho kraje mapy přes střed na protější, kolem základen. Když to jinak nejde, tak i mezi nimi. */
function place(state: GameState): Place | null {
  if (state.nature!.mapType === 'islands') return null
  const { size } = state.map
  const c = Math.floor(size / 2)
  const halls = state.entities.filter((e) => e.kind === 'townCenter')
  for (const clear of [CLEAR, 0]) {
    const label = labelRegions(skirting(state, undefined, clear))
    const area = (at: Vec): number => label[at.y * size + at.x]
    const wild = (at: Vec): boolean => area(at) > 0 && halls.every((h) => dist(h, at) >= CLEAR)
    for (let i = 0; i < TRIES; i++) {
      const via = probe(state, { x: c, y: c }, [0, Math.floor(size / 8)], wild)
      if (!via) break
      const side = Math.floor(chance(state) * 4)
      const [from, to] = [side, side ^ 1].map((n) => edgeSpot(state, n, (at) => area(at) === area(via) && wild(at)))
      if (from && to) return { at: via, radius: MERCHANT.radius, path: [from, via, to] }
    }
  }
  return null
}

function begin(state: GameState, ev: NatureEvent): void {
  const [start, ...route] = ev.path!
  for (const man of settle(state, ev, 'merchant', start, 1)) Object.assign(man, { route, carry: MERCHANT.gold, carryKind: 'gold' })
}

/** Jde svou cestou tak rychle, aby mu vyšla na celou událost, okradený běží naplno. Kam se dojít nedá, to vynechá, jen o cíl u kraje se pokouší pořád. True = došel. */
function travel(state: GameState, ev: NatureEvent, man: Entity): boolean {
  const { route } = man
  if (!route?.length) return false
  if (dist(man, route[0]) <= ARRIVE) {
    route.shift()
    man.path = []
    if (!route.length) return true
  }
  if (man.path.length || man.pathCd > 0) return false
  const path = wayTo(state, man, route[0]) ?? wayTo(state, man, route[0], undefined, 0)
  if (!path) {
    // zastavěný cíl: místo něj kus vedle u téhož kraje
    if (route.length > 1) route.shift()
    else route[0] = edgeNear(state, man, route[0]) ?? route[0]
    man.pathCd = RETRY
    return false
  }
  const stops = [man, ...path, ...route.slice(1)]
  const length = stops.slice(1).reduce((sum, at, i) => sum + dist(stops[i], at), 0)
  Object.assign(man, { path, pace: man.carry ? (length * SIM_HZ) / Math.max(1, ev.until - state.tick) : 0 })
  return false
}

/** Platí jen jednomu: hráči nejbližšího vojáka. */
function payGuard(state: GameState, man: Entity): void {
  let best: Entity | null = null
  let least = Infinity
  for (const e of state.entities) {
    if (e.owner < 0 || e.hp <= 0 || !isSoldier(e)) continue
    const d = dist(e, man)
    if (d > MERCHANT.guard || d >= least) continue
    least = d
    best = e
  }
  if (best) state.players[best.owner].gold += MERCHANT.pays
}

function tick(state: GameState, ev: NatureEvent): void {
  const [man] = waiting(state, ev)
  if (!man || travel(state, ev, man)) {
    ev.until = state.tick
    return
  }
  if (man.carry && state.tick > ev.on && (state.tick - ev.on) % SIM_HZ === 0) payGuard(state, man)
}

/** Voják mu vezme všechno, kupec uteče k nejbližšímu kraji mapy a zloděje si někdo najde. */
export function rob(state: GameState, thief: Entity, man: Entity): void {
  const { owner } = thief
  state.players[owner].gold += man.carry
  state.nature!.wanted = owner
  tellPrize(state, 'merchant', owner, man)
  const { size } = state.map
  const ground = groundOf(state.map, -1)
  const { end } = explore(ground, man.x, man.y, (x, y) => Math.min(x, y, size - 1 - x, size - 1 - y) < MERCHANT.band)
  // zazděný zatím ke kraji nemůže, nechá si původní cíl
  Object.assign(man, { carry: 0, carryKind: null, path: [], pathCd: 0, route: end < 0 ? man.route!.slice(-1) : [{ x: end % size, y: Math.floor(end / size) }] })
}

export const merchant: Rule = { place, begin, tick, end: depart }
