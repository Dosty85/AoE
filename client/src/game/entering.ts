import { GameState } from '@shared/sim/state'

/** Kdo je schovaný v budovách a vozech. Posádku soupeře klient nezná. */
export const insideIds = (state: GameState): Set<number> => new Set(state.entities.flatMap((e) => e.garrison.map((g) => g.id)))
