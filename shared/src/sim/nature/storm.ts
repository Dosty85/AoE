import { SIM_HZ } from '../../constants'
import { BLAZE, MARK_AHEAD, NATURE, RAINBOW, STORM } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { dist } from '../shots'
import { Entity, GameState, Vec, entityById, footprintDist, isAnimal, isUnit } from '../state'
import { staysPut } from '../wild'
import { startEvent } from './events'
import { mayHarm } from './fair'
import { wildfire } from './fire'
import { harm, isSacred, toss } from './harm'
import { chance, pick } from './luck'
import { tilesAround } from './places'

const BEAT = Math.floor((NATURE.storm.lasts * SIM_HZ) / STORM.strikes) // kroků mezi blesky

/** Nad budovou hráče, když žádnou nemá, tak nad jeho jednotkou. Bez cíle nad kýmkoli, a když nikdo není, tak nad středem mapy. */
function place(state: GameState, target: number | null): Place {
  const things = state.entities.filter((e) => (target === null ? e.owner >= 0 : e.owner === target))
  const homes = things.filter((e) => !isUnit(e.kind))
  const c = Math.floor(state.map.size / 2)
  const { x, y } = things.length ? pick(state, homes.length ? homes : things) : { x: c, y: c }
  return { at: { x: Math.round(x), y: Math.round(y) }, radius: STORM.radius }
}

/** Kam udeří příští blesk: zčásti do něčeho, co cíl v kruhu má, jinak kamkoli do kruhu. */
function aim(state: GameState, ev: NatureEvent): Vec {
  if (chance(state) < STORM.aimed) {
    const inside = (e: Entity): boolean => ev.targets.includes(e.owner) && !isAnimal(e.kind) && !isSacred(e) && dist(e, ev.at) <= ev.radius
    const things = state.entities.filter(inside)
    if (things.length) {
      const { x, y } = pick(state, things)
      return { x: Math.round(x), y: Math.round(y) }
    }
  }
  return pick(state, tilesAround(state, ev.at, ev.radius))
}

/** Budova začne hořet, nebo hoří déle. */
function ignite(state: GameState, ev: NatureEvent, b: Entity): void {
  const { burning } = state.nature!
  b.burnUntil = state.tick + BLAZE.lasts * SIM_HZ
  if (!burning.some(({ id }) => id === b.id)) burning.push({ id: b.id, ev })
}

/** Blesk zasáhne každého, kdo stojí v kruhu, z budov jen tu, do které uhodil. */
function fall(state: GameState, ev: NatureEvent, at: Vec): void {
  if (ev.show) return
  for (const e of state.entities) {
    const away = footprintDist(e, at.x, at.y)
    if (away > STORM.reach || e.hp <= 0 || isAnimal(e.kind) || staysPut(e) || isSacred(e)) continue
    const direct = away <= STORM.core
    if (!isUnit(e.kind)) {
      if (!direct) continue
      harm(state, ev, e, BLAZE.hit * e.maxHp, BLAZE.floor)
      ignite(state, ev, e)
    } else if (direct) harm(state, ev, e, STORM.hit)
    else {
      harm(state, ev, e, STORM.near)
      toss(state, e, at, STORM.toss)
    }
  }
  const trees = mayHarm(state) ? wildfire(state, at) : null
  // strop škod mají oheň a bouřka společný
  if (trees) startEvent(state, 'fire', ev.targets[0] ?? null, { ...trees, toll: ev.toll })
}

function tick(state: GameState, ev: NatureEvent): void {
  const marks = (ev.marks ??= [])
  if ((state.tick - ev.on) % BEAT === 0) marks.push({ ...aim(state, ev), at: state.tick + MARK_AHEAD * SIM_HZ })
  for (const m of marks) if (m.at === state.tick) fall(state, ev, m)
}

/** Po bouřce může přijít duha, v Rázu Drsné ne. */
function end(state: GameState): void {
  const { mood, events } = state.nature!
  if (mood === 'harsh' || events.some((e) => e.kind === 'rainbow')) return
  if (chance(state) < RAINBOW.after) startEvent(state, 'rainbow')
}

export const storm: Rule = { place, tick, end }

/** Zapálené budovy ztrácejí zdraví, dokud nedohoří nebo je někdo nezačne opravovat. */
export function smoulder(state: GameState, dt: number): void {
  const nature = state.nature!
  nature.burning = nature.burning.filter(({ id, ev }) => {
    const b = entityById(state, id)
    if (!b) return false
    if (b.burnUntil < state.tick) {
      b.burnUntil = 0 // ať z dohořelé budovy nejde poznat, že do ní kdy uhodilo
      return false
    }
    harm(state, ev, b, ((BLAZE.burn * b.maxHp) / BLAZE.lasts) * dt, BLAZE.floor)
    return true
  })
}
