import { CLEAR, GIFT, HERD, PACK } from '../../data/nature'
import type { UnitKind } from '../../data/units'
import { Ground, explore, groundOf, nearestWalkable, walkable } from '../pathfinding'
import { dist } from '../shots'
import { regionsFor } from '../spots'
import { Entity, GameState, Vec, footprintDist, isAnimal, isUnit, spawn } from '../state'
import { MapTile, tileAt } from '../../types'
import { siteUnder } from '../legends/sites'
import type { Place } from '../nature'
import { afloat, groundFor } from '../water'
import { chance, pick } from './luck'

const TRIES = 400 // dlaždic, než se hledání vzdá
/** Osm směrů popořadě dokola. Losuje se z nich i obchází, na pořadí proto záleží. */
export const AROUND: readonly Vec[] = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]].map(([x, y]) => ({ x, y }))

/** Náhodná dlaždice, která vyhovuje. Null = ani po mnoha pokusech žádná. */
export function findSpot(state: GameState, fits: (at: Vec) => boolean): Vec | null {
  const { size } = state.map
  for (let i = 0; i < TRIES; i++) {
    const at = { x: Math.floor(chance(state) * size), y: Math.floor(chance(state) * size) }
    if (fits(at)) return at
  }
  return null
}

const DRAWS = 100 // dlaždic v mezikruží, než se zkusí jiné

/** Náhodná dlaždice v mezikruží kolem `at`, která vyhovuje. Zkouší se po jedné, ať se nemusí projít všechny. */
export function probe(state: GameState, at: Vec, [least, most]: readonly [number, number], fits: (t: Vec) => boolean): Vec | null {
  const { size } = state.map
  const off = (): number => Math.floor(chance(state) * (2 * most + 1)) - most
  for (let i = 0; i < DRAWS; i++) {
    const t = { x: at.x + off(), y: at.y + off() }
    const d = dist(t, at)
    if (d >= least && d <= most && t.x >= 0 && t.y >= 0 && t.x < size && t.y < size && fits(t)) return t
  }
  return null
}

/** Kde kdo z těch, co ještě hrají, bydlí: u Town Center, jinak u čehokoli svého. */
function homes(state: GameState): Entity[] {
  const own = (id: number, hall: boolean): Entity | undefined => state.entities.find((e) => e.owner === id && (!hall || e.kind === 'townCenter'))
  return state.players.flatMap(({ id, out }) => (out ? [] : (own(id, true) ?? own(id, false) ?? [])))
}

/** Kolik z nich na dlaždici dojde. */
function reachers(state: GameState, living: readonly Entity[]): (at: Vec) => number {
  const { map } = state
  const lands = living.map(({ owner, x, y }) => {
    const label = regionsFor(state, owner, false)
    const door = nearestWalkable(groundOf(map, owner), Math.round(x), Math.round(y))
    return { label, region: door ? label[door.y * map.size + door.x] : 0 }
  })
  return (at) => lands.filter(({ label, region }) => region > 0 && label[at.y * map.size + at.x] === region).length
}

/** Kde má hráč základnu: Town Center, když o něj přišel, tak kde začínal. */
export const baseOf = (state: GameState, player: number): Vec =>
  state.entities.find((e) => e.owner === player && e.kind === 'townCenter') ?? state.map.starts[player]

/** Od čeho se drží odstup CLEAR: místa základen a každé Town Center, i rozestavěné. */
export const bases = (state: GameState): Vec[] => [...state.map.starts, ...state.entities.filter((e) => e.kind === 'townCenter')]

const anywhere = (state: GameState): Vec => ({ x: Math.floor(chance(state) * state.map.size), y: Math.floor(chance(state) * state.map.size) })

/**
 * Místo aspoň CLEAR od každého Town Center, kam dojde co nejvíc hráčů a mají to zhruba stejně daleko. Null = není kde.
 * Zkouší jen náhodné dlaždice z `draw` a `fits` se ptá až u těch, které by byly lepší než dosavadní.
 */
export function fairSpot(state: GameState, fits: (at: Vec) => boolean, draw: (state: GameState) => Vec | null = anywhere): Vec | null {
  const avoid = bases(state)
  const living = homes(state)
  const reachOf = reachers(state, living)
  let best: { at: Vec; reach: number; ratio: number } | null = null
  for (let i = 0; i < TRIES; i++) {
    const at = draw(state)
    if (!at || avoid.some((a) => dist(a, at) < CLEAR)) continue
    const reach = reachOf(at)
    const far = living.map((home) => dist(home, at))
    const ratio = Math.max(...far) / Math.min(...far)
    if (!reach || (best && (reach < best.reach || (reach === best.reach && ratio >= best.ratio))) || !fits(at)) continue
    best = { at, reach, ratio }
    if (reach === living.length && ratio <= GIFT.fair) break
  }
  return best?.at ?? null
}

