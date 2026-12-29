import { SIM_HZ } from '../../constants'
import { Entity, Vec, entityById, isUnit } from '../state'
import { HOPELESS, LAST_WAIT, guards, inWave, mainTarget, musterPoint, oddsAgainst } from './army'
import { canShip, capacity } from './harbor'
import { forecast } from './forecast'
import { navy } from './fleet'
import { waveLand } from './ground'
import { Voyage, Wave } from './memory'
import { isMonk } from '../monk'
import { isRam } from './roles'
import { Base, abroad, bases, byIsle, isTransport, landingSite, nearestDock, pirates, ships } from './sea'
import { monks } from './support'
import { View, dist, isFree } from './view'

// Výsadek: vojsko se nalodí, přepluje a vylodí kousek od cizí základny. Tam ho převezme obyčejná vlna.

const WINNING = 0.25 // odhad, při kterém opatrný soupeř vypluje
const READY = 0.85 // s jakým dílem lidí na palubě se vyplouvá hned
const PATIENCE = 35 * SIM_HZ // jak dlouho se čeká na opozdilce
const GIVE_UP = 90 * SIM_HZ // po téhle době se nalodění zruší
const SAIL = 120 * SIM_HZ // déle plavba netrvá
const CALM = 120 // s, po kterých začne slevovat
const DONE = 300 // s bez surovin i bez lodi, pak už se nic nezmění
const CLERGY = 2 // kolik mnichů jede s výsadkem
const ESCORT = 8 // s menším vojskem mniši nejezdí
const FEW = 4 // menší skupinu z cizího ostrova odveze domů

const ids = (es: readonly Entity[]): number[] => es.map((e) => e.id)
const mine = (v: View, list: readonly number[]): Entity[] => list.map((id) => entityById(v.state, id)).filter((e): e is Entity => !!e && e.owner === v.me && e.hp > 0)

/** Vyšle výsadek, když je čas, dost lidí i lodí a ví, kde přistát. Čas hlídá `launch`. */
export function embark(v: View): void {
  const { mem, profile, state } = v
  const { sea } = mem
  if (sea.voyage) return
  const waiting = mem.dry === null ? 0 : state.tick - mem.dry
  if (lostCause(v, waiting / SIM_HZ)) return v.send({ type: 'resign', player: v.me })
  // děravou loď neriskuje, ledaže už jinou nepostaví
  const fleet = ships(v, isTransport).filter((s) => !s.garrison.length && s.id !== sea.scout?.id && (s.hp > s.maxHp / 3 || mem.dry !== null))
  const room = fleet.length * capacity(v)
  if (!room || fetchBack(v, fleet)) return
  const last = waiting > LAST_WAIT * SIM_HZ
  const force = [...guards(v)].sort((a, b) => +isRam(b.kind) - +isRam(a.kind) || a.id - b.id)
  if (last) force.push(...v.workers)
  // čím déle čeká, s tím menší skupinou a horší vyhlídkou vypluje, jinak by se vyčerpaní soupeři nikdy neutkali
  const urge = Math.max(0, state.tick / SIM_HZ - Math.max(mem.nextWave / SIM_HZ, profile.firstAttack) - CALM) / CALM
  const size = Math.min(profile.wave.max, room, profile.wave.first + profile.wave.growth * mem.sent) / (1 + urge)
  if (!force.length || (force.length < size && mem.dry === null)) return
  const men = force.slice(0, profile.all || last ? room : size)
  const base = pickBase(v, men)
  if (!base) return
  // když už víc lidí nepřibude nebo se nevejde, jde se i do nejistoty
  const full = men.length >= Math.min(room, profile.wave.max) || last
  if (profile.careful && !full && base.odds < WINNING - urge * 0.3) return
  if (profile.careful && !last && urge < 1 && pirates(v).length && forecast(state, navy(v), pirates(v)) < -0.2) return
  const all = [...men.slice(0, room - (men.length < ESCORT ? 0 : CLERGY)), ...(men.length < ESCORT ? [] : clergy(v))]
  start(v, fleet.slice(0, Math.ceil(all.length / capacity(v))), all, base.at, base.site)
  mem.sent++
}

/** Mniši, kteří jsou doma a nic nenesou. */
const clergy = (v: View): Entity[] => monks(v).filter((m) => !m.relics && m.task !== 'relic' && !abroad(v, m)).slice(0, CLERGY)

/** Nemá nikoho, nebo se nemá čím dostat z ostrova a nic nepřibude. Kdo má spojence, hraje dál. */
function lostCause(v: View, waiting: number): boolean {
  if (v.mem.dry === null || v.friends.length) return false
  if (!v.workers.length && !v.army.length) return waiting > HOPELESS
  return waiting > DONE && !ships(v, isTransport).length && !canShip(v)
}

/** Na koho plout: nejslabší obrana, při podobné síle ten bližší. */
function pickBase(v: View, men: Entity[]): (Base & { site: Vec; odds: number }) | null {
  let best: (Base & { site: Vec; odds: number; score: number }) | null = null
  for (const b of bases(v)) {
    const site = landingSite(v, b.at)
    if (!site) continue
    const odds = oddsAgainst(v, b.foe, men)
    const score = odds - dist(v.home, b.at) / v.state.map.size
    if (!best || score > best.score) best = { ...b, site, odds, score }
  }
  return best
}

