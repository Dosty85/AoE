import { STORM } from '../../data/nature'
import { eventsFor } from '../nature/events'
import { explore } from '../pathfinding'
import { PlanStep, goalOf } from '../plan'
import { Entity, Vec, entityById, isAnimal, isUnit, isWorker } from '../state'
import { groundFor } from '../water'
import { unsafe } from './ground'
import { View, dist } from './view'
import { crew } from './wish'

// Jak počítač reaguje na přírodu. O událostech ví totéž co klient hráče, viz eventsFor.

const SAFE = STORM.reach + 0.5 // jak daleko od blesku si stoupne, ať ho ostatní nezatlačí zpátky
const FIREMEN = 2 // víc vesničanů k jedné hořící budově nejde

/** Kam za chvíli uhodí. Bouřka jen na pohled nikomu neublíží. */
const strikes = (v: View): { x: number; y: number; at: number }[] =>
  eventsFor(v.state, v.me).flatMap((e) => (e.kind === 'storm' && !e.show ? (e.marks ?? []).filter((m) => m.at > v.state.tick) : []))

/** Kdo podle obtížnosti uhýbá. Rozložený trebuchet by se složit nestihl. */
const nimble = (v: View): Entity[] =>
  v.seen.filter((e) => e.owner === v.me && isUnit(e.kind) && !isAnimal(e.kind) && e.hp > 0 && e.mode === 'packed' && (v.profile.dodge === 'all' || isWorker(e)))

/** Co jednotka dělá, jako rozkazy, kterými se k tomu vrátí. */
function errand(e: Entity): PlanStep[] {
  const prey = e.task === 'gather' ? e.gather?.animal : undefined
  const goal: PlanStep | null = prey === undefined ? goalOf(e) : { type: 'attack', targetId: prey }
  return goal ? [goal, ...e.plan] : e.plan
}

/** Uhne z kruhu, kam za chvíli uhodí blesk, a po ráně se vrátí k tomu, co dělal. */
export function dodge(v: View): void {
  if (v.profile.dodge === 'none') return
  const { mem, state } = v
  for (const [id, { until, back }] of [...mem.dodging]) {
    if (until > state.tick) continue
    mem.dodging.delete(id)
    if (entityById(state, id)?.owner === v.me) back.forEach((step, i) => v.send({ ...step, ids: [id], ...(i && { queue: true as const }) }))
  }
  const marks = strikes(v)
  if (!marks.length) return
  const until = Math.max(...marks.map((m) => m.at))
  const clear = (at: Vec): boolean => marks.every((m) => dist(m, at) >= SAFE)
  const taken = new Set<string>()
  for (const e of nimble(v)) {
    const before = mem.dodging.get(e.id)
    if (clear(e) || (before && before.until >= until)) continue
    const ground = groundFor(state.map, e)
    const { end } = explore(ground, e.x, e.y, (x, y) => clear({ x, y }) && !taken.has(`${x} ${y}`))
    if (end < 0) continue // není kam
    const to = { x: end % ground.size, y: Math.floor(end / ground.size) }
    taken.add(`${to.x} ${to.y}`)
    const back = before?.back ?? errand(e)
    mem.dodging.delete(e.id)
    v.send({ type: 'move', ids: [e.id], tx: to.x, ty: to.y })
    mem.dodging.set(e.id, { until, back })
  }
}

/** Hořící budovu jdou opravovat dva nejbližší vesničané, první úder oheň uhasí. Pak se vrátí ke své práci. */
export function mend(v: View): void {
  for (const b of [...v.built, ...v.sites]) {
    if (b.burnUntil <= v.state.tick || unsafe(v, b)) continue
    const missing = FIREMEN - v.workers.filter((w) => w.task === 'build' && w.site === b.id).length
    if (missing <= 0) continue
    for (const w of crew(v, b, missing)) {
      const back = errand(w)
      v.send({ type: 'assist', ids: [w.id], buildingId: b.id })
      for (const step of back) v.send({ ...step, ids: [w.id], queue: true })
    }
  }
}
