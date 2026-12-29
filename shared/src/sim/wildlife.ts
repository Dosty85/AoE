import { ANIMALS, AnimalKind, Nature } from '../data/animals'
import { ARRIVE, HERD } from '../data/nature'
import { retreat } from './combat'
import { edgeNear, wayTo } from './nature/places'
import { findPath } from './pathfinding'
import { dist } from './shots'
import { canSee } from './sight'
import { Entity, GameState, clearOrders, entityById, isAnimal, isUnit } from './state'
import { groundFor } from './water'
import { beastSpares } from './wild'

// Příroda: ovce se přidá k tomu, kdo ji najde, srna utíká, kanec se brání a vlci loví ve smečce.

const LOOK = 10 // kroků mezi rozhlédnutími, každé zvíře jindy
const FIND = 5 // na jakou dálku si ovce všimne člověka
const YARD = 9 // co se pase u Town Center, patří k němu
const HEEL = 2 // jak blízko za ním chodí
const HOME = 6 // u Town Center zůstane stát
const SCARE = 3.5 // z jaké blízkosti srna uteče před vojákem
export const RUN = 5 // jak daleko odběhne
const FURY = 9 // na jakou dálku kanec pronásleduje
const PROWL = 5 // z jaké blízkosti vlk zaútočí
const PACK = 5 // odkud se přidá zbytek smečky

export const natureOf = (e: Entity): Nature => ANIMALS[e.kind as AnimalKind].nature

/** Mrtvé zvíře, ze kterého se dá ještě brát maso. */
export const isCarcass = (e: Entity): boolean => e.hp <= 0 && e.food > 0 && isAnimal(e.kind)

/** Zabité zvíře zůstane ležet a nepatří nikomu. */
export function layDown(e: Entity): void {
  clearOrders(e)
  Object.assign(e, { owner: -1, hp: 0, plan: [] })
}

/** Nejbližší člověk nebo loď v dohledu. */
function nearest(state: GameState, e: Entity, range: number, fits: (o: Entity) => boolean = () => true): Entity | null {
  let best: Entity | null = null
  let bd = range
  for (const o of state.entities) {
    if (o.owner < 0 || Math.abs(o.x - e.x) > bd || o.hp <= 0 || !isUnit(o.kind) || isAnimal(o.kind) || !fits(o)) continue
    const d = dist(e, o)
    if (d < bd) {
      bd = d
      best = o
    }
  }
  return best
}

function flee(state: GameState, e: Entity, from: Entity): void {
  // kdo má cestu, uteče i z ní a naplno
  if (e.route ? e.pathCd > 0 : e.path.length) return
  e.path = retreat(state, e, from, RUN)
  if (e.route) Object.assign(e, { pathCd: HERD.startle, pace: 0 })
}

const chase = (e: Entity, foe: Entity, home: boolean): void =>
  void Object.assign(e, { target: foe.id, home: home ? { x: e.x, y: e.y } : null, aim: null, path: [], pathCd: 0 })

/** Zasažené zvíře. */
export function provoke(state: GameState, e: Entity, by: Entity): void {
  if (e.hp <= 0) return
  const nature = natureOf(e)
  if (nature === 'shy') flee(state, e, by)
  if (nature === 'fierce' && e.target === null) chase(e, by, false)
  if (nature === 'hunter') rally(state, e, by)
}

/** Celá smečka se pustí do jednoho. */
function rally(state: GameState, e: Entity, foe: Entity): void {
  for (const o of state.entities) if (o.kind === e.kind && o.hp > 0 && o.target === null && o.pathCd <= 0 && dist(o, e) <= PACK) chase(o, foe, true)
}

/** Zvíře z události jde svou cestou, po boji nebo útěku pokračuje. Kam se dojít nedá, to vynechá. True = stádo došlo a mizí. */
function travel(state: GameState, e: Entity): boolean {
  if (e.target !== null || e.pathCd > 0) return false
  const shy = natureOf(e) === 'shy'
  // nečeká se na konec cesty, stádo se na jednu dlaždici nevejde a tlačilo by se před ní
  if (dist(e, e.route![0]) <= ARRIVE) {
    e.route!.shift()
    e.path = []
    if (!e.route!.length) {
      delete e.route
      return shy
    }
  }
  if (e.path.length) return false
  const next = e.route![0]
  // srny projdou i kolem základny, když to jinak nejde, vlci tam bod radši vynechají
  const path = wayTo(state, e, next, e.shun) ?? (shy ? wayTo(state, e, next, undefined, 0) : null)
  if (path) {
    Object.assign(e, { path, pace: shy ? HERD.pace : 0 })
    return false
  }
  // zastavěný cíl stáda: místo něj kus vedle u téhož kraje
  const other = shy && e.route!.length === 1 ? edgeNear(state, e, next) : null
  if (other) e.route = [other]
  else e.route!.shift()
  if (!e.route!.length) delete e.route
  return false
}

function herd(state: GameState, e: Entity): void {
  if (e.led) return // jde za krysařem nebo od něj zpátky
  const near = nearest(state, e, FIND, (o) => canSee(state, o.owner, e))
  if (near && near.owner !== e.owner) {
    // cizí ovci si odvede jen ten, kdo u ní majitele nepotká
    const kept = e.owner >= 0 && state.entities.some((o) => o.owner === e.owner && o.hp > 0 && !isAnimal(o.kind) && dist(o, e) <= FIND + o.radius)
    if (!kept) {
      clearOrders(e)
      Object.assign(e, { owner: near.owner, task: 'follow', site: near.id, plan: [] })
    }
  }
  if (e.owner < 0) {
    const hall = state.entities.find((b) => b.kind === 'townCenter' && b.buildLeft <= 0 && b.hp > 0 && dist(b, e) <= YARD)
    if (hall) e.owner = hall.owner
  }
  if (e.task !== 'follow') return
  const lead = entityById(state, e.site!)
  const home = state.entities.some((b) => b.owner === e.owner && b.kind === 'townCenter' && dist(b, e) <= HOME)
  if (!lead || lead.owner !== e.owner || home) return clearOrders(e)
  if (dist(lead, e) > HEEL) e.path = findPath(groundFor(state.map, e), e.x, e.y, lead.x, lead.y).slice(0, -1)
  else e.path = []
}

export function wildlifeSystem(state: GameState, dt: number): void {
  let rotten = false
  const gone = new Set<Entity>()
  for (const e of state.entities) {
    if (!isAnimal(e.kind)) continue
    if (e.hp <= 0) {
      e.food -= ANIMALS[e.kind].rot * dt
      rotten ||= e.food <= 0
      continue
    }
    if ((state.tick + e.id) % LOOK) continue
    switch (ANIMALS[e.kind].nature) {
      case 'tame':
        herd(state, e)
        break
      case 'shy': {
        const threat = nearest(state, e, SCARE, (o) => o.kind !== 'villager')
        if (threat) flee(state, e, threat)
        break
      }
      case 'fierce': {
        const foe = e.target === null ? undefined : entityById(state, e.target)
        if (e.target !== null && (!foe || dist(e, foe) > FURY)) clearOrders(e)
        break
      }
      case 'hunter': {
        const prey = e.target === null && e.pathCd <= 0 ? nearest(state, e, PROWL, (o) => !beastSpares(e, o)) : null
        if (prey) rally(state, e, prey)
      }
    }
    if (e.route && travel(state, e)) gone.add(e)
  }
  if (gone.size) state.entities = state.entities.filter((e) => !gone.has(e))
  if (rotten) state.entities = state.entities.filter((e) => e.hp > 0 || !isAnimal(e.kind) || e.food > 0)
}
