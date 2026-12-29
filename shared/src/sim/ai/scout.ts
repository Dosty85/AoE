import { SIM_HZ } from '../../constants'
import { isExplored } from '../sight'
import { Entity, UnitKind, Vec, entityById, isUnit } from '../state'
import { unitDef } from '../stats'
import { guards } from './army'
import { homeWalk } from './ground'
import { armyAt } from './plan'
import { isRam } from './roles'
import { scarce } from './sources'
import { View, dist, dodges, isFoe, isFree, once, seconds } from './view'

const AGAIN = 30 * SIM_HZ // kroků, než pošle dalšího, když se zvěd nevrátí
const LONG = 120 * SIM_HZ // déle na jedno místo nejde
const SETTLE = SIM_HZ // kroků, než se pozná, že se zastavil
const HOME = 12 // tak blízko domova už zase patří k ostatním
const APART = 6 // co je blíž místu, kam se dojít nedalo, to se nezkouší
const LOOK = 300 // z kolika nejbližších neznámých dlaždic vybírá

/** Byl už tam někdo z jeho lidí? Na mapě odkryté od začátku je prozkoumané všechno, ale navštívené ne. */
export const visited = ({ state, me }: View, { x, y }: Vec): boolean => !state.fog || ((state.fog.explored[y * state.map.size + x] >> me) & 1) === 1

const failed = (v: View, at: Vec, apart: number): boolean => v.mem.tried.some((t) => dist(t, at) < apart)

/** Živí nepřátelé, o kterých neví ani o jedné budově. */
export const lost = (v: View): boolean =>
  once(v, 'lost', () => v.state.players.some((p) => p.id !== v.me && isFoe(v.state, v.me, p.id) && !v.foes.some((f) => f.owner === p.id && !isUnit(f.kind))))

/** Místa základen, kde ještě nebyl a kde může být někdo, koho nezná. */
export const unchecked = (v: View): Vec[] =>
  lost(v) && !v.apart ? v.state.map.starts.filter((s, i) => i !== v.me && !visited(v, s) && !failed(v, s, 1)) : []

/** Kde asi má nepřítel hlavní budovu, když z jeho základny zatím viděl jen kousek. */
export function lair(v: View, foe: number): Vec | null {
  const seen = v.foes.filter((f) => f.owner === foe && !isUnit(f.kind))
  const spots = v.state.map.starts.filter((s, i) => i !== v.me && !visited(v, s) && !failed(v, s, 1))
  const away = (s: Vec): number => Math.min(...seen.map((b) => dist(b, s)))
  return seen.length && spots.length ? spots.reduce((a, b) => (away(b) < away(a) ? b : a)) : null
}

/** Kam se jít podívat: k neznámým základnám, a když nepomohly nebo docházejí suroviny, na nejbližší neznámé místo. */
function target(v: View, from: Vec): Vec | null {
  const bases = unchecked(v)
  if (bases.length) return bases.reduce((a, b) => (dist(b, from) < dist(a, from) ? b : a))
  if (!lost(v) && !(['food', 'wood', 'gold'] as const).some((r) => scarce(v, r))) return null
  const { size } = v.state.map
  const { order, field } = homeWalk(v)
  let best: Vec | null = null
  let bs = Infinity
  let left = LOOK
  for (const i of order) {
    const at = { x: i % size, y: Math.floor(i / size) }
    if (isExplored(v.state, v.me, at.x, at.y) || failed(v, at, APART)) continue
    const score = dist(at, from) + field[i] * 0.5
    if (score < bs) [best, bs] = [at, score]
    if (!--left) break
  }
  return best
}

/** Koho poslat: nejrychlejšího volného vojáka, dokud žádný není, tak vesničana. */
function pickScout(v: View): Entity | undefined {
  const men = guards(v).filter((e) => isFree(e) && !isRam(e.kind) && !dodges(v, e))
  const speed = (e: Entity): number => unitDef(v.player, e.kind as UnitKind).speed
  if (men.length) return men.reduce((a, b) => (speed(b) > speed(a) ? b : a))
  if (v.workers.length < armyAt(v) * 0.6) return undefined
  const idle = v.workers.filter((w) => w.task !== 'build' && w.task !== 'garrison' && w.target === null && !dodges(v, w))
  return idle.sort((a, b) => a.carry - b.carry || a.id - b.id)[0]
}

/** Jeden zvěd hledá nepřátele. Až ví, kde jsou, vrátí se k ostatním. */
export function scout(v: View): void {
  const { mem, state } = v
  const trip = mem.scout
  if (trip && mem.dodging.has(trip.id)) return // čeká, než uhodí blesk
  let man: Entity | undefined
  if (trip) {
    man = entityById(state, trip.id)
    const { goal } = trip
    const stopped = !!man && isFree(man) && state.tick - trip.since > SETTLE
    const known = trip.back || visited(v, goal)
    if (!man || man.owner !== v.me || man.hp <= 0) {
      if (!known) mem.tried.push(goal)
      mem.scout = null
      mem.scoutAt = state.tick + AGAIN
      return
    }
    if (trip.back && !stopped && dist(man, v.home) > HOME && state.tick - trip.since < LONG) return
    if (trip.back) {
      mem.scout = null
      return
    }
    if (!known && !stopped && state.tick - trip.since < LONG) return
    if (!known) mem.tried.push(goal)
  } else if (seconds(state) < v.profile.scoutAt || state.tick < mem.scoutAt) return
  const goal = target(v, man ?? v.home)
  if (goal) man ??= pickScout(v)
  if (!man) return
  if (!goal) {
    // vesničan puštěný u cizí základny by tam vytáhl celé vojsko na pomoc
    if (trip) {
      mem.scout = { id: man.id, goal: v.home, since: state.tick, back: true }
      v.send({ type: 'move', ids: [man.id], tx: v.home.x, ty: v.home.y })
    }
    return
  }
  mem.scout = { id: man.id, goal: { x: goal.x, y: goal.y }, since: state.tick }
  v.send({ type: 'move', ids: [man.id], tx: goal.x, ty: goal.y })
}
