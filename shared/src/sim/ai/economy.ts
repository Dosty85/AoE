import { ResourceKind } from '../../types'
import { Entity, footprintDist, isAnimal, isDropoff } from '../state'
import { natureOf } from '../wildlife'
import { freeFields } from './farming'
import { unsafe } from './ground'
import { Source } from './memory'
import { demand } from './plan'
import { RESOURCES } from './roles'
import { sources } from './sources'
import { View, dist, isFree, once } from './view'
import { Wish } from './wish'

const HORIZON = 90 // s, na jak dlouho dopředu se plánuje potřeba
const CROWD = 2 // víc vesničanů na jednu dlaždici suroviny se neposílá, když je kam jinam
const SHIFT_EVERY = 100 // kroků mezi přesuny vesničanů, kteří už pracují
const FIELD = 4 // o kolik radši keře než pole, osít ho něco stojí
const PASTURE = 9 // dál od skladu se na zvěř nechodí
const BUTCHERS = 4
const MOVE = 0.1 // největší díl vesničanů, kteří mění práci naráz
const TOO_FAR = 5 // o kolik blíž musí být jiné ložisko, aby se k němu přešlo

/** Rozdělí vesničany mezi suroviny podle potřeby, součet je přesně `n`. */
export function split(need: Record<ResourceKind, number>, n: number): Record<ResourceKind, number> {
  const sum = RESOURCES.reduce((a, r) => a + need[r], 0)
  const out: Record<ResourceKind, number> = { food: 0, wood: 0, gold: 0, stone: 0 }
  if (!sum) return out
  const exact = RESOURCES.map((r) => ({ r, share: (need[r] / sum) * n }))
  let left = n
  for (const { r, share } of exact) left -= out[r] = Math.floor(share)
  exact.sort((a, b) => (b.share % 1) - (a.share % 1))
  for (const { r } of exact.slice(0, left)) out[r]++
  return out
}

/** Nejlepší volná dlaždice suroviny pro vesničana. */
export function pickSource(v: View, w: Entity, kind: ResourceKind): Source | null {
  const load = new Map<string, number>()
  for (const o of v.workers) if (o !== w && o.gather) load.set(`${o.gather.gx},${o.gather.gy}`, (load.get(`${o.gather.gx},${o.gather.gy}`) ?? 0) + 1)
  let best: Source | null = null
  let bs = Infinity
  for (const s of sources(v, kind)) {
    if (s.cost * 2 >= bs) break // seřazené, dál už bude jen hůř
    const over = Math.max(0, (load.get(`${s.gx},${s.gy}`) ?? 0) - CROWD + 1)
    const score = s.cost * 2 + dist(w, { x: s.gx, y: s.gy }) * 0.5 + over * 6
    if (score >= bs || unsafe(v, { x: s.gx, y: s.gy })) continue
    bs = score
    best = s
  }
  if (kind !== 'food') return best
  for (const f of freeFields(v)) {
    const score = dist(w, f) * 0.5 + FIELD
    if (load.has(`${f.x},${f.y}`) || score >= bs || unsafe(v, f)) continue
    bs = score
    best = { gx: f.x, gy: f.y, cost: 0 }
  }
  return best
}

/** Ovce a zabitá zvěř u skladu jídla. Na jednom kuse jich pracuje jen pár. */
function preyFor(v: View, w: Entity): Entity | null {
  const near = once(v, 'prey', () => {
    const drops = v.built.filter((b) => isDropoff(b.kind, 'food'))
    const ours = (e: Entity): boolean => e.hp <= 0 || (natureOf(e) === 'tame' && (e.owner === v.me || e.owner < 0))
    return v.state.entities.filter((e) => isAnimal(e.kind) && e.food > 0 && ours(e) && drops.some((b) => footprintDist(b, e.x, e.y) < PASTURE) && !unsafe(v, e))
  })
  const free = near.filter((e) => v.workers.filter((o) => o !== w && o.gather?.animal === e.id).length < BUTCHERS)
  return free.reduce<Entity | null>((a, b) => (a && (a.hp <= 0 === b.hp <= 0 ? dist(a, w) <= dist(b, w) : a.hp <= 0) ? a : b), null)
}

