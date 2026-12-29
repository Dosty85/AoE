import { BUILD_RANGE, GATHER_RANGE } from '../constants'
import { ResourceKind } from '../types'
import { FARM_RANGE, farmOf, loadOf } from './farm'
import { inPlace } from './bombard'
import { siteById } from './legends/sites'
import { pulling } from './legends/sword'
import { inReach } from './stance'
import { Entity, GameState, entityById, footprintDist, isUnit } from './state'
import { isDown } from './wild'

/** Co jednotka právě dělá, podle toho se vybírá animace. */
export type Activity = 'idle' | 'walk' | 'chop' | 'mine' | 'forage' | 'fight' | 'pull'

const WORK: Record<ResourceKind, Activity> = { wood: 'chop', gold: 'mine', stone: 'mine', food: 'forage' }

/** Směr 0–7: 0 = dolů po obrazovce, dál po směru hodinových ručiček. */
export function facing(dx: number, dy: number): number {
  return (Math.round((Math.PI / 4 - Math.atan2(dx, dy)) / (Math.PI / 4)) + 8) % 8
}

function current(state: GameState, e: Entity): { act: Activity; to: { x: number; y: number } | null } {
  if (e.kind === 'kraken') return { act: e.target === null ? 'idle' : 'fight', to: null }
  if (isDown(e)) return { act: 'idle', to: null }
  if (e.path.length && e.heldBy === null) return { act: 'walk', to: e.path[0] }
  const foe = e.target === null ? undefined : entityById(state, e.target)
  if (foe && inReach(state, e, foe)) return { act: 'fight', to: foe }
  if (inPlace(state, e)) return { act: 'fight', to: e.dest }
  if (e.heldBy !== null) return { act: 'idle', to: null } // v chapadlech smí jen střílet
  const g = e.gather
  const farm = e.task === 'gather' && g ? farmOf(state, g) : undefined
  if (farm) return { act: farm.food > 0 && e.carry < loadOf(state, e) && footprintDist(farm, e.x, e.y) <= FARM_RANGE ? 'forage' : 'idle', to: null }
  if (e.task === 'gather' && g && e.carry < loadOf(state, e) && Math.hypot(e.x - g.gx, e.y - g.gy) <= GATHER_RANGE) {
    return { act: WORK[g.kind], to: { x: g.gx, y: g.gy } }
  }
  const site = e.task === 'build' && e.site !== null ? entityById(state, e.site) : undefined
  if (site && footprintDist(site, e.x, e.y) <= BUILD_RANGE) return { act: 'chop', to: site }
  const stone = e.task === 'visit' && e.site !== null ? siteById(state, e.site) : undefined
  if (stone && pulling(state, stone)?.by === e.id) return { act: 'pull', to: stone }
  return { act: 'idle', to: null }
}

export function activitySystem(state: GameState): void {
  for (const e of state.entities) {
    if (!isUnit(e.kind)) continue
    const { act, to } = current(state, e)
    e.act = act
    if (to && (to.x !== e.x || to.y !== e.y)) e.face = facing(to.x - e.x, to.y - e.y)
    else if (act === 'idle' && e.front !== null) e.face = e.front
  }
}
