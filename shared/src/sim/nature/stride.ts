import { GIANT } from '../../data/nature'
import { dist } from '../shots'
import type { GameState, Vec } from '../state'

// Kudy jde obr: přes všechno rovně, jen každé Town Center obejde.

/** Kruh, do kterého nevkročí. */
export interface Zone extends Vec {
  r: number
}

/** Kolem každého Town Center tak velký, aby i od jeho rohů zbylo GIANT.hall dlaždic. */
export const zonesOf = (state: GameState): Zone[] =>
  state.entities.filter((e) => e.kind === 'townCenter' && e.hp > 0).map(({ x, y, radius }) => ({ x, y, r: GIANT.hall + radius * Math.SQRT2 }))

/** Nejkratší vzdálenost bodu od úsečky ab. */
function away(p: Vec, a: Vec, b: Vec): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const long = dx * dx + dy * dy
  const t = long ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / long)) : 0
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy })
}

const SLACK = 1e-6
const clear = (zones: readonly Zone[], a: Vec, b: Vec): boolean => zones.every((z) => away(z, a, b) >= z.r - SLACK)

/** Stojí mimo všechny kruhy? */
export const isOutside = (zones: readonly Zone[], p: Vec): boolean => clear(zones, p, p)

/** Bod na kraji kruhu, kterým se z něj vyjde nejkratší cestou. */
function outOf(zone: Zone, p: Vec): Vec {
  const d = dist(zone, p)
  const [ux, uy] = d ? [(p.x - zone.x) / d, (p.y - zone.y) / d] : [1, 0]
  return { x: zone.x + ux * zone.r, y: zone.y + uy * zone.r }
}

/** Kam až k bodu smí dojít: na něj, nebo na kraj kruhu, ve kterém leží. Null = kruhy se tam překrývají nebo je to mimo mapu. */
export function nearestTo(state: GameState, zones: readonly Zone[], p: Vec): Vec | null {
  const inside = zones.find((z) => dist(z, p) < z.r)
  if (!inside) return { x: p.x, y: p.y }
  const spot = outOf(inside, p)
  return isOutside(zones, spot) && onMap(state, spot) ? spot : null
}

const onMap = ({ map: { size } }: GameState, { x, y }: Vec): boolean => x >= 0 && y >= 0 && x <= size - 1 && y <= size - 1

const TURNS = 72 // směrů, které v každém kroku kolem kruhu zkusí

/** Obchází kruhy po jedné straně, krok po dlaždici, dokud nemá k cíli volno. Null = tudy to nejde. */
function around(state: GameState, zones: readonly Zone[], from: Vec, to: Vec, side: 1 | -1): Vec[] | null {
  const way: Vec[] = []
  let at = from
  for (let i = 0; i < 2 * state.map.size; i++) {
    if (clear(zones, at, to)) return [...way, to]
    const ahead = Math.atan2(to.y - at.y, to.x - at.x)
    let next: Vec | null = null
    for (let k = 0; k < TURNS && !next; k++) {
      const turn = ahead + (side * k * 2 * Math.PI) / TURNS
      const p = { x: at.x + Math.cos(turn), y: at.y + Math.sin(turn) }
      if (onMap(state, p) && clear(zones, at, p)) next = p
    }
    if (!next) return null
    way.push((at = next))
  }
  return null
}

const lengthOf = (from: Vec, way: readonly Vec[]): number => way.reduce((sum, p, i) => sum + dist(i ? way[i - 1] : from, p), 0)

/** Rovná cesta, kolem Town Center tou kratší stranou. Kdo stojí moc blízko nově postaveného, napřed od něj odejde. Null = nedá se tam dojít. */
export function stride(state: GameState, zones: readonly Zone[], from: Vec, to: Vec): Vec[] | null {
  const trap = zones.find((z) => dist(z, from) < z.r - SLACK)
  const start = trap ? outOf(trap, from) : from
  const ways = ([1, -1] as const).flatMap((side) => {
    const way = around(state, zones, start, to, side)
    return way ? [way] : []
  })
  if (!ways.length) return null
  const best = ways.reduce((a, b) => (lengthOf(start, b) < lengthOf(start, a) ? b : a))
  return trap ? [start, ...best] : best
}
