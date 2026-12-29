import { SIM_HZ } from '../../constants'
import { ANIMALS } from '../../data/animals'
import { ARRIVE, NATURE, PIPER, calmOf } from '../../data/nature'
import { MapTile, tileAt } from '../../types'
import type { NatureEvent, Place, Rule } from '../nature'
import { startEvent } from '../nature/events'
import { mayHarm } from '../nature/fair'
import { chance, pick } from '../nature/luck'
import { isSoldier } from '../nature/merchant'
import { probe, skirting, tilesAround, wayOn, wayTo } from '../nature/places'
import { baseOf, depart, settle, waiting } from '../nature/visitors'
import { Ground, explore, findPath, groundOf, labelRegions } from '../pathfinding'
import { isFree } from '../plan'
import { dist } from '../shots'
import { regionsFor } from '../spots'
import { Entity, GameState, Vec, clearOrders, entityById, isAnimal, isWorker } from '../state'
import { groundFor } from '../water'
import { isLured } from '../wild'
import { sendHome } from './led'

// Krysař: jednou za zápas obejde základnu oběti a odvede ovce, nebo nečinné vesničany. Voják ho zažene, jinak je po čase pustí sám.

export interface Piping {
  keep: number // jak daleko od Town Center se drží
  way: Vec[] // zastávky kolem základny
  trail: Vec[] // kudy právě prošel, po ní jdou ostatní
  flock: number[] // id v pořadí za ním
  heard: number[] // koho už jednou odvedl, ten na něj znovu neslyší
}

const TRIES = 20 // příchodů, než se to vzdá
const SEARCHES = 160 // hledání cesty na jeden příchod dohromady, víc by zdrželo krok
const LISTEN = 10 // kroků mezi hledáním dalších posluchačů
const SURE = 0.3 // o kolik blíž, než kam je slyšet, musí při hledání cesty někdo být, ať ho mezi dvěma hledáními nemine
const REPATH = 10 // kroků mezi hledáním cesty na místo v řadě
const NEAR = 1.2 // tak blízko svému místu v řadě už jde rovně
const RETRY = 1 // s, po kterých zazděný znovu zkusí utéct
const TURNS: readonly Vec[] = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]].map(([x, y]) => ({ x, y }))

/** Kdy přijde: čas si vylosuje, až když na něj může dojít, a co nejde hned, to zkouší znovu. */
export function piperSystem(state: GameState): void {
  const nature = state.nature!
  if (nature.mood !== 'both' && nature.mood !== 'harsh') return
  if (state.tick === PIPER.from * SIM_HZ) nature.piperAt = state.tick + Math.floor(chance(state) * (PIPER.to - PIPER.from) * SIM_HZ)
  if (state.tick !== nature.piperAt) return
  const next = state.tick + PIPER.retry * SIM_HZ
  const came = mayHarm(state) && startEvent(state, 'piper')
  nature.piperAt = came || next > PIPER.to * SIM_HZ ? null : next
}

/** Odkud přichází a kam mizí: pruh u kraje mapy, na Ostrovech břeh. */
function brink(state: GameState, band: number = PIPER.band): (x: number, y: number) => boolean {
  const { map } = state
  const wet = (t?: MapTile): boolean => t?.terrain === 'water'
  if (state.nature!.mapType === 'islands') return (x, y) => TURNS.some((d) => wet(tileAt(map, x + Math.round(d.x), y + Math.round(d.y))))
  return (x, y) => Math.min(x, y, map.size - 1 - x, map.size - 1 - y) < band
}

/** Koho umí odvést: ovce a krocany, */
const isTame = (e: Entity): boolean => e.hp > 0 && isAnimal(e.kind) && ANIMALS[e.kind].nature === 'tame'
/** a vesničany, kteří nemají nic na práci. */
const isLazy = (e: Entity): boolean => e.hp > 0 && isWorker(e) && e.task === 'idle' && isFree(e) && !e.plan.length && !e.duty

/** Oblast, ve které místo leží, očima hráče: jeho brány jsou otevřené. */
function areaFor(state: GameState, player: number): (at: Vec) => number {
  const label = regionsFor(state, player, false)
  return ({ x, y }) => label[Math.round(y) * state.map.size + Math.round(x)]
}

/** Kde ho kdo uslyší: má to k němu blízko a dojde k němu. */
type Heard = (at: Vec) => boolean

/** Od kraje k základně oběti a kolem ní, napřed na jednu stranu a pak na druhou. Cestou ho musí mít kdo slyšet. */
function place(state: GameState, target: number | null): Place | null {
  if (target === null) return null
  const ears = state.entities.filter((e) => e.owner === target && (isTame(e) || isLazy(e)))
  if (!ears.length) return null
  const area = areaFor(state, target)
  const lands = new Set(ears.map(area))
  const heard: Heard = (at) => ears.some((e) => dist(e, at) <= PIPER.reach - SURE && area(e) === area(at))
  const budget = { left: SEARCHES }
  for (const keep of PIPER.ring) {
    const spot = around(state, baseOf(state, target), keep, (t) => lands.has(area(t)), heard, budget)
    if (spot) return spot
  }
  return null
}

