import { Entity, isUnit } from '@shared/sim/state'
import type { Command } from '@shared/sim/step'
import type { SoundName } from './bank'

/** Čím se ozve výběr. Vojáci mají přednost, budova jen cvakne. */
export function selectSound(chosen: Entity[]): SoundName | null {
  if (!chosen.length) return null
  if (!chosen.some((e) => isUnit(e.kind))) return 'click'
  return chosen.some((e) => isUnit(e.kind) && e.kind !== 'villager') ? 'select_soldier' : 'select_villager'
}

const ORDER: Partial<Record<Command['type'], SoundName>> = {
  move: 'order_move',
  stop: 'order_move',
  rally: 'order_move',
  unload: 'order_move',
  gather: 'order_gather',
  assist: 'order_gather',
  garrison: 'order_move',
  ungarrison: 'order_move',
  attack: 'order_attack',
  attackMove: 'order_attack',
}

/** Potvrzení rozkazu. Výcvik a stavba se ozvou tlačítkem a položením stavby. */
export const orderSound = (c: Command): SoundName | null => ORDER[c.type] ?? null
