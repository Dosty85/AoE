import { CLEAR, PACK } from '../../data/nature'
import type { UnitKind } from '../../data/units'
import { explore, groundOf, nearestWalkable, walkable } from '../pathfinding'
import { dist } from '../shots'
import { regionsFor } from '../spots'
import { Entity, GameState, Vec, footprintDist, spawn } from '../state'
import { afloat, groundFor } from '../water'
import { chance, pick } from './luck'

const TRIES = 400 // dlaždic, než se hledání vzdá
const AROUND: readonly Vec[] = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]].map(([x, y]) => ({ x, y }))

/** Náhodná dlaždice, která vyhovuje. Null = ani po mnoha pokusech žádná. */
export function findSpot(state: GameState, fits: (at: Vec) => boolean): Vec | null {
  const { size } = state.map
  for (let i = 0; i < TRIES; i++) {
    const at = { x: Math.floor(chance(state) * size), y: Math.floor(chance(state) * size) }
    if (fits(at)) return at
  }
  return null
}

/** Kam jednotka dopadne, když ji něco odhodí od `from`: nejdál `tiles` dlaždic a jen tam, odkud se dostane zpátky. Null = není kam. */
export function landing(state: GameState, e: Entity, from: Vec, tiles: number): Vec | null {
  const ground = groundFor(state.map, e)
  const { size } = ground
  const start = nearestWalkable(ground, Math.round(e.x), Math.round(e.y))
  if (!start) return null
  const label = regionsFor(state, e.owner, afloat(e.kind))
  const home = label[start.y * size + start.x]
  if (!home) return null // dlaždice se otevřela až v tomhle kroku
  const far = dist(e, from)
  const way = far > 0 ? { x: (e.x - from.x) / far, y: (e.y - from.y) / far } : pick(state, AROUND)
  for (let d = tiles; d >= 1; d--) {
    const [x, y] = [Math.round(e.x) + Math.round(way.x * d), Math.round(e.y) + Math.round(way.y * d)]
    if (walkable(ground, x, y) && label[y * size + x] === home) return { x, y }
  }
  return null
}

/** Dlaždice mapy v kruhu. */
export function tilesAround({ map: { size } }: GameState, at: Vec, radius: number): Vec[] {
  const out: Vec[] = []
  for (let y = Math.max(0, Math.ceil(at.y - radius)); y <= Math.min(size - 1, at.y + radius); y++) {
    for (let x = Math.max(0, Math.ceil(at.x - radius)); x <= Math.min(size - 1, at.x + radius); x++) if (dist({ x, y }, at) <= radius) out.push({ x, y })
  }
  return out
}

/** Cesta, která se od Town Center drží aspoň `clear` a od `shun` PACK.edge. Kdo už je blíž, víc se nepřiblíží. Null = nedá se tam dojít. */
export function wayTo(state: GameState, from: Vec, to: Vec, shun?: Vec, clear: number = CLEAR): Vec[] | null {
  const ground = groundOf(state.map, -1)
  const tiles = [...ground.tiles]
  const zones = state.entities.filter((e) => e.kind === 'townCenter').map((at) => ({ at: at as Vec, keep: clear }))
  if (shun) zones.push({ at: shun, keep: PACK.edge })
  for (const { at, keep } of zones) {
    const r = Math.min(keep, dist(at, from) - 1)
    for (const t of tilesAround(state, at, r)) tiles[t.y * ground.size + t.x] = { ...tiles[t.y * ground.size + t.x], blocked: true, gate: undefined }
  }
  const [tx, ty] = [Math.round(to.x), Math.round(to.y)]
  const way = explore({ ...ground, tiles }, from.x, from.y, (x, y) => x === tx && y === ty, (x, y) => Math.hypot(x - tx, y - ty))
  return way.end < 0 ? null : way.pathTo(way.end)
}

/** Volné dlaždice u místa od nejbližší, jen ty, odkud se k němu dá dojít. */
function openBy(state: GameState, at: Vec, count: number): Vec[] {
  const label = regionsFor(state, -1, false)
  const { size } = state.map
  const home = label[Math.round(at.y) * size + Math.round(at.x)]
  if (!home) return [] // mezitím ho někdo zastavěl
  const open = tilesAround(state, at, 3).filter((t) => label[t.y * size + t.x] === home)
  return open.sort((a, b) => dist(a, at) - dist(b, at)).slice(0, count)
}

/** Zvířata nebo vojáci bez hráče na volných dlaždicích u místa. */
export const release = (state: GameState, kind: UnitKind, at: Vec, count: number): Entity[] =>
  openBy(state, at, count).map((t) => spawn(state, -1, kind, t.x, t.y))

/** Hromádky zlata na zemi, každá na své dlaždici. Leží, dokud je nesebere vesničan. */
export function dropGold(state: GameState, at: Vec, piles: number, each: number): void {
  for (const { x, y } of openBy(state, at, piles)) state.items.push({ id: state.nextId++, kind: 'gold', x, y, gold: each })
}

/** Nová stavba zlato odsune vedle sebe, ať pod ní nezůstane. */
export function pushGold(state: GameState, site: Entity): void {
  const ground = groundOf(state.map, -1)
  for (const item of state.items) {
    if (item.kind !== 'gold' || footprintDist(site, item.x, item.y) > 0 || walkable(ground, item.x, item.y)) continue
    Object.assign(item, nearestWalkable(ground, item.x, item.y))
  }
}
