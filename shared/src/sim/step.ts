import type { TechId } from '../data/techs'
import { BuildingKind, GameState, UnitKind, checkVictory } from './state'
import { buildSystem } from './build'
import { gatherSystem, trainSystem } from './economy'
import { activitySystem } from './activity'
import { attackMoveSystem, combatSystem, removeDead } from './combat'
import { moveSystem } from './movement'

export { applyCommand, canAfford, canPlace, siteFree } from './commands'

export type Command =
  | { type: 'move'; ids: number[]; tx: number; ty: number }
  | { type: 'gather'; ids: number[]; gx: number; gy: number }
  | { type: 'train'; buildingId: number; unit: UnitKind }
  | { type: 'build'; player: number; ids: number[]; kind: BuildingKind; gx: number; gy: number } // ids = stavitelé
  | { type: 'attack'; ids: number[]; targetId: number }
  | { type: 'attackMove'; ids: number[]; tx: number; ty: number }
  | { type: 'stop'; ids: number[] }
  | { type: 'assist'; ids: number[]; buildingId: number } // pomoz stavět nebo oprav
  | { type: 'research'; buildingId: number; tech: TechId } // věk, vylepšení linie nebo technologie
  | { type: 'cancelTrain'; buildingId: number; index: number } // výcvik i výzkum
  | { type: 'rally'; buildingId: number; gx: number; gy: number }
  | { type: 'demolish'; id: number } // vlastní jednotka nebo budova
  | { type: 'resign'; player: number }

/** Jeden krok simulace o pevný čas dt (sekundy). */
export function step(state: GameState, dt: number): void {
  state.tick++
  moveSystem(state, dt)
  gatherSystem(state, dt)
  buildSystem(state, dt)
  trainSystem(state, dt)
  combatSystem(state, dt)
  attackMoveSystem(state)
  removeDead(state)
  activitySystem(state)
  checkVictory(state)
}
