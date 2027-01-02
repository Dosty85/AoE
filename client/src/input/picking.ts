import { Axis, reachOf } from '@shared/sim/state'
import { depth, tileToWorld, worldToGrid } from '../render/iso'

/** Hrubá mřížka neprůhledných míst spritu, souřadnice ve world px vůči kotvě. */
export interface HitMask {
  cell: number // velikost buňky ve world px
  cols: number
  rows: number
  left: number // levý horní roh vůči kotvě
  top: number
  solid: Uint8Array
  bounds: { x0: number; y0: number; x1: number; y1: number } // obrys neprůhledné části
}

export interface Point {
  x: number
  y: number
}

export interface PickTarget extends Point {
  id: number
  // x, y = kotva ve world px (tam, kde je sprite opravdu nakreslený)
  order: number // pořadí vykreslení, vyšší = blíž k divákovi
  unit: boolean
  radius: number // půdorys budovy v dlaždicích
  axis?: Axis | null
  round?: true // půdorys je kruh, ne čtverec
  mask: HitMask
}

const NO_MASK: HitMask = { cell: 1, cols: 0, rows: 0, left: 0, top: 0, solid: new Uint8Array(), bounds: { x0: 0, y0: 0, x1: 0, y1: 0 } }

/** O kolik dlaždic kruh legendárního místa přesahuje středy jeho krajních dlaždic. Víc nejde, dlaždice v rohu už k němu nepatří. */
export const RIM = 0.2

/** Pořadí kreslení legendárního místa: pod vším, co stojí na stejné dlaždici. */
export const siteOrder = ({ x, y }: Point): number => depth(x, y) * 100

/** Legendární místo: cíl bez obrázku, trefí se jen jeho kruh na zemi. */
export const groundTarget = ({ id, x, y, radius }: { id: number; x: number; y: number; radius: number }): PickTarget => ({
  id, ...tileToWorld(x, y), order: siteOrder({ x, y }), unit: false, radius, round: true, mask: NO_MASK,
})

const CELL = 8 // px textury na buňku
const OPAQUE = 215 // poloprůhledný stín se nepočítá

export function maskFromAlpha(
  alphaAt: (x: number, y: number) => number,
  width: number,
  height: number,
  anchorX: number,
  anchorY: number,
  scale: number,
): HitMask {
  const cols = Math.ceil(width / CELL)
  const rows = Math.ceil(height / CELL)
  const solid = new Uint8Array(cols * rows)
  const cell = CELL * scale
  const left = -anchorX * width * scale
  const top = -anchorY * height * scale
  const bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = Math.min(width - 1, c * CELL + CELL / 2)
      const y = Math.min(height - 1, r * CELL + CELL / 2)
      if (alphaAt(x, y) < OPAQUE) continue
      solid[r * cols + c] = 1
      bounds.x0 = Math.min(bounds.x0, left + c * cell)
      bounds.y0 = Math.min(bounds.y0, top + r * cell)
      bounds.x1 = Math.max(bounds.x1, left + (c + 1) * cell)
      bounds.y1 = Math.max(bounds.y1, top + (r + 1) * cell)
    }
  }
  return { cell, cols, rows, left, top, solid, bounds }
}

const filled = new WeakMap<HitMask, HitMask>()

/** Maska bez děr: v každém řádku vyplní, co je mezi krajními kameny, ať se klikem netrefí skrz. */
export function fillGaps(m: HitMask): HitMask {
  let out = filled.get(m)
  if (out) return out
  const solid = m.solid.slice()
  for (let from = 0; from < solid.length; from += m.cols) {
    const row = m.solid.subarray(from, from + m.cols)
    const first = row.indexOf(1)
    if (first >= 0) solid.fill(1, from + first, from + row.lastIndexOf(1) + 1)
  }
  filled.set(m, (out = { ...m, solid }))
  return out
}

function maskHit(m: HitMask, dx: number, dy: number): boolean {
  const c = Math.floor((dx - m.left) / m.cell)
  const r = Math.floor((dy - m.top) / m.cell)
  return c >= 0 && r >= 0 && c < m.cols && r < m.rows && m.solid[r * m.cols + c] === 1
}

/** Trefí bod přímo obrázek? */
export const hits = (t: PickTarget, wx: number, wy: number): boolean => maskHit(t.mask, wx - t.x, wy - t.y)

function distToBounds(m: HitMask, dx: number, dy: number): number {
  const b = m.bounds
  return Math.hypot(Math.max(b.x0 - dx, 0, dx - b.x1), Math.max(b.y0 - dy, 0, dy - b.y1))
}

function inFootprint(t: PickTarget, wx: number, wy: number): boolean {
  const g = worldToGrid(wx - t.x, wy - t.y)
  if (t.round) return Math.hypot(g.gx, g.gy) <= t.radius + RIM
  const [rx, ry] = reachOf(t)
  return Math.abs(g.gx) <= rx + 0.5 && Math.abs(g.gy) <= ry + 0.5
}

/**
 * Co je pod bodem (world px). Přednost má to, co je nakreslené nejvíc vpředu.
 * Když bod netrefí žádný sprite, zkusí jednotku do vzdálenosti `slack` a pak půdorys budovy.
 */
export function pickTarget(targets: PickTarget[], wx: number, wy: number, slack: number): number | null {
  let hit: PickTarget | null = null
  for (const t of targets) {
    if ((!hit || t.order > hit.order) && hits(t, wx, wy)) hit = t
  }
  if (hit) return hit.id

  let near = slack
  for (const t of targets) {
    if (!t.unit) continue
    const d = distToBounds(t.mask, wx - t.x, wy - t.y)
    if (d <= near) {
      near = d
      hit = t
    }
  }
  return (hit ?? targets.find((t) => !t.unit && inFootprint(t, wx, wy)))?.id ?? null
}

/** Co je v rámečku (world px). U jednotek se počítá vnitřní polovina těla, u budov střed půdorysu. */
export function pickInRect(targets: PickTarget[], a: Point, b: Point): number[] {
  const x0 = Math.min(a.x, b.x)
  const x1 = Math.max(a.x, b.x)
  const y0 = Math.min(a.y, b.y)
  const y1 = Math.max(a.y, b.y)
  return targets
    .filter((t) => {
      if (!t.unit) return t.x >= x0 && t.x <= x1 && t.y >= y0 && t.y <= y1
      const m = t.mask.bounds
      const insetX = (m.x1 - m.x0) / 4
      const insetY = (m.y1 - m.y0) / 4
      return (
        t.x + m.x1 - insetX >= x0 && t.x + m.x0 + insetX <= x1 && t.y + m.y1 - insetY >= y0 && t.y + m.y0 + insetY <= y1
      )
    })
    .map((t) => t.id)
}