/** `lies` = dlaždice, odkud se k někomu z posluchačů vůbec dá dojít. */
function around(state: GameState, base: Vec, keep: number, lies: (t: Vec) => boolean, heard: Heard, budget: { left: number }): Place | null {
  const { size } = state.map
  const ground = skirting(state, undefined, keep)
  const label = labelRegions(ground)
  const area = (at: Vec): number => label[at.y * size + at.x]
  const ring = tilesAround(state, base, keep + 2).filter((t) => area(t) && lies(t))
  const edge = brink(state)
  const owned = state.entities.filter((e) => e.owner >= 0)
  const walk = walker(ground, heard, budget)
  for (let i = 0; ring.length && i < TRIES && budget.left > 0; i++) {
    const pass = pick(state, ring)
    const start = probe(state, pass, PIPER.legs, (t) => edge(t.x, t.y) && area(t) === area(pass) && owned.every((e) => dist(e, t) > PIPER.unseen))
    if (!start) continue
    // zastávky v osmi směrech, pokud tam je kudy jít
    const stops: (Vec | undefined)[] = TURNS.map((d) => {
      const at = { x: base.x + d.x * (keep + 1), y: base.y + d.y * (keep + 1) }
      return ring.filter((t) => area(t) === area(pass) && dist(t, at) <= 2).sort((a, b) => dist(a, at) - dist(b, at))[0]
    })
    const first = TURNS.reduce((best, d, n) => {
      const along = (k: Vec): number => k.x * (pass.x - base.x) + k.y * (pass.y - base.y)
      return along(d) > along(TURNS[best]) ? n : best
    }, 0)
    // na každou stranu, dokud základna nesahá ke kraji nebo k vodě
    const round = (turn: number): Vec[] => {
      const out: Vec[] = []
      for (let n = 1; n < TURNS.length; n++) {
        const next = stops[(first + turn * n + TURNS.length) % TURNS.length]
        if (!next) break
        out.push(next)
      }
      return out
    }
    const one = round(1)
    const way = [pass, ...one, ...(one.length < TURNS.length - 1 ? round(-1) : [])]
    if (!walk(start, way)) continue
    return { at: start, radius: PIPER.radius, until: state.tick + PIPER.stays * SIM_HZ, piper: { keep, way, trail: [], flock: [], heard: [] } }
  }
  return null
}

/** Uslyší ho někdo, když zastávky obejde? Jde jako stroll. Kolem základny vedou všechny pokusy stejně, úseky si proto pamatuje. */
function walker(ground: Ground, heard: Heard, budget: { left: number }): (start: Vec, way: readonly Vec[]) => boolean {
  const legs = new Map<string, Vec | null>() // kde úsek skončí, null = někdo ho na něm uslyší
  const leg = (from: Vec, stop: Vec): Vec | null => {
    let last = from
    budget.left--
    for (const at of wayOn(ground, from, stop) ?? []) {
      if (dist(last, stop) <= ARRIVE) break
      if (heard(at)) return null
      last = at
    }
    return last
  }
  return (start, way) => {
    if (heard(start)) return true
    let at = start
    for (const stop of way) {
      const key = `${at.x},${at.y},${stop.x},${stop.y}`
      let next = legs.get(key)
      if (next === undefined) legs.set(key, (next = leg(at, stop)))
      if (!next) return true
      at = next
    }
    return false
  }
}

function begin(state: GameState, ev: NatureEvent): void {
  for (const man of settle(state, ev, 'piper', ev.at, 1)) Object.assign(man, { route: [...ev.piper!.way], carry: 1 })
}

/** Jde od zastávky k zastávce, kam se dojít nedá, tu vynechá. True = obešel všechno. */
function stroll(state: GameState, { keep }: Piping, man: Entity): boolean {
  const route = man.route!
  if (route.length && dist(man, route[0]) <= ARRIVE) {
    route.shift()
    man.path = []
  }
  if (route.length && !man.path.length) {
    const path = wayTo(state, man, route[0], undefined, keep)
    if (path?.length) Object.assign(man, { path, pace: PIPER.pace })
    else route.shift()
  }
  return !route.length
}

/** Utíká k nejbližšímu kraji, skrz základnu jen když to jinak nejde. True = je tam. */
function run(state: GameState, { keep }: Piping, man: Entity): boolean {
  if (man.path.length || man.pathCd > 0) return false
  man.pathCd = RETRY
  for (const ground of [skirting(state, undefined, keep, man), groundOf(state.map, -1)]) {
    for (const band of [1, PIPER.band]) {
      const way = explore(ground, man.x, man.y, brink(state, band))
      if (way.end < 0) continue
      man.path = way.pathTo(way.end)
      return !man.path.length
    }
  }
  return false
}

/** Kdo z odvedených za ním pořád jde. */
const followers = (state: GameState, ev: NatureEvent): Entity[] =>
  ev.piper!.flock.flatMap((id) => {
    const e = entityById(state, id)
    return e && e.hp > 0 && isLured(e) ? [e] : []
  })