function sendTo(v: View, w: Entity, kind: ResourceKind): boolean {
  const prey = kind === 'food' ? preyFor(v, w) : null
  if (prey) {
    v.send({ type: 'attack', ids: [w.id], targetId: prey.id })
    if (w.gather?.animal !== undefined) return true
  }
  const s = pickSource(v, w, kind)
  if (!s) return false
  v.send({ type: 'gather', ids: [w.id], gx: s.gx, gy: s.gy })
  return w.task === 'gather'
}

/** Dá práci nečinným a občas přesune někoho tam, kde je víc potřeba. */
export function assignWorkers(v: View, plan: readonly Wish[]): void {
  const need = demand(v, plan, HORIZON)
  // co se nedá těžit, na to se s lidmi nepočítá
  const farmers = v.workers.filter((w) => w.task === 'gather' && w.gather?.farm !== undefined).length
  const fields = farmers + freeFields(v).length
  for (const r of RESOURCES) if (!sources(v, r).length && !(r === 'food' && fields)) need[r] = 0
  const gatherers = v.workers.filter((w) => w.task === 'gather' && w.gather)
  const idle = v.workers.filter(isFree)
  const n = gatherers.length + idle.length
  let want = split(need, n)
  // na každém poli pracuje jen jeden, ostatní radši jinam
  if (!sources(v, 'food').length && want.food > fields) want = { ...split({ ...need, food: 0 }, n - fields), food: fields }
  const have: Record<ResourceKind, number> = { food: 0, wood: 0, gold: 0, stone: 0 }
  for (const w of gatherers) have[w.gather!.kind]++
  const byNeed = (): ResourceKind[] => [...RESOURCES].sort((a, b) => want[b] - have[b] - (want[a] - have[a]))

  for (const w of idle) {
    const kind = byNeed().find((r) => sendTo(v, w, r))
    if (kind) have[kind]++
  }
  if (v.state.tick >= v.mem.shiftAt && !idle.length) {
    v.mem.shiftAt = v.state.tick + SHIFT_EVERY
    if (!shift(v, gatherers, want, have, byNeed())) closer(v, gatherers)
  }
}

/** Přesune pár lidí z přebytku do nedostatku. Napřed ty, kdo nic nenesou. */
function shift(
  v: View,
  gatherers: Entity[],
  want: Record<ResourceKind, number>,
  have: Record<ResourceKind, number>,
  order: ResourceKind[],
): boolean {
  const short = order[0]
  const over = order[order.length - 1]
  const n = Math.min(want[short] - have[short], have[over] - want[over])
  if (n < Math.max(1, gatherers.length * 0.08)) return false
  const movers = gatherers.filter((w) => w.gather!.kind === over).sort((a, b) => a.carry - b.carry || a.id - b.id)
  for (const w of movers.slice(0, Math.ceil(Math.min(n / 2, gatherers.length * MOVE)))) sendTo(v, w, short)
  return true
}

/** Kdo nosí zbytečně daleko, přejde k bližšímu ložisku. */
function closer(v: View, gatherers: Entity[]): void {
  let moved = 0
  for (const w of gatherers) {
    const { kind, gx, gy } = w.gather!
    if (w.carry > 3 || w.gather!.farm !== undefined || w.gather!.animal !== undefined) continue
    const best = pickSource(v, w, kind)
    const now = v.built.filter((b) => isDropoff(b.kind, kind)).reduce((d, b) => Math.min(d, footprintDist(b, gx, gy)), Infinity)
    if (!best || now - best.cost < TOO_FAR) continue
    v.send({ type: 'gather', ids: [w.id], gx: best.gx, gy: best.gy })
    if (++moved >= 3) return
  }
}
