import { CLEAR, HERD } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { groundOf, walkable } from '../pathfinding'
import { dist } from '../shots'
import { regionsFor } from '../spots'
import type { GameState, Vec } from '../state'
import { chance, pick } from './luck'
import { release, tilesAround, wayTo } from './places'

const TRIES = 8 // cest, než se to vzdá

/** Od jednoho kraje mapy přes střed na protější. */
function place(state: GameState): Place | null {
  if (state.nature!.mapType === 'islands') return null
  const { size } = state.map
  const halls = state.entities.filter((e) => e.kind === 'townCenter')
  const wild = (at: Vec): boolean => halls.every((h) => dist(h, at) >= CLEAR)
  const ground = groundOf(state.map, -1)
  const c = Math.floor(size / 2)
  const middle = tilesAround(state, { x: c, y: c }, size / 8).filter((t) => wild(t) && walkable(ground, t.x, t.y))
  if (!middle.length) return null
  const label = regionsFor(state, -1, false)
  const home = (at: Vec): number => label[at.y * size + at.x]
  // pruhy u krajů; 0 a 1 jsou proti sobě, 2 a 3 také
  const bands: Vec[][] = [[], [], [], []]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!label[y * size + x] || !wild({ x, y })) continue
      ;[x, size - 1 - x, y, size - 1 - y].forEach((d, side) => d < HERD.band && bands[side].push({ x, y }))
    }
  }
  // napřed kolem základen, v Temném lese ale ke kraji jinudy než přes ně cesta není
  for (const clear of [CLEAR, 0]) {
    for (let i = 0; i < TRIES; i++) {
      const via = pick(state, middle)
      const side = Math.floor(chance(state) * 4)
      const [from, over] = [side, side ^ 1].map((n) => bands[n].filter((at) => home(at) === home(via)))
      if (!from.length || !over.length) continue
      const [start, to] = [pick(state, from), pick(state, over)]
      const open = (a: Vec, b: Vec) => wayTo(state, a, b, undefined, clear)
      if (open(start, via) && open(via, to)) return { at: via, radius: HERD.radius, path: [start, via, to] }
    }
  }
  return null
}

/** Stádo vyrazí. Dál ho vede wildlife.ts a na protějším kraji zmizí. */
function begin(state: GameState, ev: NatureEvent): void {
  const [start, ...rest] = ev.path!
  for (const deer of release(state, 'deer', start, HERD.deer)) deer.route = [...rest]
}

export const herd: Rule = { place, begin }
