import { PILGRIMS } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { dist } from '../shots'
import { Entity, GameState, Vec, isAnimal, isUnit } from '../state'
import { afloat } from '../water'
import { startEvent } from './events'
import { probe } from './places'
import { depart, isLonely, joinPlayer, lodgings, meetingSpot, settle, tellPrize, untilTaken, waiting } from './visitors'

/** Uprostřed pro všechny, na Ostrovech pro každého zvlášť. Kde by na někoho nezbylo, tam nepřijdou k nikomu. */
function place(state: GameState): Place | null {
  const { radius, isle, joins } = PILGRIMS
  if (state.nature!.mapType !== 'islands') {
    const at = meetingSpot(state)
    return at && { at, radius }
  }
  const { bases, homes, fits } = lodgings(state)
  // ostrov je malý, stačí, když se hned k někomu nepřidají
  const spots = bases.map((b, i) => homes[i] && probe(state, b, isle, (t) => fits(t, homes[i]) && isLonely(state, t, 2 * joins)))
  if (!spots.length || spots.some((at) => !at)) return null
  const [at, ...path] = spots as Vec[]
  return { at, radius, ...(path.length && { path }) }
}

/** `path` tu nejsou cesty, ale místa na ostatních ostrovech: každé je hned vlastní událost, ať ho každý vidí na mapě. */
function begin(state: GameState, ev: NatureEvent): void {
  const { path = [], radius } = ev
  delete ev.path
  settle(state, ev, 'villager', ev.at, PILGRIMS.count)
  for (const at of path) startEvent(state, 'pilgrims', null, { at, radius })
}

/** Přidají se k tomu, kdo je první do dosahu, ve stejném kroku k nejbližšímu. */
function tick(state: GameState, ev: NatureEvent): void {
  const men = waiting(state, ev)
  let first: Entity | null = null
  let least = Infinity
  for (const e of state.entities) {
    // vzdálenost jako první, blízko skoro nikdo není
    let d = Infinity
    for (const m of men) d = Math.min(d, dist(m, e))
    if (d > PILGRIMS.joins || d >= least) continue
    if (e.owner < 0 || e.hp <= 0 || !isUnit(e.kind) || isAnimal(e.kind) || afloat(e.kind) || state.players[e.owner].out) continue
    least = d
    first = e
  }
  if (first) {
    for (const e of men) joinPlayer(state, e, state.players[first.owner], 'villager')
    tellPrize(state, 'pilgrims', first.owner, ev.at)
  }
  untilTaken(state, ev)
}

export const pilgrims: Rule = { place, begin, tick, end: depart }
