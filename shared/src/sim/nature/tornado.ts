import { SIM_HZ } from '../../constants'
import { NATURE, TORNADO } from '../../data/nature'
import type { NatureEvent, Place, Rule } from '../nature'
import { dist } from '../shots'
import { Entity, GameState, Vec, footprintDist, isAnimal, isUnit } from '../state'
import { afloat } from '../water'
import { staysPut } from '../wild'
import { fling, harm, isSacred } from './harm'
import { chance } from './luck'
import { baseOf } from './places'

const TRIES = 60 // drah, než se to vzdá
const FULL = NATURE.tornado.lasts * TORNADO.speed // tolik dlaždic ujde
const CROSS = 1.1 // na malé mapě stačí tolik jejích stran, ať tam nevede pokaždé stejně

/** Nejbližší místo na lomené čáře: kde je, jak daleko od `p` a kolik dlaždic od začátku čáry. */
export function closest(path: readonly Vec[], p: Vec): { at: Vec; gap: number; far: number } {
  let best = { at: path[0], gap: dist(path[0], p), far: 0 }
  let done = 0
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const long = dist(a, b)
    const t = long ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / long ** 2)) : 0
    const at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    const gap = dist(at, p)
    if (gap < best.gap) best = { at, gap, far: done + long * t }
    done += long
  }
  return best
}

/** Zbytek čáry po prvních `far` dlaždicích. */
function rest(path: readonly Vec[], far: number): Vec[] {
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]]
    const long = dist(a, b)
    if (far < long) return [{ x: a.x + ((b.x - a.x) * far) / long, y: a.y + ((b.y - a.y) * far) / long }, ...path.slice(i)]
    far -= long
  }
  return path.slice(-1)
}

/** Kudy tornádo v kroku `tick` ještě půjde, první bod je, kde právě je. Během varování celá dráha. */
export const wayAhead = ({ path, on }: Pick<NatureEvent, 'path' | 'on'>, tick: number): Vec[] =>
  rest(path!, (Math.max(0, tick - on) / SIM_HZ) * TORNADO.speed)

/** Kde se právě dotýká země. */
export const funnelAt = (ev: Pick<NatureEvent, 'path' | 'on'>, tick: number): Vec => wayAhead(ev, tick)[0]

/** Náhodný mírný oblouk od kraje mapy kolem `base`, nejdál FULL dlaždic. Null = od kraje je to k ní moc daleko. */
function drawPath(state: GameState, base: Vec): Vec[] | null {
  const last = state.map.size - 1
  const inMap = ({ x, y }: Vec): boolean => x >= 0 && y >= 0 && x <= last && y <= last
  const [least, most] = TORNADO.pass
  const turn = chance(state) * 2 * Math.PI
  const away = least + chance(state) * (most - least)
  const pass = { x: base.x + Math.cos(turn) * away, y: base.y + Math.sin(turn) * away }
  if (!inMap(pass)) return null
  const heading = turn + (chance(state) < 0.5 ? 1 : -1) * (Math.PI / 2) // kolem základny, ne k ní
  const bend = (2 * chance(state) - 1) * TORNADO.bend
  /** Po dlaždici tam (1), nebo zpátky (-1), dokud neskončí mapa. */
  const walk = (way: 1 | -1, tiles: number): Vec[] => {
    const out: Vec[] = []
    let at = pass
    for (let i = 1; i <= tiles; i++) {
      const h = heading + way * bend * i
      at = { x: at.x + way * Math.cos(h), y: at.y + way * Math.sin(h) }
      if (!inMap(at)) break
      out.push(at)
    }
    return out
  }
  const before = walk(-1, FULL)
  if (before.length >= FULL) return null
  const all = [...before.reverse(), pass, ...walk(1, FULL + 1 - before.length)]
  return all.filter((_, i) => i % TORNADO.leg === 0 || i === all.length - 1)
}

/** Kolem základny oběti, od každého Town Center aspoň `hall` dlaždic. Z malé mapy vyjde dřív než za 40 s. */
function place(state: GameState, target: number | null): Place | null {
  const base = target === null ? undefined : baseOf(state, target)
  if (!base) return null
  const halls = state.entities.filter((e) => e.kind === 'townCenter')
  const [least, most] = TORNADO.pass
  const enough = Math.min(FULL, CROSS * state.map.size)
  let best: { path: Vec[]; at: Vec; long: number } | null = null
  for (let i = 0; i < TRIES && !(best && best.long >= enough); i++) {
    const path = drawPath(state, base)
    if (!path) continue
    const { at, gap } = closest(path, base)
    if (gap < least || gap > most || halls.some((h) => closest(path, h).gap < TORNADO.hall)) continue
    const long = closest(path, path[path.length - 1]).far
    if (!best || long > best.long) best = { path, at, long }
  }
  if (!best) return null
  const { path, at, long } = best
  const on = state.tick + NATURE.tornado.warn * SIM_HZ
  return { at, radius: TORNADO.reach, path, until: on + Math.ceil((Math.min(long, FULL) / TORNADO.speed) * SIM_HZ) }
}

/** Co trychtýř potká, to zasáhne jednou. Koho odhodí, ten chvíli leží. Loď v chapadlech zůstane, kde je. */
function hit(state: GameState, ev: NatureEvent, e: Entity): void {
  if (!isUnit(e.kind)) return harm(state, ev, e, TORNADO.building * e.maxHp)
  harm(state, ev, e, afloat(e.kind) ? TORNADO.ship * e.maxHp : TORNADO.hit)
  if (e.hp <= 0) return
  e.stun = Math.max(e.stun, TORNADO.stun)
  fling(state, e, TORNADO.toss)
}

function tick(state: GameState, ev: NatureEvent): void {
  if (ev.show) return
  const at = funnelAt(ev, state.tick)
  const done = (ev.ids ??= [])
  for (const e of state.entities) {
    if (footprintDist(e, at.x, at.y) > TORNADO.reach || e.hp <= 0 || done.includes(e.id)) continue
    if (isAnimal(e.kind) || isSacred(e) || (staysPut(e) && e.heldBy === null)) continue
    done.push(e.id)
    hit(state, ev, e)
  }
}

export const tornado: Rule = { place, tick }
