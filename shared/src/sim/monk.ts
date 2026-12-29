import { Entity, GameState, clearOrders, defOf, entityById, isAnimal, isUnit } from './state'
import { UNITS, UnitKind } from '../data/units'
import { allied, hostile } from './diplomacy'
import { leaveBand } from './nature/band'
import { letOut } from './garrison'
import { isFree } from './plan'
import { refresh } from './research'
import { roll } from './rng'
import { countFall } from './score'
import { dist } from './shots'
import { canSee, lostSight } from './sight'
import { spotFinder } from './spots'
import { isDown, isLured, isWild } from './wild'

const HEAL_RANGE = 4
const HEAL_RATE = 3 // zdraví za sekundu
const SCAN_EVERY = 10 // kroků mezi rozhlédnutími po zraněných
const REPATH = 0.5
// přetahování: po čtyřech sekundách každou další sekundu čtvrtinová šance, po deseti jistota
const CHANT_MIN = 4
const CHANT_MAX = 10
const CHANCE = 0.25
const RECHARGE = 60

export const isMonk = (e: Entity): boolean => defOf(e.kind).classes.includes('monk')

const wounded = (e: Entity): boolean => isUnit(e.kind) && UNITS[e.kind].healable && e.hp > 0 && e.hp < e.maxHp

/** Dá se cizí jednotka přetáhnout? Budovy, stroje, zvířata, příšery, neutrálové, jiní mniši, loď s nákladem a kdo jde za krysařem ne. Golem se jen zastaví. */
export function convertible(e: Entity): boolean {
  const { classes } = defOf(e.kind)
  return isUnit(e.kind) && !isAnimal(e.kind) && !isWild(e.kind) && !e.neutral && !e.hero && !isLured(e) && !(classes.includes('ship') && e.garrison.length) && !classes.includes('siege') && !classes.includes('heavySiege') && !classes.includes('monk')
}

/** Komu mnich na rozkaz pomůže nebo ublíží. Léčí i spojence. S relikvií v rukou nic z toho neumí. */
export const monkTarget = (state: GameState, e: Entity, o: Entity): boolean =>
  o !== e && !e.relics && (allied(state, e.owner, o.owner) ? wounded(o) : hostile(state, e.owner, o.owner) && convertible(o))

function convert(state: GameState, monk: Entity, victim: Entity): void {
  monk.atkCd = RECHARGE
  const { stunSeconds } = UNITS[victim.kind as UnitKind]
  if (stunSeconds) {
    victim.stun = stunSeconds
    victim.path = []
    return
  }
  letOut(state, victim)
  countFall(state, victim, monk.owner)
  clearOrders(victim)
  delete victim.ambush
  if (victim.raider) leaveBand(state, victim)
  Object.assign(victim, { owner: monk.owner, plan: [], duty: null, stance: 'aggressive', formation: 'none' })
  refresh(state, victim)
}

function chant(state: GameState, e: Entity, foe: Entity, dt: number): void {
  if (e.atkCd > 0) return // ještě nenabral síly
  const before = Math.floor(e.chant + 1e-6)
  e.chant += dt
  const now = Math.floor(e.chant + 1e-6)
  if (now === before || now < CHANT_MIN) return
  if (now < CHANT_MAX && roll(state) >= CHANCE) return
  convert(state, e, foe)
  clearOrders(e)
  e.chant = 0
}

/** Nejbližší zraněný na dosah. */
function patient(state: GameState, e: Entity): Entity | null {
  let best: Entity | null = null
  let bd = HEAL_RANGE
  for (const o of state.entities) {
    if (o === e || !allied(state, e.owner, o.owner) || !wounded(o)) continue
    const d = dist(o, e)
    if (d > bd || (best && d === bd)) continue
    bd = d
    best = o
  }
  return best
}

export function monkSystem(state: GameState, dt: number): void {
  for (const e of state.entities) {
    if (!isMonk(e) || e.relics || isDown(e)) continue
    if (e.target === null) {
      if (isFree(e) && !e.plan.length && (state.tick + e.id) % SCAN_EVERY === 0) Object.assign(e, { target: patient(state, e)?.id ?? null, seenAt: state.tick })
      continue
    }
    const o = entityById(state, e.target)
    if (!o || o.hp <= 0 || !monkTarget(state, e, o) || lostSight(state, e, o)) {
      clearOrders(e)
      e.chant = 0
      continue
    }
    const heals = allied(state, e.owner, o.owner)
    const range = heals ? HEAL_RANGE : UNITS[e.kind as UnitKind].reach!
    if (dist(e, o) <= range && canSee(state, e.owner, o)) {
      e.path = []
      if (heals) o.hp = Math.min(o.maxHp, o.hp + HEAL_RATE * dt)
      else chant(state, e, o, dt)
      continue
    }
    e.chant = 0
    if (e.pathCd > 0) continue
    e.pathCd = REPATH
    const path = spotFinder(state, e)({ x: o.x, y: o.y, radius: 0 }, range - 0.5)
    if (path) e.path = path
    else clearOrders(e)
  }
}
