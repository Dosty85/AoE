import { SIM_HZ } from '../../constants'
import { PIPER, STORM, TORNADO } from '../../data/nature'
import type { SeenEvent } from '../nature'
import { eventsFor } from '../nature/events'
import { closest, funnelAt, wayAhead } from '../nature/tornado'
import { explore } from '../pathfinding'
import { PlanStep, goalOf } from '../plan'
import { Entity, Vec, entityById, isAnimal, isUnit, isWorker } from '../state'
import { groundFor } from '../water'
import { guards } from './army'
import { reachable, unsafe } from './ground'
import { View, dist, dodges, once } from './view'
import { crew } from './wish'

// Jak počítač reaguje na přírodu. O událostech ví totéž co klient hráče, viz eventsFor.

const SAFE = STORM.reach + 0.5 // jak daleko od blesku a dráhy tornáda si stoupne, ať ho ostatní nezatlačí zpátky; dosah mají stejný
const AHEAD = 6 // s, tak dlouho předem uhýbá tornádu, i pomalý stroj to stihne
const PASSED = 1 // s, za jak dlouho po přechodu je zase volno
const JUST = 2 // s, tak dlouho po ráně se ještě pozná, co jednotku zabilo
const NEARBY = STORM.reach + JUST * TORNADO.speed // o kolik mohla od posledního pohledu popojít
const YARD = 20 // tak blízko základny ho krysař zajímá, k soupeři ho nahánět nejde
const FIREMEN = 2 // víc vesničanů k jedné hořící budově nejde

/** O kterých událostech ví. */
export const heard = (v: View): SeenEvent[] => once(v, 'heard', () => eventsFor(v.state, v.me))

/** Co hrozí: kam to sáhne a do kterého kroku je potřeba být stranou. Null = zatím je čas. */
interface Danger {
  hits(at: Vec): boolean
  until(at: Vec): number | null
}

/** Kruhy, kam za chvíli uhodí. Čeká se, než uhodí do všech. */
function strikes(marks: readonly { x: number; y: number; at: number }[]): Danger[] {
  const last = Math.max(...marks.map((m) => m.at))
  return marks.map((m) => ({ hits: (at) => dist(m, at) < SAFE, until: () => last }))
}

/** Dráha tornáda před ním. Uhýbá se, až když je blízko, dřív by stála práce. */
function funnel(ev: { path: Vec[]; on: number }, tick: number): Danger {
  const way = wayAhead(ev, tick)
  return {
    hits: (at) => closest(way, at).gap < SAFE,
    until(at) {
      const comes = Math.max(tick, ev.on) + (closest(way, at).far / TORNADO.speed) * SIM_HZ
      return comes - tick > AHEAD * SIM_HZ ? null : Math.ceil(comes + PASSED * SIM_HZ)
    },
  }
}

/** Co počítači právě hrozí. Co je jen na pohled, nikomu neublíží. */
function dangers(v: View): Danger[] {
  const { tick } = v.state
  const events = heard(v).filter((e) => !e.show)
  const marks = events.flatMap((e) => (e.kind === 'storm' ? (e.marks ?? []).filter((m) => m.at > tick) : []))
  const funnels = events.flatMap(({ kind, path, on }) => (kind === 'tornado' && path ? [funnel({ path, on }, tick)] : []))
  return [...strikes(marks), ...funnels]
}

/** Prošlo tudy před chvílí tornádo, nebo tu uhodil blesk? */
export function stormy(v: View, at: Vec | undefined): boolean {
  const { tick } = v.state
  const since = tick - JUST * SIM_HZ
  return !!at && heard(v).some(({ show, kind, marks, path, on }) => {
    if (show) return false
    if (kind === 'storm') return !!marks?.some((m) => m.at <= tick && m.at >= since && dist(m, at) < NEARBY)
    return kind === 'tornado' && !!path && tick >= on && dist(funnelAt({ path, on }, tick), at) < NEARBY
  })
}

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

/** Uhne z kruhu blesku a z dráhy tornáda. Zpátky ho pošle comeBack. */
export function dodge(v: View): void {
  if (v.profile.dodge === 'none') return
  const { mem, state } = v
  const all = dangers(v)
  if (!all.length) return
  const clear = (at: Vec): boolean => !all.some((d) => d.hits(at))
  const taken = new Set<string>()
  for (const e of nimble(v)) {
    const until = Math.max(...all.map((d) => (d.hits(e) ? (d.until(e) ?? 0) : 0)))
    if (!until) continue
    const before = mem.dodging.get(e.id)
    const goal = e.path[e.path.length - 1]
    if (before && (before.until >= until || (goal && clear(goal)))) {
      before.until = Math.max(before.until, until) // už je na cestě pryč
      continue
    }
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

/** Ke krysaři u svojí nebo spojencovy základny pošle nejbližšího vojáka, který nikde nebojuje. Kde je, ví ze zprávy, za tím, koho vidí, jde až k němu. */
export function shoo(v: View): void {
  if (v.profile.dodge === 'none') return
  const at = eventsFor(v.state, v.me).find((e) => e.kind === 'piper')?.at
  if (!at || ![...v.built, ...v.friends].some((b) => dist(b, at) <= YARD) || !reachable(v, { ...at, radius: 0 })) return
  const man = v.seen.find((e) => e.kind === 'piper')
  if (man && !man.carry) return // už utíká
  const able = guards(v).filter((e) => e.target === null && !dodges(v, e)).sort((a, b) => dist(a, at) - dist(b, at) || a.id - b.id)
  const sent = able.find((e) => e.task === 'visit' && e.site === man?.id)
  if (!able.length || sent) return
  if (man) return v.send({ type: 'visit', ids: [able[0].id], targetId: man.id })
  const end = able[0].path[able[0].path.length - 1]
  if (!end || dist(end, at) > PIPER.scared) v.send({ type: 'move', ids: [able[0].id], tx: at.x, ty: at.y })
}
