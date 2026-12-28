import { HELP_RANGE, LEASH, SHOT_SPEED, SIM_HZ, WORKER_LEASH } from '../constants'
import { Attack } from '../data/defs'
import { UNITS } from '../data/units'
import { Entity, GameState, Vec, defOf, entityById, footprintDist, isUnit, isWorker, setBuildingBlocked } from './state'
import { findPath } from './pathfinding'
import { onFreeTile, spotFinder } from './spots'

const SCAN_EVERY = 4 // kroků mezi rozhlédnutími nečinné jednotky
const REACH_SLACK = 0.1 // o kolik smí soused jednotku odstrčit, než musí znovu dojít
const WAIT_RANGE = 3 // o kolik dál čeká, kdo se k cíli nevejde
const REPATH = 0.4 // s, nejkratší čas mezi hledáním cesty za pohyblivým cílem
const WAIT = 1 // s, za jak dlouho zkusí volné místo znovu, kdo se nevešel
const GIVE_UP = 2 // s, na jak dlouho nechá být cíl, který vzdal

const dist = (a: Vec, b: Vec): number => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)

/** Kolik zdraví ubere jeden úder. Aspoň jedno ubere vždy. */
export function damageTo(target: Entity, { damage, type, bonus }: Attack): number {
  const { armour, classes } = defOf(target.kind)
  const extra = classes.reduce((sum, c) => sum + (bonus?.[c] ?? 0), 0)
  return Math.max(1, Math.max(0, damage - armour[type]) + extra)
}

/** Dosáhne jednotka na cíl z místa, kde stojí? */
export const inReach = (e: Entity, target: Entity): boolean =>
  footprintDist(target, e.x, e.y) <= (defOf(e.kind).attack?.range ?? 0) + REACH_SLACK

/** Nejbližší nepřítel v dohledu. Jednotky mají přednost před budovami. */
function enemyInSight(state: GameState, e: Entity, sight: number): Entity | null {
  let best: Entity | null = null
  let bd = Infinity
  for (const o of state.entities) {
    // většina je daleko, tu vyřadí jedno odečtení
    if (Math.abs(o.x - e.x) > sight + o.radius || o.owner === e.owner || o.owner < 0 || o.hp <= 0) continue
    const unit = isUnit(o.kind)
    const d = footprintDist(o, e.x, e.y)
    if (d >= sight) continue
    const score = unit ? d : d + sight
    if (score < bd) {
      bd = score
      best = o
    }
  }
  return best
}

/** Pustí se do cíle sám od sebe. Úkol mu zůstane, vrátí se k němu po boji. */
function engage(e: Entity, foe: Entity): void {
  Object.assign(e, { target: foe.id, home: { x: e.x, y: e.y }, aim: null, path: [], pathCd: 0 })
}

function endFight(e: Entity): void {
  Object.assign(e, { target: null, home: null, aim: null, path: [] })
}

/** Nechá cíl být a jde zpátky, odkud vyběhl. */
function giveUp(state: GameState, e: Entity): void {
  const { home } = e
  endFight(e)
  e.pathCd = GIVE_UP
  if (home && e.task === 'idle') e.path = findPath(state.map, e.x, e.y, home.x, home.y)
}

const idle = (e: Entity): boolean => e.task === 'idle' && e.target === null && !e.path.length
const aggressive = (e: Entity): boolean => isUnit(e.kind) && UNITS[e.kind].aggressive

/** Napadená jednotka se brání a nečinní vojáci poblíž jí pomůžou. */
function alarm(state: GameState, victim: Entity, foe: Entity): void {
  for (const o of state.entities) {
    if (o.owner !== victim.owner || !aggressive(o) || !idle(o) || o.pathCd > 0) continue
    if (o === victim || dist(o, victim) <= HELP_RANGE) engage(o, foe)
  }
  if (!isUnit(victim.kind) || victim.hp <= 0 || !defOf(victim.kind).attack) return
  if (isWorker(victim) && !isUnit(foe.kind)) return // na věže se s motykou nechodí
  const now = victim.target === null ? undefined : entityById(state, victim.target)
  // od budovy, kterou si vybral sám, se obrátí proti jednotce
  if (now && !(victim.home && !isUnit(now.kind) && isUnit(foe.kind))) return
  const ordered = victim.task === 'idle' && victim.path.length > 0 && !now // přesun na rozkaz hráče
  if (!ordered && victim.pathCd <= 0) engage(victim, foe)
}

function hurt(state: GameState, target: Entity, damage: number, by: Entity | undefined): void {
  target.hp -= damage
  if (by) alarm(state, target, by)
}

