import { CLEAR, PACK } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { groundOf, walkable } from '../pathfinding'
import { dist } from '../shots'
import { regionsFor } from '../spots'
import type { GameState, Vec } from '../state'
import { pick } from './luck'
import { release, tilesAround, wayTo } from './places'

const TRIES = 20 // cest, než se to vzdá

/** Kde má hráč základnu: Town Center, když o něj přišel, tak kde začínal. */
const baseOf = (state: GameState, player: number): Vec | undefined =>
  state.entities.find((e) => e.owner === player && e.kind === 'townCenter') ?? state.map.starts[player]

/** Z divočiny na kraj základny oběti a dál na místo, kde se smečka usadí. */
function place(state: GameState, target: number | null): Place | null {
  if (state.nature!.mapType === 'islands') return null // vyjde i na jednom ostrově, ale tam nepatří
  const base = target === null ? undefined : baseOf(state, target)
  if (!base) return null
  const { size } = state.map
  const halls = state.entities.filter((e) => e.kind === 'townCenter')
  const wild = (at: Vec): boolean => dist(base, at) >= PACK.edge && halls.every((h) => dist(h, at) >= CLEAR)
  const ground = groundOf(state.map, -1)
  const edge = tilesAround(state, base, PACK.edge + 1.5).filter((t) => wild(t) && walkable(ground, t.x, t.y))
  if (!edge.length) return null
  const label = regionsFor(state, -1, false)
  const owned = state.entities.filter((e) => e.owner >= 0)
  const [least, most] = PACK.legs
  for (let i = 0; i < TRIES; i++) {
    const pass = pick(state, edge)
    const home = label[pass.y * size + pass.x]
    const legs = tilesAround(state, pass, most).filter((t) => dist(t, pass) >= least && label[t.y * size + t.x] === home && wild(t))
    // smečka se nesmí objevit nikomu pod nohama
    const unseen = legs.filter((t) => owned.every((e) => dist(e, t) > PACK.unseen))
    if (!unseen.length) continue
    const start = pick(state, unseen)
    const on = legs.filter((t) => dist(t, start) >= PACK.apart)
    if (!on.length) continue
    const to = pick(state, on)
    if (wayTo(state, start, pass, base) && wayTo(state, pass, to, base)) return { at: pass, radius: PACK.radius, path: [start, pass], to }
  }
  return null
}

/** Po varování vlci vyrazí. Dál je vede wildlife.ts. */
function begin(state: GameState, ev: NatureEvent): void {
  const [start, pass] = ev.path!
  const count = state.nature!.level === 'high' ? PACK.high : PACK.wolves
  const shun = baseOf(state, ev.targets[0])
  for (const wolf of release(state, 'wolf', start, count)) Object.assign(wolf, { route: [pass, ev.to!], shun })
}

export const pack: Rule = { place, begin }
