import { CARRY_CAP, GATHER_RATE } from '../../constants'
import { BUILDINGS } from '../../data/buildings'
import { UNITS } from '../../data/units'
import { ResourceKind, tileAt } from '../../types'
import { isDropoff, isUnit } from '../state'
import { Source } from './memory'
import { FAR, walkField } from './ground'
import { RESOURCES, WORKERS } from './roles'
import { View } from './view'

const KEEP = 100 // kroků, po které platí přehled ložisek
const LISTED = 60 // kolik nejbližších dlaždic od každé suroviny si pamatuje
const SPEED = UNITS[WORKERS[0]].speed

/** Kolik za sekundu nanosí vesničan, který to má do skladu `cost` dlaždic. */
export const yieldAt = (cost: number): number => CARRY_CAP / (CARRY_CAP / GATHER_RATE + (2 * cost) / SPEED)

/** Dostupné dlaždice suroviny od nejbližší ke skladu. */
export function sources(v: View, kind: ResourceKind): Source[] {
  const { mem, state } = v
  const drops = v.built.filter((b) => !isUnit(b.kind) && BUILDINGS[b.kind].drops.length)
  const key = drops.reduce((n, b) => n + b.id, 0)
  if (!mem.sources || mem.sources.until <= state.tick || mem.sources.drops !== key) {
    const of = Object.fromEntries(RESOURCES.map((r) => [r, survey(v, r)])) as Record<ResourceKind, Source[]>
    mem.sources = { until: state.tick + KEEP, drops: key, of }
  }
  return mem.sources.of[kind].filter((s) => tileAt(state.map, s.gx, s.gy)?.resource === kind)
}

function survey(v: View, kind: ResourceKind): Source[] {
  const { map } = v.state
  const { size, tiles } = map
  const field = walkField(map, v.built.filter((b) => isDropoff(b.kind, kind)))
  const out: Source[] = []
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      if (tiles[gy * size + gx].resource !== kind) continue
      const cost = reachOf(field, size, gx, gy)
      if (cost !== FAR) out.push({ gx, gy, cost })
    }
  }
  return out.sort((a, b) => a.cost - b.cost || a.gy - b.gy || a.gx - b.gx).slice(0, LISTED)
}

/** Nejmenší hodnota pole na sousední dlaždici. */
export function reachOf(field: Uint16Array, size: number, gx: number, gy: number): number {
  let best = FAR
  for (let y = Math.max(0, gy - 1); y <= Math.min(size - 1, gy + 1); y++) {
    for (let x = Math.max(0, gx - 1); x <= Math.min(size - 1, gx + 1); x++) best = Math.min(best, field[y * size + x])
  }
  return best
}

const NOTHING = 40 // jako by surovina byla takhle daleko, když žádná není

/** Jak daleko se bude v průměru nosit příštích `amount` kusů. */
export function haul(v: View, kind: ResourceKind, amount: number): number {
  let left = amount
  let cost = 0
  for (const s of sources(v, kind)) {
    const part = Math.min(left, tileAt(v.state.map, s.gx, s.gy)!.amount)
    cost += part * Math.min(NOTHING, s.cost)
    left -= part
    if (left <= 0) break
  }
  return (cost + left * NOTHING) / amount
}
