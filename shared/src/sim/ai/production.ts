import { BUILDINGS } from '../../data/buildings'
import { Cost } from '../../data/defs'
import { UNITS, UnitKind } from '../../data/units'
import { Entity, defOf, popCap, popUsed } from '../state'
import { needsWork } from '../build'
import { unsafe } from './ground'
import { Wish, armyAt, fighterOf, trainable, workerGoal } from './plan'
import { FIGHTERS, RESOURCES, WORKERS } from './roles'
import { View, dist, queued, workerCount } from './view'

type Purse = Required<Cost>

const REPAIR_CREW = 3
const WORN = 0.85 // opravuje se, co má méně zdraví

// rezerva může jít do minusu, proto se ptá jen na suroviny, které cena opravdu má
const covers = (p: Purse, c: Cost): boolean => RESOURCES.every((r) => !c[r] || p[r] >= c[r])
const take = (p: Purse, c: Cost): void => RESOURCES.forEach((r) => (p[r] -= c[r] ?? 0))

/** Postaví, na co má, a dá cvičit. Na důležitější věc, na kterou ještě nemá, si šetří. */
export function spend(v: View, plan: readonly Wish[], threatened: boolean): void {
  const { wood, food, gold, stone } = v.player
  const purse: Purse = { wood, food, gold, stone }
  const fighters = v.army.length + queued(v, (k) => FIGHTERS.includes(k))
  const room = v.profile.army - fighters
  if (threatened) trainFighters(v, purse, room)
  for (const w of plan) {
    const { cost } = BUILDINGS[w.kind]
    if (covers(purse, cost)) {
      const at = w.site()
      if (at) {
        const ids = crew(v, at, w.crew).map((e) => e.id)
        if (ids.length) v.send({ type: 'build', player: v.me, ids, kind: w.kind, gx: at.x, gy: at.y })
      } else continue // není kde, nemá smysl šetřit
    }
    take(purse, cost)
  }
  const n = workerCount(v)
  const start = armyAt(v)
  const enough = Math.max(0, n - start) * v.profile.armyShare
  if (n >= start && fighters < enough) trainFighters(v, purse, Math.min(1, room))
  trainWorkers(v, purse)
  if (n >= start) trainFighters(v, purse, room)
}

/** Nejbližší vesničané, kteří nestaví a nebojují. */
function crew(v: View, at: { x: number; y: number }, n: number): Entity[] {
  const free = v.workers.filter((w) => w.task !== 'build' && w.target === null)
  return free.sort((a, b) => dist(a, at) - dist(b, at) || a.id - b.id).slice(0, Math.max(1, Math.min(n, Math.floor(free.length / 3))))
}

function order(v: View, purse: Purse, b: Entity, kind: UnitKind): boolean {
  if (popUsed(v.state, v.me) >= popCap(v.state, v.me)) return false
  const { cost } = UNITS[kind]
  const ok = covers(purse, cost)
  take(purse, cost) // i když na něj nemá, ať to neutratí za něco míň důležitého
  if (ok) v.send({ type: 'train', buildingId: b.id, unit: kind })
  return ok
}

function trainWorkers(v: View, purse: Purse): void {
  const goal = workerGoal(v)
  for (const b of v.centers) {
    const [kind] = trainable(v, b, WORKERS)
    while (kind && b.queue.length < v.profile.queue && workerCount(v) < goal) if (!order(v, purse, b, kind)) return
  }
}

function trainFighters(v: View, purse: Purse, limit: number): void {
  for (let depth = 0; depth < v.profile.queue; depth++) {
    for (const b of v.built) {
      if (limit <= 0) return
      if (b.queue.length !== depth) continue
      const kind = fighterOf(v, b)
      if (!kind) continue
      if (!order(v, purse, b, kind)) return
      limit--
    }
  }
}

/** Pošle lidi na opuštěná staveniště a na poškozené budovy. */
export function tendBuildings(v: View): void {
  for (const s of v.sites) {
    if (v.workers.some((w) => w.site === s.id) || unsafe(v, s)) continue
    const [w] = crew(v, s, 1)
    if (w) v.send({ type: 'assist', ids: [w.id], buildingId: s.id })
  }
  const worn = v.built.find((b) => needsWork(b) && b.hp < b.maxHp * WORN && !unsafe(v, b))
  if (!worn || v.workers.some((w) => w.site === worn.id)) return
  const { cost } = defOf(worn.kind)
  if (RESOURCES.some((r) => v.player[r] < (cost[r] ?? 0) * 0.3)) return
  const ids = crew(v, worn, REPAIR_CREW).map((w) => w.id)
  if (ids.length) v.send({ type: 'assist', ids, buildingId: worn.id })
}

