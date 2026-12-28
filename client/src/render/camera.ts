import { tileToWorld, worldToGrid } from './iso'

const EDGE = 24 // px od okraje okna, kde se kamera začne posouvat
const EDGE_OVER_UI = 3 // nad panely jen úplný kraj, jinak by mapa ujížděla při klikání na tlačítka

export type PanKey = 'left' | 'right' | 'up' | 'down'

/** Kam se má kamera hýbat: -1 / 0 / 1 pro každou osu. `pointer` je null, když je myš mimo okno. */
export function panDirection(
  keys: ReadonlySet<PanKey>,
  pointer: { x: number; y: number } | null,
  width: number,
  height: number,
  overUi = false,
): { x: number; y: number } {
  const edge = overUi ? EDGE_OVER_UI : EDGE
  const on = (cond: boolean): number => (cond ? 1 : 0)
  const p = pointer ?? { x: width / 2, y: height / 2 }
  const left = on(keys.has('left') || p.x < edge)
  const right = on(keys.has('right') || p.x >= width - edge)
  const up = on(keys.has('up') || p.y < edge)
  const down = on(keys.has('down') || p.y >= height - edge)
  return { x: right - left, y: down - up }
}

/** Nejbližší bod (world px), který leží na mapě. */
export function clampToMap(wx: number, wy: number, mapSize: number): { x: number; y: number } {
  const g = worldToGrid(wx, wy)
  const clamp = (v: number): number => Math.max(-0.5, Math.min(mapSize - 0.5, v))
  return tileToWorld(clamp(g.gx), clamp(g.gy))
}