function start(v: View, fleet: Entity[], men: Entity[], to: Vec, at: Vec, back = false): void {
  v.mem.sea.voyage = { phase: 'board', ships: ids(fleet), ids: ids(men), to, at, back, since: v.state.tick }
}

/** Kdo zbyl na cizím ostrově bez práce: velká skupina jde dál, malá domů. */
function fetchBack(v: View, fleet: Entity[]): boolean {
  const away = inWave(v)
  // mniši sami jedou domů, až když je tam vojsko nechá
  const [men] = byIsle(v, [...v.army, ...monks(v)].filter((e) => !away.has(e.id) && abroad(v, e) && !(isMonk(e) && v.mem.waves.length)))
  if (!men) return false
  const next = men.length > FEW ? pickBase(v, men) : null
  const load = men.slice(0, fleet.length * capacity(v))
  const base = nearestDock(v, v.home)
  if (!next && !base) return false
  start(v, fleet.slice(0, Math.ceil(load.length / capacity(v))), load, next?.at ?? v.home, next?.site ?? musterPoint(v), !next)
  return true
}

/** Vede rozjetou plavbu. */
export function leadVoyage(v: View): void {
  const { sea } = v.mem
  const trip = sea.voyage
  if (!trip) {
    // náklad, který neměl kde vystoupit, se vrátí
    const full = ships(v, isTransport).filter((s) => s.garrison.length && isFree(s))
    if (full.length) v.send({ type: 'unload', ids: ids(full), tx: v.home.x, ty: v.home.y })
    return
  }
  const fleet = mine(v, trip.ships)
  const aboard = fleet.reduce((n, s) => n + s.garrison.length, 0)
  const ashore = mine(v, trip.ids)
  if (!fleet.length || (!ashore.length && !aboard)) return finish(v, trip, ashore)
  if (trip.phase === 'board') return board(v, trip, fleet, ashore, aboard)
  const late = v.state.tick - trip.since > SAIL
  if (!aboard || late) return finish(v, trip, ashore)
  const stopped = fleet.filter((s) => s.garrison.length && isFree(s))
  if (stopped.length) v.send({ type: 'unload', ids: ids(stopped), tx: trip.at.x, ty: trip.at.y })
}

function board(v: View, trip: Voyage, fleet: Entity[], ashore: Entity[], aboard: number): void {
  const waited = v.state.tick - trip.since
  const all = aboard + ashore.length
  // na mnicha se chvíli počká, chodí pomalu
  if (!ashore.length || (aboard >= all * READY && !ashore.some(isMonk)) || (aboard >= all / 2 && waited > PATIENCE) || (aboard && waited > GIVE_UP)) {
    // kdo to nestihl, zůstává doma
    trip.ids = fleet.flatMap((s) => ids(s.garrison))
    Object.assign(trip, { phase: 'sail', since: v.state.tick })
    v.send({ type: 'unload', ids: ids(fleet.filter((s) => s.garrison.length)), tx: trip.at.x, ty: trip.at.y })
    if (ashore.length) v.send({ type: 'stop', ids: ids(ashore) })
    return
  }
  if (waited > GIVE_UP) return finish(v, trip, [])
  let idle = ashore.filter((e) => e.task !== 'garrison')
  for (const s of fleet) {
    const coming = ashore.filter((e) => e.task === 'garrison' && e.site === s.id).length
    const crew = idle.slice(0, Math.max(0, capacity(v) - s.garrison.length - coming))
    if (crew.length) v.send({ type: 'garrison', ids: ids(crew), targetId: s.id })
    idle = idle.slice(crew.length)
  }
}

/** Vyloděné převezme vlna, lodě se vrátí. */
function finish(v: View, trip: Voyage, men: Entity[]): void {
  const { mem, state } = v
  mem.sea.voyage = null
  mem.nextWave = state.tick + (trip.back ? 0 : v.profile.waveGap * SIM_HZ)
  const troops = men.filter((e) => !isMonk(e)) // mniši jdou za nimi, viz bless()
  if (troops.length && !trip.back) {
    const near = v.foes.filter((f) => !isUnit(f.kind) && dist(f, trip.to) < state.map.size * 0.3)
    const foe = near.length ? near.reduce((a, b) => (dist(b, trip.to) < dist(a, trip.to) ? b : a)).owner : -1
    mem.waves.push({ ids: ids(troops), foe, phase: 'march', stage: trip.at, since: state.tick, search: trip.to })
  }
  const fleet = mine(v, trip.ships).filter((s) => !s.garrison.length)
  const base = nearestDock(v, v.home)
  if (fleet.length && base) v.send({ type: 'move', ids: ids(fleet), tx: base.x, ty: base.y })
}

/** Vlna se vylodila naslepo: jde ke středu ostrova, dokud nepozná, čí je. */
export function explores(v: View, w: Wave, men: Entity[]): boolean {
  if (w.foe >= 0) return false
  const land = waveLand(v, w, men[0])
  const near = v.foes.filter((f) => mainTarget(v, f.owner, men[0], land))
  if (near.length) {
    w.foe = near[0].owner
    return false
  }
  const to = w.search!
  if (men.some((e) => dist(e, to) < 4)) w.ids = [] // nikdo tu není
  else {
    const idle = men.filter(isFree)
    if (idle.length) v.send({ type: 'attackMove', ids: ids(idle), tx: to.x, ty: to.y })
  }
  return true
}