/** Nejbližší dlaždice k `from`, která vyhovuje a kam dojde co nejvíc hráčů. Null = do `most` dlaždic žádná. */
export function nearestSpot(state: GameState, from: Vec, most: number, fits: (at: Vec) => boolean): Vec | null {
  const living = homes(state)
  const reachOf = reachers(state, living)
  let best: Vec | null = null
  let top = 0
  for (const at of tilesAround(state, from, most).sort((a, b) => dist(a, from) - dist(b, from))) {
    const reach = reachOf(at)
    if (reach <= top || !fits(at)) continue
    best = at
    top = reach
    if (top === living.length) break
  }
  return best
}

const isSea = (state: GameState, { x, y }: Vec): boolean => tileAt(state.map, x, y)?.terrain === 'water'

/** Dlaždice břehu, na kterou se narazí náhodným směrem od `from`. Null = nic, nebo na ní něco stojí. */
function shoreFrom(state: GameState, from: Vec): Vec | null {
  const turn = chance(state) * 2 * Math.PI
  const ground = groundOf(state.map, -1)
  const lies = (o: Vec, t: Vec): boolean => dist(o, t) < APART
  const open = (t: Vec): boolean => {
    const { terrain, farm } = tileAt(state.map, t.x, t.y)!
    if (!walkable(ground, t.x, t.y) || terrain === 'shallow' || farm || siteUnder(state, t.x, t.y, 0)) return false
    if (state.relics.some((r) => dist(r, t) < 1) || state.items.some((i) => lies(i, t))) return false
    return !state.entities.some((e) => e.hp <= 0 && isAnimal(e.kind) && lies(e, t))
  }
  for (let last = from, d = 1; ; d++) {
    const at = { x: Math.round(from.x + Math.cos(turn) * d), y: Math.round(from.y + Math.sin(turn) * d) }
    if (!tileAt(state.map, at.x, at.y)) return null
    if (isSea(state, at) !== isSea(state, last)) {
      const land = isSea(state, at) ? last : at
      return open(land) ? land : null
    }
    last = at
  }
}

const APART = 5 // dlaždic od hromádek a mršin, ať vrak a velryba neleží na sobě
const SHORES = 60 // směrů od základny, než se hledání vzdá

/** Místo na břehu, kam moře něco vyplaví: jedno pro všechny, na Ostrovech má každý svoje u svého ostrova. */
export function ashore(state: GameState, radius: number): Place | null {
  if (state.nature!.mapType !== 'islands') {
    const at = fairSpot(state, () => true, (s) => shoreFrom(s, anywhere(s)))
    return at && { at, radius }
  }
  const living = state.players.filter((p) => !p.out)
  const places = living.flatMap(({ id }) => {
    const at = shoreOf(state, id)
    return at ? [{ at, radius, owner: id }] : []
  })
  if (!places.length || places.length < living.length) return null // buď všichni, nebo nikdo
  const [first, ...others] = places
  return { ...first, others }
}

/** Břeh ostrova, na kterém hráč začínal a kam se od základny dá dojít. */
function shoreOf(state: GameState, player: number): Vec | null {
  const { map } = state
  const start = map.starts[player]
  const label = regionsFor(state, player, false)
  const door = nearestWalkable(groundOf(map, player), start.x, start.y)
  for (let i = 0; door && i < SHORES; i++) {
    const at = shoreFrom(state, start)
    if (at && label[at.y * map.size + at.x] === label[door.y * map.size + door.x]) return at
  }
  return null
}

/** Dlaždice, odkud se jednotka dostane tam, kde teď stojí. Null = nestojí nikde, odkud by se dalo jít. */
function homeland(state: GameState, e: Entity): ((x: number, y: number) => boolean) | null {
  const ground = groundFor(state.map, e)
  const start = nearestWalkable(ground, Math.round(e.x), Math.round(e.y))
  if (!start) return null
  const label = regionsFor(state, e.owner, afloat(e.kind))
  const home = label[start.y * ground.size + start.x]
  if (!home) return null // dlaždice se otevřela až v tomhle kroku
  return (x, y) => walkable(ground, x, y) && label[y * ground.size + x] === home
}

/** Dlaždice v mezikruží kolem jednotky, odkud se dostane zpátky a kde nikdo nestojí. */
export function openAround(state: GameState, e: Entity, [least, most]: readonly [number, number]): Vec[] {
  const back = homeland(state, e)
  if (!back) return []
  const near = state.entities.filter((o) => o !== e && isUnit(o.kind) && dist(o, e) <= most + 1)
  return tilesAround(state, e, most).filter((t) => dist(t, e) >= least && back(t.x, t.y) && near.every((o) => dist(o, t) >= 0.75))
}

