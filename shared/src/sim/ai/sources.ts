import { SIM_HZ } from '../../constants'
import { ResourceKind, tileAt } from '../../types'
import { Entity, isDropoff, isUnit } from '../state'
import { buildingDef, economyOf, unitDef } from '../stats'
import { Source, Survey } from './memory'
import { FAR, covered, terrain, walkField } from './ground'
import { guess, statsOf } from './recall'
import { RESOURCES, WORKERS } from './roles'
import { View, once } from './view'

const KEEP = 400 // kroků, po které platí přehled ložisek
const FIELDS = 0.4 // jaký díl dřeva padne na pole
const LISTED = 60 // kolik nejbližších dlaždic od každé suroviny si pamatuje

/** Kolik za sekundu nanosí vesničan, který to má do skladu `cost` dlaždic. */
export function yieldAt(v: View, kind: ResourceKind, cost: number): number {
  const { gather, carry } = economyOf(v.player)
  return carry / (carry / gather[kind === 'food' ? 'berries' : kind] + (2 * cost) / unitDef(v.player, WORKERS[0]).speed)
}

function surveyOf(v: View, kind: ResourceKind): Survey {
  const { mem, state } = v
  const drops = v.built.filter((b) => isDropoff(b.kind, kind))
  const key = drops.reduce((n, b) => n + b.id, 0)
  const old = mem.sources[kind]
  if (old && old.until > state.tick && old.drops === key) return old
  const fresh: Survey = { until: state.tick + KEEP, drops: key, near: [], total: 0 }
  survey(v, kind, drops, fresh)
  mem.sources[kind] = fresh
  return fresh
}

/** Dostupné dlaždice suroviny od nejbližší ke skladu, bez těch na dostřel nepřátelské budovy. */
export const sources = (v: View, kind: ResourceKind): Source[] =>
  once(v, `sources ${kind}`, () => surveyOf(v, kind).near.filter((s) => tileAt(terrain(v), s.gx, s.gy)?.resource === kind))

/** Kolik suroviny je asi na mapě tam, kam se dá chodit. Dřevo se dá na polích proměnit v jídlo. */
function onMap(v: View, kind: ResourceKind): number {
  const more = once(v, 'guess', () => guess(v.state, v.me))
  const lying = surveyOf(v, kind).total * more
  if (kind !== 'food') return lying
  const seed = buildingDef(v.player, 'farm').cost.wood ?? 1
  return lying + ((surveyOf(v, 'wood').total * more * FIELDS) / seed) * economyOf(v.player).farmFood
}

/** Kolik suroviny je v zásobě a na mapě. */
export const supply = (v: View, kind: ResourceKind): number => v.player[kind] + onMap(v, kind)

/** Kolik suroviny na hráče připadá: zásoba a spravedlivý díl toho, co zbývá na mapě. */
export const share = (v: View, kind: ResourceKind): number =>
  v.player[kind] + onMap(v, kind) / v.state.players.filter((p) => !p.out).length

/** Projde mapu od skladů ven, takže ložiska najde rovnou seřazená podle vzdálenosti. */
function survey(v: View, kind: ResourceKind, drops: readonly Entity[], into: Survey): void {
  const map = terrain(v)
  const { size, tiles } = map
  const { field, order } = walkField(map, drops)
  const guns = v.foes.filter((f) => !isUnit(f.kind) && statsOf(v.state, f).attack)
  const seen = new Uint8Array(size * size)
  for (const at of order) {
    const cx = at % size
    const cy = (at - cx) / size
    for (let gy = Math.max(0, cy - 1); gy <= Math.min(size - 1, cy + 1); gy++) {
      for (let gx = Math.max(0, cx - 1); gx <= Math.min(size - 1, cx + 1); gx++) {
        const i = gy * size + gx
        if (tiles[i].resource !== kind || seen[i]) continue
        seen[i] = 1
        if (covered(v.state, guns, { x: gx, y: gy })) continue
        into.total += tiles[i].amount
        if (into.near.length < LISTED) into.near.push({ gx, gy, cost: field[at] })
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

const TRICKLE = 100 // míň surovin za chvíli už vojsko neuživí
const EACH = 12 // a na jednoho vesničana, zdravá těžba dá aspoň pětkrát tolik
const STILL = 60 * SIM_HZ // jak dlouhá ta chvíle je

/** Nic už nepřibývá: lidé stojí na prázdných polích, nemají kde těžit nebo se k práci nedostanou. */
export const stalled = (v: View): boolean =>
  once(v, 'stalled', () => {
    const { income } = v.mem
    const { tick, tallies } = v.state
    const sum = RESOURCES.reduce((n, r) => n + tallies[v.me].gathered[r], 0)
    if (!income.at || sum >= income.sum + Math.max(TRICKLE, EACH * v.workers.length)) Object.assign(income, { sum, at: tick })
    return tick - income.at > STILL
  })

/** Nic nepřibývá a ani není kde těžit, noví vesničané by nepomohli. */
export const exhausted = (v: View): boolean => stalled(v) && !RESOURCES.some((r) => sources(v, r).length)

const NOTHING = 40 // jako by surovina byla takhle daleko, když žádná není

/** Jak daleko se bude v průměru nosit příštích `amount` kusů. */
export function haul(v: View, kind: ResourceKind, amount: number): number {
  let left = amount
  let cost = 0
  for (const s of sources(v, kind)) {
    const part = Math.min(left, tileAt(terrain(v), s.gx, s.gy)!.amount)
    cost += part * Math.min(NOTHING, s.cost)
    left -= part
    if (left <= 0) break
  }
  return (cost + left * NOTHING) / amount
}

const AFAR = 20 // tak daleko se už pro surovinu běžně nechodí

/** Dochází surovina? Není jí na dosah ani v zásobě. */
export const scarce = (v: View, kind: ResourceKind): boolean =>
  once(v, `scarce ${kind}`, () => v.player[kind] < 400 && haul(v, kind, 400) > AFAR)
