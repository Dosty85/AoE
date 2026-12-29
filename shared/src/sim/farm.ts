import { MapTile, tileAt } from '../types'
import { Source } from '../data/effects'
import { payCost } from './purse'
import { Entity, GameState, GatherTarget, entityById, footprintDist } from './state'
import { isExplored, secretlyGrown } from './sight'
import { buildingDef, economyOf } from './stats'
import { afloat } from './water'
import { natureOf } from './wildlife'

export const FARM_RANGE = 0.1 // sedlák stojí přímo na poli
const SHIP_LOAD = 15 // kolik uveze rybářská loď
export const NEXT_FARM = 12 // jak daleko půjde na jiné volné pole

export const isFarm = (e: Entity): boolean => e.kind === 'farm'

/** Co se dá na dlaždici těžit: surovina, nebo vlastní hotové pole. Na neprozkoumané nic, ať se neprozradí. */
export function gatherAt(state: GameState, owner: number, gx: number, gy: number): GatherTarget | null {
  const tile = tileAt(state.map, gx, gy)
  if (tile && (!isExplored(state, owner, gx, gy) || secretlyGrown(state, owner, gx, gy))) return null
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

export const preyOf = (state: GameState, tgt: GatherTarget): Entity | undefined =>
  tgt.animal === undefined ? undefined : entityById(state, tgt.animal)

/** Kolik vesničan při téhle práci unese. */
export function loadOf(state: GameState, e: Entity): number {
  if (afloat(e.kind)) return SHIP_LOAD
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

/** Leží na dlaždici hejno ryb? */
export const isFish = (t: MapTile | undefined): boolean => t?.resource === 'food' && t.terrain === 'water'

/** Podle čeho se počítá rychlost práce. */
export function sourceOf(state: GameState, e: Entity, tgt: GatherTarget): Source {
  if (tgt.farm !== undefined) return 'farm'
  if (tgt.kind !== 'food') return tgt.kind
  const prey = preyOf(state, tgt)
  if (prey) return natureOf(prey) === 'tame' ? 'sheep' : 'hunt'
  if (!isFish(tileAt(state.map, tgt.gx, tgt.gy))) return 'berries'
  return afloat(e.kind) ? 'shipFish' : 'shoreFish'
}