/** Kam jednotka dopadne, když ji něco odhodí od `from`: nejdál `tiles` dlaždic a jen tam, odkud se dostane zpátky. Null = není kam. */
export function landing(state: GameState, e: Entity, from: Vec, tiles: number): Vec | null {
  const back = homeland(state, e)
  if (!back) return null
  const far = dist(e, from)
  const way = far > 0 ? { x: (e.x - from.x) / far, y: (e.y - from.y) / far } : pick(state, AROUND)
  for (let d = tiles; d >= 1; d--) {
    const [x, y] = [Math.round(e.x) + Math.round(way.x * d), Math.round(e.y) + Math.round(way.y * d)]
    if (back(x, y)) return { x, y }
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

const WALL: MapTile = { terrain: 'grass', resource: null, amount: 0, blocked: true }

/** Mapa, na které se od Town Center drží `clear` a od `shun` PACK.edge. Kdo jde z `from` a je blíž, víc se nepřiblíží. */
export function skirting(state: GameState, shun?: Vec, clear: number = CLEAR, from?: Vec): Ground {
  const ground = groundOf(state.map, -1)
  const tiles = [...ground.tiles]
  const zones = state.entities.filter((e) => e.kind === 'townCenter').map((at) => ({ at: at as Vec, keep: clear }))
  if (shun) zones.push({ at: shun, keep: PACK.edge })
  const start = from && { x: Math.round(from.x), y: Math.round(from.y) }
  for (const { at, keep } of zones) {
    const r = start ? Math.min(keep, dist(at, start)) : keep
    for (const t of tilesAround(state, at, r)) if (dist(t, at) < r) tiles[t.y * ground.size + t.x] = WALL
  }
  return { ...ground, tiles }
}

/** Cesta po mapě ze `skirting`. Null = nedá se tam dojít. */
export const wayTo = (state: GameState, from: Vec, to: Vec, shun?: Vec, clear: number = CLEAR): Vec[] | null => wayOn(skirting(state, shun, clear, from), from, to)

/** Totéž pro toho, kdo hledá víc cest po stejné mapě. */
export function wayOn(ground: Ground, from: Vec, to: Vec): Vec[] | null {
  const [tx, ty] = [Math.round(to.x), Math.round(to.y)]
  const way = explore(ground, from.x, from.y, (x, y) => x === tx && y === ty, (x, y) => Math.hypot(x - tx, y - ty))
  return way.end < 0 ? null : way.pathTo(way.end)
}

/** Nejbližší dlaždice k `end` v pruhu u stejného kraje, kam se od `from` dá dojít. Když je cíl stáda zastavěný. */
export function edgeNear(state: GameState, from: Vec, end: Vec): Vec | null {
  const { size } = state.map
  const sides = ({ x, y }: Vec): number[] => [x, size - 1 - x, y, size - 1 - y]
  const near = sides(end)
  const side = near.indexOf(Math.min(...near))
  const label = regionsFor(state, -1, false)
  const home = label[Math.round(from.y) * size + Math.round(from.x)]
  let best: Vec | null = null
  for (let i = 0; home && i < label.length; i++) {
    const at = { x: i % size, y: Math.floor(i / size) }
    if (label[i] === home && sides(at)[side] < HERD.band && (!best || dist(at, end) < dist(best, end))) best = at
  }
  return best
}

/** Volné dlaždice u místa od nejbližší, jen ty, odkud se k němu dá dojít. */
function openBy(state: GameState, at: Vec, count: number, fits: (t: Vec) => boolean = () => true): Vec[] {
  const label = regionsFor(state, -1, false)
  const { size } = state.map
  const home = label[Math.round(at.y) * size + Math.round(at.x)]
  if (!home) return [] // mezitím ho někdo zastavěl
  const open = tilesAround(state, at, 3).filter((t) => label[t.y * size + t.x] === home && fits(t))
  return open.sort((a, b) => dist(a, at) - dist(b, at)).slice(0, count)
}

/** Zvířata nebo vojáci bez hráče na volných dlaždicích u místa. */
export const release = (state: GameState, kind: UnitKind, at: Vec, count: number, fits?: (t: Vec) => boolean): Entity[] =>
  openBy(state, at, count, fits).map((t) => spawn(state, -1, kind, t.x, t.y))

/** Hromádky zlata na zemi, každá na své dlaždici. Leží, dokud je nesebere vesničan. */
export function dropGold(state: GameState, at: Vec, piles: number, each: number): void {
  for (const { x, y } of openBy(state, at, piles)) state.items.push({ id: state.nextId++, kind: 'gold', x, y, gold: each })
}

/** Nová stavba nebo ložisko zlato odsune vedle sebe, ať pod ním nezůstane. */
export function pushGold(state: GameState, site: Pick<Entity, 'x' | 'y' | 'radius'>): void {
  const ground = groundOf(state.map, -1)
  for (const item of state.items) {
    if (item.kind !== 'gold' || footprintDist(site, item.x, item.y) > 0 || walkable(ground, item.x, item.y)) continue
    Object.assign(item, nearestWalkable(ground, item.x, item.y))
  }
}
