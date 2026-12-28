import { BUILDING_COST, BUILDING_RADIUS, Cost } from '@shared/constants'
import { BuildingKind, GameState, isUnit } from '@shared/sim/state'
import { Command, canAfford, canPlace } from '@shared/sim/step'

/** Volné místo pro budovu. Kontroluje i entity: v multiplayeru klient nemá budovy zanesené v mapě. */
export function canBuildAt(state: GameState, kind: BuildingKind, gx: number, gy: number): boolean {
  const radius = BUILDING_RADIUS[kind]
  if (!canPlace(state.map, gx, gy, radius)) return false
  return !state.entities.some(
    (e) => !isUnit(e.kind) && Math.max(Math.abs(e.x - gx), Math.abs(e.y - gy)) <= e.radius + radius,
  )
}

const twice = (c: Cost): Cost => ({
  wood: 2 * (c.wood ?? 0),
  food: 2 * (c.food ?? 0),
  gold: 2 * (c.gold ?? 0),
  stone: 2 * (c.stone ?? 0),
})

/** Režim umisťování budovy. Vždy nejvýš jedna rozdělaná. */
export class Placement {
  kind: BuildingKind | null = null

  start(kind: BuildingKind): void {
    this.kind = kind
  }

  cancel(): void {
    this.kind = null
  }

  /** Potvrzení klikem. S `keep` (Shift) se pokračuje další stejnou budovou, pokud na ni zbude. */
  confirm(state: GameState, me: number, gx: number, gy: number, keep: boolean, builders: number[]): Command | null {
    const kind = this.kind
    if (!kind || !canBuildAt(state, kind, gx, gy)) return null
    if (!keep || !canAfford(state.players[me], twice(BUILDING_COST[kind]))) this.cancel()
    return { type: 'build', ids: builders, player: me, kind, gx, gy }
  }
}
