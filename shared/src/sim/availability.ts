import { BUILDING_COST, Cost, TRAINS, UNIT_COST } from '../constants'
import { ResourceKind } from '../types'
import { BuildingKind, Entity, GameState, Player, UnitKind, isUnit, popCap, popUsed } from './state'

/** Proč akce teď nejde. Stejné pravidlo používá simulace i rozhraní, aby se nerozešly. */
export type Block =
  | { why: 'resources'; missing: Cost }
  | { why: 'population' }
  | { why: 'unfinished' }
  | { why: 'wrongBuilding' }

const KINDS: ResourceKind[] = ['wood', 'food', 'gold', 'stone']

function costBlock(p: Player, cost: Cost): Block | null {
  const missing: Cost = {}
  for (const k of KINDS) {
    const need = cost[k] ?? 0
    // hráč vidí zásobu zaokrouhlenou dolů, chybějící kus proto počítáme ze stejného čísla
    if (p[k] < need) missing[k] = need - Math.floor(p[k])
  }
  return Object.keys(missing).length ? { why: 'resources', missing } : null
}

export function trainBlock(state: GameState, building: Entity, unit: UnitKind): Block | null {
  if (isUnit(building.kind) || !TRAINS[building.kind].includes(unit)) return { why: 'wrongBuilding' }
  if (building.buildLeft > 0) return { why: 'unfinished' }
  const cost = costBlock(state.players[building.owner], UNIT_COST[unit])
  if (cost) return cost
  return popUsed(state, building.owner) >= popCap(state, building.owner) ? { why: 'population' } : null
}

export function buildBlock(state: GameState, player: number, kind: BuildingKind): Block | null {
  return costBlock(state.players[player], BUILDING_COST[kind])
}
