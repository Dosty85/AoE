import { CARRY_CAP, GATHER_RATE } from '../../constants'
import { BUILDINGS } from '../../data/buildings'
import { UNITS } from '../../data/units'
import { ResourceKind, tileAt } from '../../types'
import { Entity, defOf, isDropoff, isUnit } from '../state'
import { Source, Survey } from './memory'
import { FAR, covered, walkField } from './ground'
import { RESOURCES, WORKERS } from './roles'
import { View, once } from './view'

const KEEP = 200 // kroků, po které platí přehled ložisek
const LISTED = 60 // kolik nejbližších dlaždic od každé suroviny si pamatuje
const SPEED = UNITS[WORKERS[0]].speed

/** Kolik za sekundu nanosí vesničan, který to má do skladu `cost` dlaždic. */
export const yieldAt = (cost: number): number => CARRY_CAP / (CARRY_CAP / GATHER_RATE + (2 * cost) / SPEED)

function surveyOf(v: View): Survey {
  const { mem, state } = v
  const drops = v.built.filter((b) => !isUnit(b.kind) && BUILDINGS[b.kind].drops.length)
  const key = drops.reduce((n, b) => n + b.id, 0)
  if (!mem.sources || mem.sources.until <= state.tick || mem.sources.drops !== key) {
    mem.sources = { until: state.tick + KEEP, drops: key, of: { food: [], wood: [], gold: [], stone: [] }, total: { food: 0, wood: 0, gold: 0, stone: 0 } }
    const guns = v.foes.filter((f) => !isUnit(f.kind) && defOf(f.kind).attack)
    for (const r of RESOURCES) survey(v, r, mem.sources, guns)
  }
  return mem.sources
}

/** Dostupné dlaždice suroviny od nejbližší ke skladu, bez těch na dostřel nepřátelské budovy. */
export const sources = (v: View, kind: ResourceKind): Source[] =>
  once(v, `sources ${kind}`, () => surveyOf(v).of[kind].filter((s) => tileAt(v.state.map, s.gx, s.gy)?.resource === kind))

/** Kolik suroviny je v zásobě a na mapě tam, kam se dá chodit. */
export const supply = (v: View, kind: ResourceKind): number => v.player[kind] + surveyOf(v).total[kind]

/** Kolik suroviny na hráče připadá: zásoba a spravedlivý díl toho, co zbývá na mapě. */
export const share = (v: View, kind: ResourceKind): number =>
  v.player[kind] + surveyOf(v).total[kind] / v.state.players.filter((p) => !p.out).length

/** Projde mapu od skladů ven, takže ložiska najde rovnou seřazená podle vzdálenosti. */
function survey(v: View, kind: ResourceKind, into: Survey, guns: readonly Entity[]): void {
  const { map } = v.state
  const { size, tiles } = map
  const { field, order } = walkField(map, v.built.filter((b) => isDropoff(b.kind, kind)))
  const seen = new Uint8Array(size * size)
  for (const at of order) {
    const cx = at % size
    const cy = (at - cx) / size
    for (let gy = Math.max(0, cy - 1); gy <= Math.min(size - 1, cy + 1); gy++) {
      for (let gx = Math.max(0, cx - 1); gx <= Math.min(size - 1, cx + 1); gx++) {
        const i = gy * size + gx
        if (tiles[i].resource !== kind || seen[i]) continue
        seen[i] = 1
        if (covered(guns, { x: gx, y: gy })) continue
        into.total[kind] += tiles[i].amount
        if (into.of[kind].length < LISTED) into.of[kind].push({ gx, gy, cost: field[at] })
      }
    }
  }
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
