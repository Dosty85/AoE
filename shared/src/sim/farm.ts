import { ResourceKind, tileAt } from '../types'
import { payCost } from './purse'
import { Entity, GameState, GatherTarget, entityById, footprintDist } from './state'
import { isExplored } from './sight'
import { buildingDef, economyOf } from './stats'

export const FARM_RANGE = 0.1 // sedlák stojí přímo na poli
const NEXT_FARM = 12 // jak daleko půjde na jiné volné pole

export const isFarm = (e: Entity): boolean => e.kind === 'farm'

/** Co se dá na dlaždici těžit: surovina, nebo vlastní hotové pole. Na neprozkoumané nic, ať se neprozradí. */
export function gatherAt(state: GameState, owner: number, gx: number, gy: number): GatherTarget | null {
  const tile = tileAt(state.map, gx, gy)
  if (tile && !isExplored(state, owner, gx, gy)) return null
  if (tile?.resource && tile.amount > 0) return { gx, gy, kind: tile.resource }
  if (!tile?.farm) return null
  const farm = state.entities.find((e) => isFarm(e) && e.owner === owner && e.buildLeft <= 0 && footprintDist(e, gx, gy) === 0)
  return farm ? fieldTarget(farm) : null
}

export const fieldTarget = (farm: Entity): GatherTarget => ({ gx: farm.x, gy: farm.y, kind: 'food', farm: farm.id })

/** Volná pole od nejbližšího k tomu, které hráč vybral. Na každém pracuje jeden. */
export function freeFarms(state: GameState, e: Entity, want: GatherTarget): Entity[] {
  const taken = new Set(state.entities.filter((o) => o !== e && o.task === 'gather').map((o) => o.gather?.farm))
  const away = (f: Entity): number => (f.x - want.gx) ** 2 + (f.y - want.gy) ** 2
  return state.entities
    .filter((f) => isFarm(f) && f.owner === e.owner && f.hp > 0 && f.buildLeft <= 0 && !taken.has(f.id) && away(f) <= NEXT_FARM ** 2)
    .sort((a, b) => away(a) - away(b) || a.id - b.id)
}

export const farmOf = (state: GameState, tgt: GatherTarget): Entity | undefined =>
  tgt.farm === undefined ? undefined : entityById(state, tgt.farm)

/** Kolik vesničan při téhle práci unese. */
export function loadOf(state: GameState, e: Entity): number {
  const eco = economyOf(state.players[e.owner])
  return e.gather?.farm === undefined ? eco.carry : eco.farmCarry
}

export const sow = (state: GameState, farm: Entity): void => {
  farm.food = economyOf(state.players[farm.owner]).farmFood
}

/** Je na poli co sklízet? Prázdné se samo oseje znovu, když je za co. */
export function ripe(state: GameState, farm: Entity): boolean {
  if (farm.food > 0) return true
  const p = state.players[farm.owner]
  if (!payCost(p, buildingDef(p, 'farm').cost)) return false
  sow(state, farm)
  return true
}

export const sourceOf = (tgt: GatherTarget): 'berries' | 'farm' | Exclude<ResourceKind, 'food'> =>
  tgt.farm !== undefined ? 'farm' : tgt.kind === 'food' ? 'berries' : tgt.kind

