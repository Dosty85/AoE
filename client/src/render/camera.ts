import { tileToWorld, worldToGrid } from './iso'

const EDGE = 24 // px od okraje okna, kde se kamera začne posouvat

/** Kam se má kamera hýbat: -1 / 0 / 1 pro každou osu. `pointer` je null, když je myš mimo okno. */
export function panDirection(
  keys: ReadonlySet<string>,
  pointer: { x: number; y: number } | null,
  width: number,
  height: number,
): { x: number; y: number } {
  const on = (cond: boolean): number => (cond ? 1 : 0)
  const p = pointer ?? { x: width / 2, y: height / 2 }
  const left = on(keys.has('a') || keys.has('arrowleft') || p.x < EDGE)
  const right = on(keys.has('d') || keys.has('arrowright') || p.x >= width - EDGE)
  const up = on(keys.has('w') || keys.has('arrowup') || p.y < EDGE)
  const down = on(keys.has('s') || keys.has('arrowdown') || p.y >= height - EDGE)
  return { x: right - left, y: down - up }
}

/** Nejbližší bod (world px), který leží na mapě. */
export function clampToMap(wx: number, wy: number, mapSize: number): { x: number; y: number } {
  const g = worldToGrid(wx, wy)
  const clamp = (v: number): number => Math.max(-0.5, Math.min(mapSize - 0.5, v))
  return tileToWorld(clamp(g.gx), clamp(g.gy))
}
