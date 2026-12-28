import { Cost } from '@shared/constants'
import { BuildingKind, GameState } from '@shared/sim/state'
import { buildingDef } from '@shared/sim/stats'
import { Command, canAfford, siteFree } from '@shared/sim/step'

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
    if (!kind || !siteFree(state, me, kind, gx, gy)) return null
    if (!keep || !canAfford(state.players[me], twice(buildingDef(state.players[me], kind).cost))) this.cancel()
    return { type: 'build', ids: builders, player: me, kind, gx, gy }
  }
}
