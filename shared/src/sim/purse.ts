import type { Cost } from '../data/defs'
import type { ResourceKind } from '../types'
import type { Player } from './state'

export function canAfford(p: Player, c: Cost): boolean {
  return p.wood >= (c.wood ?? 0) && p.food >= (c.food ?? 0) && p.gold >= (c.gold ?? 0) && p.stone >= (c.stone ?? 0)
}

/** Přičte k zásobám násobek ceny (záporný = zaplatí). Vrací se jen celé kusy. */
export function settle(p: Player, c: Cost, times: number): void {
  for (const [k, v] of Object.entries(c) as [ResourceKind, number][]) p[k] += Math.floor(v * times)
}

/** Zaplatí, když je z čeho. */
export function payCost(p: Player, c: Cost): boolean {
  if (!canAfford(p, c)) return false
  settle(p, c, -1)
  return true
}
