import { roll } from '../rng'
import type { GameState } from '../state'

// Příroda má vlastní náhodu. Na state.rng nesahá, jinak by se změnil i boj, a začíná tajným číslem, které klient nezná.

/** Další náhodné číslo 0–1. */
export const chance = (state: GameState): number => roll(state.nature!.luck)

/** Náhodně jedno ze seznamu, ten nesmí být prázdný. */
export const pick = <T>(state: GameState, list: readonly T[]): T => list[Math.floor(chance(state) * list.length)]