function strike(state: GameState, e: Entity, target: Entity, attack: Attack): void {
  e.atkCd = attack.reload
  const damage = damageTo(target, attack)
  if (!attack.shot) return hurt(state, target, damage, e)
  const flight = Math.max(1, Math.round((dist(e, target) / SHOT_SPEED) * SIM_HZ))
  state.shots.push({
    id: state.nextId++,
    kind: attack.shot,
    from: { x: e.x, y: e.y },
    to: { x: target.x, y: target.y },
    target: target.id,
    start: state.tick,
    land: state.tick + flight,
    damage,
    by: e.id,
  })
}

function landShots(state: GameState): void {
  if (!state.shots.length) return
  for (const s of state.shots) {
    const target = s.land <= state.tick ? entityById(state, s.target) : undefined
    if (target) hurt(state, target, s.damage, entityById(state, s.by))
  }
  state.shots = state.shots.filter((s) => s.land > state.tick)
}

function buildingFight(state: GameState, b: Entity, attack: Attack): void {
  if (b.buildLeft > 0 || b.atkCd > 0) return
  let foe = b.target === null ? undefined : entityById(state, b.target)
  if (!foe || foe.hp <= 0 || footprintDist(b, foe.x, foe.y) > attack.range) {
    foe = nearestAround(state, b, attack.range)
    b.target = foe?.id ?? null
  }
  if (foe) strike(state, b, foe, attack)
}

/** Nejbližší nepřátelská jednotka od půdorysu budovy. */
function nearestAround(state: GameState, b: Entity, range: number): Entity | undefined {
  let best: Entity | undefined
  let bd = range
  for (const o of state.entities) {
    if (Math.abs(o.x - b.x) > range + b.radius || o.owner === b.owner || o.owner < 0 || o.hp <= 0 || !isUnit(o.kind)) continue
    const d = footprintDist(b, o.x, o.y)
    if (d <= bd) {
      bd = d
      best = o
    }
  }
  return best
}

function unitFight(state: GameState, e: Entity, attack: Attack, sight: number): void {
  let foe = e.target === null ? undefined : entityById(state, e.target)
  if (e.target !== null && (!foe || foe.hp <= 0)) {
    endFight(e)
    foe = undefined
  }
  if (!foe) {
    const looks = e.task === 'attackMove' || (aggressive(e) && idle(e))
    if (!looks || e.pathCd > 0 || (state.tick + e.id) % SCAN_EVERY) return
    foe = enemyInSight(state, e, sight) ?? undefined
    if (!foe) return
    engage(e, foe)
  }
  if (e.home && dist(e, e.home) > (isWorker(e) ? WORKER_LEASH : LEASH)) return giveUp(state, e)

  // k budově dojde až na své místo, ať se vojáci rozestoupí kolem; jednotku bije, jak na ni dosáhne
  if (inReach(e, foe) && onFreeTile(state, e) && (!e.path.length || isUnit(foe.kind))) {
    e.path = []
    if (e.atkCd <= 0) strike(state, e, foe, attack)
    return
  }
  const moved = !e.aim || dist(e.aim, foe) > 0.75
  if (e.pathCd > 0 || (e.path.length && !moved)) return
  const find = spotFinder(state, e)
  const close = find(foe, attack.range)
  const path = close ?? find(foe, attack.range + WAIT_RANGE)
  if (!path) {
    giveUp(state, e) // cíl je odříznutý
    return
  }
  e.aim = { x: foe.x, y: foe.y }
  e.path = path
  e.pathCd = close ? REPATH : WAIT
}

export function combatSystem(state: GameState, dt: number): void {
  landShots(state)
  for (const e of state.entities) {
    if (e.atkCd > 0) e.atkCd -= dt
    if (e.pathCd > 0) e.pathCd -= dt
    const { attack, sight } = defOf(e.kind)
    if (!attack) continue
    if (isUnit(e.kind)) unitFight(state, e, attack, sight)
    else buildingFight(state, e, attack)
  }
}

/** Útok za pochodu: po boji pokračuje k cíli, na místě skončí. */
export function attackMoveSystem(state: GameState): void {
  for (const e of state.entities) {
    if (e.task !== 'attackMove' || e.target !== null || e.path.length) continue
    const path = e.dest && dist(e, e.dest) > 1 ? findPath(state.map, e.x, e.y, e.dest.x, e.dest.y) : []
    if (path.length) e.path = path
    else Object.assign(e, { task: 'idle', dest: null })
  }
}

/** Odstraní entity s hp<=0, uvolní dlaždice po budovách. */
export function removeDead(state: GameState): void {
  if (!state.entities.some((e) => e.hp <= 0)) return
  for (const e of state.entities) {
    if (e.hp <= 0 && !isUnit(e.kind)) setBuildingBlocked(state, e, false)
  }
  state.entities = state.entities.filter((e) => e.hp > 0)
}
