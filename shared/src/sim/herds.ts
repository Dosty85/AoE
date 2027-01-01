import type { AnimalKind } from '../data/animals'
import { HERDS, WOLVES, arenaShift, sizeStep } from '../data/maps'
import { MapType, isCrowded } from '../match'
import { imagesOf, rotate } from './mapgen'
import { groundOf, labelRegions } from './pathfinding'
import { RNG } from './rng'
import { GameState, footprintDist, spawn } from './state'

// Zvířata na začátku zápasu. Každý hráč dostane totéž na stejném místě vůči svému Town Center.

const TRIES = 400
const CLUSTER = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]] as const
/** Jak daleko od základen smí být vlci, v dílech mapy. V plné hře je volno jen kolem středu. */
const wolfGap = (players: number): number => (isCrowded(players) ? 0.21 : 0.32)

export function populate(state: GameState, seed: number, type: MapType): void {
  const { map } = state
  const { size, starts } = map
  const step = sizeStep(size)
  const shift = arenaShift(type, map)
  const rng = new RNG(seed ^ 0x5eed)
  const labels = starts.map((_, k) => labelRegions(groundOf(map, k))) // vlastními branami se projde
  const used = new Set<number>()
  for (const e of state.entities) for (let y = e.y - e.radius; y <= e.y + e.radius; y++) for (let x = e.x - e.radius; x <= e.x + e.radius; x++) used.add(y * size + x)

  const free = (x: number, y: number): boolean => {
    if (x < 1 || y < 1 || x >= size - 1 || y >= size - 1 || used.has(y * size + x)) return false
    const t = map.tiles[y * size + x]
    return !t.blocked && t.terrain !== 'shallow'
  }
  const away = (x: number, y: number, k: number): number => Math.sqrt((x - starts[k].x) ** 2 + (y - starts[k].y) ** 2)
  const put = (kind: AnimalKind, x: number, y: number): void => {
    used.add(y * size + x)
    spawn(state, -1, kind, x, y)
  }

  /** Stádo na stejné místo u všech základen. Nesmí být blíž k soupeři a musí se k němu dát dojít. */
  const group = (kind: AnimalKind, count: number, [near, far]: readonly [number, number]): boolean => {
    for (let i = 0; i < TRIES; i++) {
      const [ox, oy] = [rng.int(-far, far), rng.int(-far, far)]
      const d = Math.sqrt(ox * ox + oy * oy)
      if (d < near || d > far) continue
      const spots = starts.map(({ x, y, turn }) => CLUSTER.slice(0, count).map(([a, b]) => rotate([ox + a, oy + b], turn)).map(([a, b]) => [x + a, y + b]))
      const fits = spots.every((herd, k) =>
        herd.every(([x, y]) => free(x, y) && labels[k][y * size + x] === labels[k][starts[k].y * size + starts[k].x + 2] && starts.every((_, j) => j === k || away(x, y, j) > away(x, y, k))),
      )
      if (!fits) continue
      for (const herd of spots) for (const [x, y] of herd) put(kind, x, y)
      return true
    }
    return false
  }
  for (const { kind, herds, count, ring } of HERDS[type]) {
    const moved = kind === 'deer' ? shift : 0
    const [near, far] = [ring[step][0] + moved, ring[step][1] + moved]
    // na těsné mapě se vezme i místo blíž u základny
    for (let i = 0; i < herds; i++) if (!group(kind, count, [near, far])) group(kind, count, [Math.min(near, 8), far])
  }

  const images = imagesOf(type, size, starts.length)
  let left = Math.round(WOLVES[type][step] / images.length)
  for (let i = 0; i < TRIES && left > 0; i++) {
    const [cx, cy] = [rng.int(2, size - 3), rng.int(2, size - 3)]
    const pack = CLUSTER.slice(0, Math.min(left, 3))
    const spots = images.flatMap((im) => pack.map(([a, b]) => im(cx + a, cy + b)))
    const apart = new Set(spots.map(([x, y]) => y * size + x)).size === spots.length
    if (!apart || !spots.every(([x, y]) => free(x, y) && starts.every((_, k) => away(x, y, k) > Math.max(size * wolfGap(starts.length), type === 'arena' ? 15 + shift : 0)))) continue
    if (state.entities.some((e) => spots.some(([x, y]) => footprintDist(e, x, y) < 5))) continue
    for (const [x, y] of spots) put('wolf', x, y)
    left -= pack.length
  }
}