/** Všechny pustí. Jdou zpátky, odkud je vzal, a hned poslouchají. */
function letGo(state: GameState, ev: NatureEvent): void {
  for (const e of followers(state, ev)) sendHome(state, e, e.led!)
  ev.piper!.flock = []
}

/** Přestane pískat a uteče. */
function flee(state: GameState, ev: NatureEvent, man: Entity): void {
  letGo(state, ev)
  Object.assign(man, { route: [], path: [], pathCd: 0, pace: 0, carry: 0 })
  ev.until = state.tick + PIPER.leaves * SIM_HZ
}

/** Přidají se ovce a krocani oběti, a jen když žádní v doslechu nejsou, tak nečinní vesničané. Jen ti, kdo k němu mají kudy dojít. */
function lure(state: GameState, ev: NatureEvent, man: Entity): void {
  const { flock, heard } = ev.piper!
  const [owner] = ev.targets
  const area = areaFor(state, owner)
  const hears = state.entities.filter((e) => e.owner === owner && e.hp > 0 && !isLured(e) && Math.abs(e.x - man.x) <= PIPER.reach && dist(e, man) <= PIPER.reach && area(e) === area(man))
  const led = followers(state, ev)
  const herd = hears.filter(isTame)
  const animals = led.length ? isAnimal(led[0].kind) : herd.length > 0
  const come = (animals ? herd : hears.filter(isLazy)).filter((e) => !heard.includes(e.id))
  const room = (animals ? PIPER.animals : PIPER.villagers) - flock.length
  if (!come.length || room <= 0) return
  // čas běží od prvního
  if (!heard.length) ev.until = state.tick + NATURE.piper.lasts * SIM_HZ
  for (const e of come.sort((a, b) => dist(a, man) - dist(b, man) || a.id - b.id).slice(0, room)) {
    flock.push(e.id)
    heard.push(e.id)
    const led = { x: e.x, y: e.y, lead: e.task === 'follow' ? e.site : null }
    clearOrders(e)
    Object.assign(e, { task: 'lured', plan: [], led })
  }
}

/** Místo na cestě `back` dlaždic za krysařem. */
function behind(trail: readonly Vec[], back: number): Vec {
  for (let i = trail.length - 1; i > 0; i--) {
    const [a, b] = [trail[i], trail[i - 1]]
    const d = dist(a, b)
    if (d >= back) return { x: a.x + ((b.x - a.x) * back) / d, y: a.y + ((b.y - a.y) * back) / d }
    back -= d
  }
  return trail[0]
}

/** Každý jde na svoje místo v řadě, po stejné cestě jako krysař. */
function lead(state: GameState, ev: NatureEvent, man: Entity): void {
  const { trail } = ev.piper!
  const last = trail[trail.length - 1]
  if (!last || last.x !== man.x || last.y !== man.y) trail.push({ x: man.x, y: man.y })
  const longest = ((PIPER.animals + 1) * PIPER.gap * SIM_HZ) / PIPER.pace
  if (trail.length > longest) trail.shift()
  followers(state, ev).forEach((e, i) => {
    const spot = behind(trail, (i + 1) * PIPER.gap)
    const d = dist(e, spot)
    if (d <= NEAR) e.path = d > 0.01 ? [spot] : []
    else if (!e.path.length || (state.tick + e.id) % REPATH === 0) e.path = findPath(groundFor(state.map, e), e.x, e.y, spot.x, spot.y)
  })
}

function tick(state: GameState, ev: NatureEvent): void {
  const [man] = waiting(state, ev)
  if (!man || state.over || state.players[ev.targets[0]].out) {
    ev.until = state.tick
    return
  }
  ev.at = { x: Math.round(man.x), y: Math.round(man.y) } // značka jde s ním
  if (!man.carry) {
    if (run(state, ev.piper!, man)) ev.until = state.tick
    return
  }
  const piping = ev.piper!
  piping.flock = followers(state, ev).map((e) => e.id)
  const scared = state.entities.some((e) => e.owner >= 0 && e.hp > 0 && Math.abs(e.x - man.x) <= PIPER.scared && isSoldier(e) && dist(e, man) <= PIPER.scared)
  if (scared || state.tick >= ev.until - 1) return flee(state, ev, man)
  if (stroll(state, piping, man)) {
    if (!piping.flock.length) return flee(state, ev, man)
    man.route = [...piping.way.reverse()] // s hejnem jde zase zpátky
  }
  if (state.tick % LISTEN === 0) lure(state, ev, man)
  lead(state, ev, man)
}

/** Ať skončil jakkoli, nikdo za ním nezůstane. Klid oběti běží od teď. */
function end(state: GameState, ev: NatureEvent): void {
  letGo(state, ev)
  depart(state, ev)
  const hit = state.nature!.hits[ev.targets[0]]
  hit.calmUntil = Math.min(hit.calmUntil, state.tick + calmOf(state.nature!.level) * SIM_HZ)
}

export const piper: Rule = { place, begin, tick, end }
