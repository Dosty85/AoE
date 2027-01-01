import { SIM_HZ } from '../../constants'
import { arenaRing } from '../../data/maps'
import { WILDFIRE } from '../../data/nature'
import { emptyTile, tileAt } from '../../types'
import type { NatureEvent, Place, Rule } from '../nature'
import { dist } from '../shots'
import { forgetSurvey } from '../spots'
import { GameState, Vec, isAnimal, isUnit } from '../state'
import { staysPut } from '../wild'
import { harm } from './harm'
import { chance, pick } from './luck'

/** Kde les hořet nesmí: kolem Town Center a v prstenci Arény, jinak by se otevřela hradba. */
function shelters(state: GameState): (at: Vec) => boolean {
  const halls = state.entities.filter((e) => e.kind === 'townCenter')
  const ringed = state.nature!.mapType === 'arena' ? state.map.starts : []
  const edge = ringed.length ? arenaRing(state.map).to : 0
  return (at) => halls.some((h) => dist(h, at) <= WILDFIRE.hall) || ringed.some((s) => dist(s, at) <= edge)
}

/** Které stromy chytnou od blesku: zasažený a sousedi, kam se oheň rozšíří. Null = na dlaždici nic nechytne. */
export function wildfire(state: GameState, at: Vec): Place | null {
  if (tileAt(state.map, at.x, at.y)?.resource !== 'wood') return null
  const sheltered = shelters(state)
  const lit = state.nature!.events.flatMap((e) => (e.kind === 'fire' ? e.marks! : []))
  const seen = new Set<string>(lit.map(({ x, y }) => `${x} ${y}`))
  const edge: Vec[] = []
  const reach = (x: number, y: number): void => {
    const key = `${x} ${y}`
    if (seen.has(key)) return
    seen.add(key)
    if (tileAt(state.map, x, y)?.resource === 'wood' && !sheltered({ x, y })) edge.push({ x, y })
  }
  const most = WILDFIRE.least + Math.floor(chance(state) * (WILDFIRE.most - WILDFIRE.least + 1))
  const trees: Vec[] = []
  reach(at.x, at.y)
  while (edge.length && trees.length < most) {
    const tree = pick(state, edge)
    edge.splice(edge.indexOf(tree), 1)
    trees.push(tree)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) reach(tree.x + dx, tree.y + dy)
  }
  if (!trees.length) return null
  const radius = Math.max(...trees.map((t) => dist(t, at))) + WILDFIRE.reach
  return { at: { x: at.x, y: at.y }, radius, marks: trees.map(({ x, y }) => ({ x, y, at: state.tick })) }
}

/** Kdo stojí u hořícího stromu, popálí se. Po celých sekundách, ať komu strop škod život nechá, má 1 HP a ne zlomek. */
function tick(state: GameState, ev: NatureEvent): void {
  if ((state.tick - ev.on) % SIM_HZ) return
  for (const e of state.entities) {
    if (!isUnit(e.kind) || dist(e, ev.at) > ev.radius || isAnimal(e.kind) || staysPut(e)) continue
    if (ev.marks!.some((m) => dist(e, m) <= WILDFIRE.reach)) harm(state, ev, e, WILDFIRE.hurts)
  }
}

/** Dřevo je pryč a mezi stromy se dá projít. */
function end(state: GameState, ev: NatureEvent): void {
  for (const { x, y } of ev.marks!) {
    const t = tileAt(state.map, x, y)!
    if (t.resource === 'wood') emptyTile(t) // mezitím ho mohl někdo pokácet
  }
  forgetSurvey(state)
}

/** Sám nezačíná, stromy mu vybere blesk přes `wildfire`. `marks` jsou hořící stromy. */
export const fire: Rule = { place: () => null, tick, end }
