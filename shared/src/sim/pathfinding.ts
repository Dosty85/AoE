import { GameMap, MapTile, tileAt } from '../types'
import { Vec } from './state'

/** Mapa očima hráče: vlastní a spojenecké brány jsou průchozí, zamčené nikomu. Bez `pass` jsou zavřené všechny. S `water` ji vidí loď. */
export type Ground = GameMap & { pass?: number; water?: boolean }

const views = new WeakMap<GameMap, Map<number, Ground>>()

export const passOf = (map: GameMap, owner: number): number => map.gatePass?.[owner] ?? (owner < 0 ? 0 : 1 << owner)

export function groundOf(map: GameMap, owner: number, water = false): Ground {
  let all = views.get(map)
  if (!all) views.set(map, (all = new Map()))
  const key = owner * 2 + +water
  let view = all.get(key)
  if (!view) all.set(key, (view = { ...map, water }))
  view.pass = passOf(map, owner)
  return view
}

/** Loď projede vodou i brodem, kde nestojí přístav. */
const closed = (map: Ground, t: MapTile): boolean =>
  map.water ? !!t.built || (t.terrain !== 'water' && t.terrain !== 'shallow') : t.blocked && (t.gate === undefined || !!t.locked || !((map.pass ?? 0) & (1 << t.gate)))

export function walkable(map: Ground, gx: number, gy: number): boolean {
  const t = tileAt(map, gx, gy)
  return !!t && !closed(map, t)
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
export class Heap {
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
  /** Cesta ze startu na dlaždici, bez startu. */
  pathTo(index: number): Vec[]
  /** Cesta z dlaždice zpátky na start, bez ní samé. */
  pathBack(index: number): Vec[]
}

/**
 * Prohledá mapu z (sx,sy), dokud `accept` nepřijme dlaždici. Bez `accept` projde vše dostupné.
 * `accept` dostává dlaždice od nejbližší, `estimate` je spodní odhad zbývající ceny (A*), bez něj jde o Dijkstru.
 * Kdo stojí uvnitř staveniště, vyjde nejdřív na nejbližší volné místo.
 */
export function explore(
  map: Ground,
  sx: number,
  sy: number,
  accept: (gx: number, gy: number) => boolean = () => false,
  estimate: (gx: number, gy: number) => number = () => 0,
): Reach {
  const { size, tiles } = map
  const cost = new Float64Array(size * size).fill(Infinity)
  const came = new Int32Array(size * size).fill(-1)
  const done = new Uint8Array(size * size)
  const tile = { x: Math.round(sx), y: Math.round(sy) }
  const from = nearestWalkable(map, tile.x, tile.y) ?? tile
  const inside = from.x !== tile.x || from.y !== tile.y
  const start = from.y * size + from.x
  const at = (i: number): Vec => ({ x: i % size, y: Math.floor(i / size) })
  const free = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < size && y < size && !closed(map, tiles[y * size + x])
  const open = new Heap()
  cost[start] = 0
  open.push(start, 0)
  let end = -1

  while (open.size) {
    const cur = open.pop()
    if (done[cur]) continue
    done[cur] = 1
    const cx = cur % size
    const cy = (cur - cx) / size
    if (accept(cx, cy)) {
      end = cur
      break
    }
    for (const [dx, dy, len] of NEIGHBORS) {
      const nx = cx + dx
      const ny = cy + dy
      if (!free(nx, ny)) continue
      // zákaz "prořezávání" rohů u diagonál
      if (dx !== 0 && dy !== 0 && (!free(nx, cy) || !free(cx, ny))) continue
      const next = ny * size + nx
      const c = cost[cur] + len
      if (done[next] || c >= cost[next]) continue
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
      for (let i = index; i !== start && i >= 0; i = came[i]) path.push(at(i))
      if (inside) path.push(at(start))
      return path.reverse()
    },
    pathBack(index) {
      const path: Vec[] = []
      for (let i = came[index]; i >= 0; i = came[i]) path.push(at(i))
      return path
    },
  }
}

/**
 * Cesta na dlaždici (středy dlaždic, bez startu). Když se tam dojít nedá, vede
 * na nejbližší dostupné místo. Prázdné pole = blíž už to nejde.
 */
export function findPath(map: Ground, sx: number, sy: number, tx: number, ty: number): Vec[] {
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
  map: Ground,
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

/** Přímá cesta: nejdřív šikmo, pak rovně. Null = něco stojí v cestě. */
export function straightPath(map: Ground, from: Vec, to: Vec): Vec[] | null {
  const path: Vec[] = []
  let { x, y } = from
  while (x !== to.x || y !== to.y) {
    const [dx, dy] = [Math.sign(to.x - x), Math.sign(to.y - y)]
    if (!walkable(map, x + dx, y + dy)) return null
    if (dx && dy && (!walkable(map, x + dx, y) || !walkable(map, x, y + dy))) return null
    x += dx
    y += dy
    path.push({ x, y })
  }
  return path
}

/** Nejbližší průchodná dlaždice kolem (gx,gy), hledá se po čtvercových prstencích. */
export function nearestWalkable(map: Ground, gx: number, gy: number): Vec | null {
  for (let r = 0; r < map.size; r++) {
    for (let dy = -r; dy <= r; dy++) {
      // uvnitř prstence se testují jen okraje
      for (let dx = -r; dx <= r; dx += Math.abs(dy) === r || r === 0 ? 1 : 2 * r) {
        if (walkable(map, gx + dx, gy + dy)) return { x: gx + dx, y: gy + dy }
      }
    }
  }
  return null
}

/** Rozdělí mapu na oblasti, mezi kterými se nedá přejít. 0 = neprůchodná dlaždice. */
export function labelRegions(map: Ground, shut?: (i: number) => boolean): Uint16Array {
  const { size, tiles } = map
  const label = new Uint16Array(size * size)
  const stack: number[] = []
  let n = 0
  for (let i = 0; i < label.length; i++) {
    if (label[i] || (shut ? shut(i) : closed(map, tiles[i]))) continue
    label[i] = ++n
    stack.push(i)
    while (stack.length) {
      const cur = stack.pop()!
      const x = cur % size
      const next = [x > 0 ? cur - 1 : -1, x < size - 1 ? cur + 1 : -1, cur - size, cur + size]
      for (const k of next) {
        if (k < 0 || k >= label.length || label[k] || (shut ? shut(k) : closed(map, tiles[k]))) continue
        label[k] = n
        stack.push(k)
      }
    }
  }
  return label
}
