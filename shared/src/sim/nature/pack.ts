import { ARRIVE, CLEAR, PACK } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { labelRegions, walkable } from '../pathfinding'
import { dist } from '../shots'
import type { GameState, Vec } from '../state'
import { pick } from './luck'
import { probe, release, skirting, tilesAround } from './places'

const TRIES = 20 // míst u základny, než se to vzdá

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
  const owned = state.entities.filter((e) => e.owner >= 0)
  // cesta mezi dlaždicemi stejné oblasti vede kolem základen, hledat ji není potřeba
  const label = labelRegions(skirting(state, base))
  const area = (at: Vec): number => label[at.y * size + at.x]
  const edge = tilesAround(state, base, PACK.edge + 1.5).filter(area)
  if (!edge.length) return null
  for (let i = 0; i < TRIES; i++) {
    const pass = pick(state, edge)
    const leg = (at: Vec): boolean => area(at) === area(pass)
    // smečka se nesmí objevit nikomu pod nohama
    const start = probe(state, pass, PACK.legs, (at) => leg(at) && owned.every((e) => dist(e, at) > PACK.unseen))
    // usadí se už ARRIVE dlaždic před cílem
    const settles = (at: Vec): boolean => halls.every((h) => dist(h, at) >= CLEAR + ARRIVE)
    const to = start && probe(state, pass, PACK.legs, (at) => leg(at) && dist(at, start) >= PACK.apart && settles(at))
    if (start && to) return { at: pass, radius: PACK.radius, path: [start, pass], to }
  }
  return null
}

/** Po varování vlci vyrazí. Dál je vede wildlife.ts. */
function begin(state: GameState, ev: NatureEvent): void {
  const [start, pass] = ev.path!
  const count = state.nature!.level === 'high' ? PACK.high : PACK.wolves
  const shun = baseOf(state, ev.targets[0])
  const open = skirting(state, shun)
  for (const wolf of release(state, 'wolf', start, count, (t) => walkable(open, t.x, t.y))) Object.assign(wolf, { route: [pass, ev.to!], shun })
}

export const pack: Rule = { place, begin }
