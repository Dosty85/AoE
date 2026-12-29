import { ClassTag } from '../data/defs'
import { doorOf, exitOf } from './exits'
import { brings, storeRelic } from './relics'
import { spotFinder } from './spots'
import { Entity, GameState, Vec, clearOrders, defOf, entityById, footprintDist, isAnimal, isUnit } from './state'
import { defFor } from './stats'
import { fetchCrew } from './transport'
import { afloat, onShore } from './water'
import { isDown } from './wild'

// Schované jednotky nejsou v `state.entities`, takže je nic nezasáhne. Drží je budova nebo vůz v `garrison`.

export const ENTER_RANGE = 1.5
const QUEUE = 4 // jak daleko od lodi se ještě čeká na místo u ní
const RETRY = 0.5 // s, jak často hledá cestu k vozu, který mezitím odjel
const MOUNTED: readonly ClassTag[] = ['cavalry', 'camel', 'mountedArcher']

/** Smí jednotka tohohle druhu dovnitř? Stroje a mnich s relikvií jen na loď, do vozu jen pěší, loď jen do přístavu a prázdná. */
export function canHide(e: Entity, host: Entity): boolean {
  if (e === host || !isUnit(e.kind) || isAnimal(e.kind) || !defOf(host.kind).garrison) return false
  const { classes } = defOf(e.kind)
  if (afloat(e.kind)) return onShore(host.kind) && !e.garrison.length
  if (afloat(host.kind)) return !e.garrison.length
  if (e.relics) return false
  if (classes.includes('siege') || classes.includes('heavySiege')) return false
  return !isUnit(host.kind) || !classes.some((c) => MOUNTED.includes(c))
}

/** Kolik lidí se ještě vejde dovnitř. Na loď v chapadlech nikdo. */
export const roomIn = (state: GameState, host: Entity): number =>
  host.hp > 0 && host.buildLeft <= 0 && host.heldBy === null ? defFor(state, host).garrison - host.garrison.length : 0

const hasRoom = (state: GameState, host: Entity): boolean => roomIn(state, host) > 0

/** Má jednotka v budově co dělat? Mnich do kláštera jen odevzdá relikvii. */
const welcome = (state: GameState, e: Entity, host: Entity): boolean => brings(e, host) || (canHide(e, host) && hasRoom(state, host))

/** Pošle jednotky dovnitř. Komu se dovnitř nesmí, ten zůstane při svém. */
export function startHiding(state: GameState, units: Entity[], host: Entity): void {
  const crew = units.filter((e) => e.owner === host.owner && welcome(state, e, host))
  for (const e of crew) {
    clearOrders(e)
    Object.assign(e, { task: 'garrison', site: host.id })
  }
  if (crew.length && afloat(host.kind)) fetchCrew(state, host, crew[0])
}

export function garrisonSystem(state: GameState): void {
  const inside = new Set<Entity>()
  for (const e of state.entities) {
    if (e.task !== 'garrison' || e.target !== null || e.heldBy !== null || isDown(e)) continue
    const host = entityById(state, e.site!)
    // cestou se mohlo změnit, čí je, kdo v něm sedí a jestli sám není uvnitř
    if (!host || inside.has(host) || host.owner !== e.owner || (host.heldBy === null && !welcome(state, e, host))) {
      clearOrders(e)
    } else if (host.heldBy !== null) {
      continue // až ji chobotnice pustí, nastoupí
    } else if (footprintDist(host, e.x, e.y) <= ENTER_RANGE) {
      clearOrders(e)
      if (brings(e, host)) {
        storeRelic(state, e, host)
        continue
      }
      host.garrison.push(e)
      inside.add(e)
    } else if (!e.path.length && e.pathCd <= 0) {
      const find = spotFinder(state, e)
      const goal = { x: Math.round(host.x), y: Math.round(host.y), radius: host.radius }
      // na břehu u lodi je málo místa, kdo se nevejde, počká kousek dál
      const path = find(goal, ENTER_RANGE) ?? (afloat(host.kind) ? find(goal, ENTER_RANGE + QUEUE) : null)
      if (path) Object.assign(e, { path, pathCd: RETRY })
      else if (host.path.length) e.pathCd = RETRY // loď pro ně teprve jede
      else clearOrders(e)
    }
  }
  if (inside.size) state.entities = state.entities.filter((e) => !inside.has(e))
}

/** Vrátí jednotku mezi ostatní tak, aby seznam zůstal seřazený podle id. */
function putBack(state: GameState, e: Entity): void {
  let i = state.entities.length
  while (i > 0 && state.entities[i - 1].id > e.id) i--
  // nové pole, ať se nerozbije průchod, který zrovna běží
  state.entities = [...state.entities.slice(0, i), e, ...state.entities.slice(i)]
}

/** Vypustí ven danou jednotku, nebo všechny. Z lodi jen na břeh hned vedle, na moři zůstanou. */
export function letOut(state: GameState, host: Entity, who: Entity[] = host.garrison, to?: Vec): void {
  if (afloat(host.kind) && !doorOf(state, host)) return
  const out = [...who]
  host.garrison = host.garrison.filter((e) => !out.includes(e))
  for (const e of out) {
    Object.assign(e, exitOf(state, host, to, afloat(e.kind)))
    putBack(state, e)
  }
}
