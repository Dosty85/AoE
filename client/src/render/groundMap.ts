import { GameMap, tileAt } from '@shared/types'

const FORD = 165 // hloubka brodu, břeh je v shaderu na 100
const DEPTH = [200, 228, 255] // první, druhá a další řada vody od břehu

const isWater = (map: GameMap, gx: number, gy: number): boolean => tileAt(map, gx, gy)?.terrain === 'water'

/** Kolikátá řada od břehu, 0 = přímo u něj. Za okrajem mapy moře pokračuje. */
function fromShore(map: GameMap, gx: number, gy: number): number {
  for (let r = 1; r < DEPTH.length; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) if (tileAt(map, gx + dx, gy + dy) && !isWater(map, gx + dx, gy + dy)) return r - 1
  return DEPTH.length - 1
}

/** Váhy povrchů pro shader, 4 bajty na dlaždici: les, hlína, písek, hloubka vody. Zbytek je tráva. */
export function groundWeights(map: GameMap): Uint8Array {
  const w = new Uint8Array(map.size * map.size * 4)
  map.tiles.forEach((t, i) => {
    if (t.resource === 'wood') w[i * 4] = 255
    if (t.terrain === 'dirt') w[i * 4 + 1] = 255
    if (t.terrain === 'sand') w[i * 4 + 2] = 255
    if (t.terrain === 'shallow') w[i * 4 + 3] = FORD
    if (t.terrain === 'water') w[i * 4 + 3] = DEPTH[fromShore(map, i % map.size, Math.floor(i / map.size))]
  })
  return w
}

/** Vyšlapaná hlína kolem budovy, k okraji slábne. */
export function tread(w: Uint8Array, size: number, cx: number, cy: number, radius: number): void {
  const reach = radius + 2
  for (let y = Math.max(0, cy - reach); y <= Math.min(size - 1, cy + reach); y++) {
    for (let x = Math.max(0, cx - reach); x <= Math.min(size - 1, cx + reach); x++) {
      const i = (y * size + x) * 4
      if (w[i + 3]) continue
      const far = Math.hypot(Math.max(0, Math.abs(x - cx) - radius), Math.max(0, Math.abs(y - cy) - radius))
      w[i + 1] = Math.max(w[i + 1], Math.round(255 * Math.max(0, 1 - far / 2)))
    }
  }
}
