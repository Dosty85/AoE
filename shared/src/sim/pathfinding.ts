import { GameMap, tileAt } from '../types'
import { Vec } from './state'

function walkable(map: GameMap, gx: number, gy: number): boolean {
  const t = tileAt(map, gx, gy)
  return !!t && !t.blocked
}

const NEIGHBORS: [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.4142],
  [1, -1, 1.4142],
  [-1, 1, 1.4142],
  [-1, -1, 1.4142],
]

/** Binární halda dlaždic podle odhadu ceny. */
class Heap {
  private idx: number[] = []
  private cost: number[] = []

  get size(): number {
    return this.idx.length
  }

  push(i: number, c: number): void {
    let k = this.idx.length
    while (k > 0) {
      const p = (k - 1) >> 1
      if (this.cost[p] <= c) break
      this.idx[k] = this.idx[p]
      this.cost[k] = this.cost[p]
      k = p
    }
    this.idx[k] = i
    this.cost[k] = c
  }

  pop(): number {
    const top = this.idx[0]
    const i = this.idx.pop()!
    const c = this.cost.pop()!
    const n = this.idx.length
    if (n) {
      let k = 0
      for (;;) {
        let ch = 2 * k + 1
        if (ch >= n) break
        if (ch + 1 < n && this.cost[ch + 1] < this.cost[ch]) ch++
        if (this.cost[ch] >= c) break
        this.idx[k] = this.idx[ch]
        this.cost[k] = this.cost[ch]
        k = ch
      }
      this.idx[k] = i
      this.cost[k] = c
    }
    return top
  }
}

/** Výsledek prohledání: kam se dá dojít, za kolik a kudy. */
export interface Reach {
  /** Dlaždice, na které hledání skončilo, nebo -1. */
  end: number
  /** Cena cesty na dlaždici, Infinity = nedostupná. */
  cost: Float64Array
  pathTo(index: number): Vec[]
}

/**
 * Prohledá mapu z (sx,sy), dokud `accept` nepřijme dlaždici. Bez `accept` projde vše dostupné.
 * `estimate` je spodní odhad zbývající ceny (A*), bez něj jde o Dijkstru.
 */
export function explore(
  map: GameMap,
  sx: number,
  sy: number,
  accept: (gx: number, gy: number) => boolean = () => false,
  estimate: (gx: number, gy: number) => number = () => 0,
): Reach {
  const { size } = map
  const cost = new Float64Array(size * size).fill(Infinity)
  const came = new Int32Array(size * size).fill(-1)
  const closed = new Uint8Array(size * size)
  const start = Math.round(sy) * size + Math.round(sx)
  const open = new Heap()
  cost[start] = 0
  open.push(start, 0)
  let end = -1

  while (open.size) {
    const cur = open.pop()
    if (closed[cur]) continue
    closed[cur] = 1
    const cx = cur % size
    const cy = Math.floor(cur / size)
    if (accept(cx, cy)) {
      end = cur
      break
    }
    for (const [dx, dy, len] of NEIGHBORS) {
      const nx = cx + dx
      const ny = cy + dy
      if (!walkable(map, nx, ny)) continue
      // zákaz "prořezávání" rohů u diagonál
      if (dx !== 0 && dy !== 0 && (!walkable(map, nx, cy) || !walkable(map, cx, ny))) continue
      const next = ny * size + nx
      const c = cost[cur] + len
      if (closed[next] || c >= cost[next]) continue
      cost[next] = c
      came[next] = cur
      open.push(next, c + estimate(nx, ny))
    }
  }

  return {
    end,
    cost,
    pathTo(index) {
      const path: Vec[] = []
      for (let i = index; i !== start && i >= 0; i = came[i]) path.push({ x: i % size, y: Math.floor(i / size) })
      return path.reverse()
    },
  }
}

/**
 * Cesta na dlaždici (středy dlaždic, bez startu). Když se tam dojít nedá, vede
 * na nejbližší dostupné místo. Prázdné pole = blíž už to nejde.
 */
export function findPath(map: GameMap, sx: number, sy: number, tx: number, ty: number): Vec[] {
  tx = Math.round(tx)
  ty = Math.round(ty)
  const away = (gx: number, gy: number) => Math.hypot(gx - tx, gy - ty)
  const r = explore(map, sx, sy, (gx, gy) => gx === tx && gy === ty, away)
  if (r.end >= 0) return r.pathTo(r.end)

  let best = -1
  let bd = Infinity
  r.cost.forEach((c, i) => {
    if (c === Infinity) return
    const d = away(i % map.size, Math.floor(i / map.size))
    if (d < bd || (d === bd && c < r.cost[best])) {
      bd = d
      best = i
    }
  })
  return r.pathTo(best)
}

/**
 * Cesta na nejbližší místo, odkud je cíl v dosahu. `distance` = vzdálenost cíle od středu dlaždice.
 * Null = nedá se tam dojít. Stojí-li jednotka na správné dlaždici mimo střed, vrátí její střed.
 */
export function pathWithin(
  map: GameMap,
  sx: number,
  sy: number,
  range: number,
  distance: (gx: number, gy: number) => number,
): Vec[] | null {
  const r = explore(
    map,
    sx,
    sy,
    (gx, gy) => distance(gx, gy) <= range,
    (gx, gy) => Math.max(0, distance(gx, gy) - range),
  )
  if (r.end < 0) return null
  const path = r.pathTo(r.end)
  return path.length ? path : [{ x: Math.round(sx), y: Math.round(sy) }]
}

/** Najde nejbližší průchodnou dlaždici kolem (gx,gy) spirálovým hledáním. */
export function nearestWalkable(map: GameMap, gx: number, gy: number): Vec | null {
  if (walkable(map, gx, gy)) return { x: gx, y: gy }
  for (let r = 1; r < 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue
        if (walkable(map, gx + dx, gy + dy)) return { x: gx + dx, y: gy + dy }
      }
    }
  }
  return null
}
