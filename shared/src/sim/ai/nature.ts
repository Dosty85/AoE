import { STORM } from '../../data/nature'
import type { SeenEvent } from '../nature'
import { eventsFor } from '../nature/events'
import { explore } from '../pathfinding'
import { PlanStep, goalOf } from '../plan'
import { Entity, Vec, entityById, isAnimal, isUnit, isWorker } from '../state'
import { groundFor } from '../water'
import { unsafe } from './ground'
import { View, dist, once } from './view'
import { crew } from './wish'

// Jak počítač reaguje na přírodu. O událostech ví totéž co klient hráče, viz eventsFor.

const SAFE = STORM.reach + 0.5 // jak daleko od blesku si stoupne, ať ho ostatní nezatlačí zpátky
const FIREMEN = 2 // víc vesničanů k jedné hořící budově nejde

/** O kterých událostech ví. */
export const heard = (v: View): SeenEvent[] => once(v, 'heard', () => eventsFor(v.state, v.me))

/** Kam za chvíli uhodí. Bouřka jen na pohled nikomu neublíží. */
const strikes = (v: View): { x: number; y: number; at: number }[] =>
  heard(v).flatMap((e) => (e.kind === 'storm' && !e.show ? (e.marks ?? []).filter((m) => m.at > v.state.tick) : []))

/** Kdo podle obtížnosti uhýbá. Rozložený trebuchet by se složit nestihl. */
const nimble = (v: View): Entity[] =>
  v.seen.filter((e) => e.owner === v.me && isUnit(e.kind) && !isAnimal(e.kind) && e.hp > 0 && e.mode === 'packed' && (v.profile.dodge === 'all' || isWorker(e)))

/** Co jednotka dělá, jako rozkazy, kterými se k tomu vrátí. */
export function returnOf(e: Entity): PlanStep[] {
  const prey = e.task === 'gather' ? e.gather?.animal : undefined
  const goal: PlanStep | null = prey === undefined ? goalOf(e) : { type: 'attack', targetId: prey }
  return goal ? [goal, ...e.plan] : e.plan
}

/** Pošle ho zpátky k tomu, co dělal. */
export const resume = (v: View, id: number, back: readonly PlanStep[]): void =>
  back.forEach((step, i) => v.send({ ...step, ids: [id], ...(i && { queue: true as const }) }))

/** Po ráně se každý vrátí k tomu, co dělal. Volá se před každým dílem rozhodování, jinak by mu stihl dát jinou práci. */
export function comeBack(v: View): void {
  const { mem, state } = v
  for (const [id, { until, back }] of [...mem.dodging]) {
    if (until > state.tick) continue
    mem.dodging.delete(id)
    if (entityById(state, id)?.owner === v.me) resume(v, id, back)
  }
}

/** Uhne z kruhu, kam za chvíli uhodí blesk. Zpátky ho pošle comeBack. */
export function dodge(v: View): void {
  if (v.profile.dodge === 'none') return
  const { mem, state } = v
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
    const back = before?.back ?? returnOf(e)
    mem.dodging.delete(e.id)
    v.send({ type: 'move', ids: [e.id], tx: to.x, ty: to.y })
    mem.dodging.set(e.id, { until, back })
  }
}

/** Hasí budovu, nebo se k ní vrátí, až uhne další ráně? */
const tends = (v: View, w: Entity, b: Entity): boolean =>
  (w.task === 'build' && w.site === b.id) || !!v.mem.dodging.get(w.id)?.back.some((s) => s.type === 'assist' && s.buildingId === b.id)

/** Hořící budovu jdou opravovat dva nejbližší vesničané, první úder oheň uhasí. Pak se vrátí ke své práci. */
export function mend(v: View): void {
  const { cutOff } = v.mem
  const burning = [...v.built, ...v.sites].filter((b) => b.burnUntil > v.state.tick)
  if (!burning.length) return cutOff.clear()
  for (const b of burning) {
    const missing = FIREMEN - v.workers.filter((w) => tends(v, w, b)).length
    if (missing <= 0 || unsafe(v, b)) continue
    for (const w of crew(v, b, missing, (e) => e.task !== 'garrison' && !cutOff.has(`${e.id} ${b.id}`))) {
      const back = returnOf(w)
      v.send({ type: 'assist', ids: [w.id], buildingId: b.id })
      if (w.site !== b.id) cutOff.add(`${w.id} ${b.id}`)
      for (const step of back) v.send({ ...step, ids: [w.id], queue: true })
    }
  }
}
