import { SIM_HZ } from '../../constants'
import { UNITS } from '../../data/units'
import { Difficulty } from '../../match'
import { tileAt } from '../../types'
import { groundOf, labelRegions } from '../pathfinding'
import { isExplored } from '../sight'
import { Entity, EntityKind, Vec, footprintDist, isUnit } from '../state'
import { defFor } from '../stats'
import { afloat, onShore } from '../water'
import type { SeaMemory } from './memory'
import { covered, terrain } from './ground'
import { isCenter, isFighter } from './roles'
import { lost, visited } from './scout'
import { View, dist, once } from './view'

// Co počítač ví o moři: kde jsou ostrovy, jeho lodě a kde se dá přistát.

/** Jak která obtížnost používá vodu. */
export interface SeaProfile {
  dockAt: number // při kolika vesničanech staví přístav
  docks: number // nejvýš přístavů
  fishers: number // nejvýš rybářských lodí
  navy: number // kolik válečných lodí chce
  transports: number // kolika loděmi naráz vozí vojsko
  scoutAt: number // s, kdy pošle loď hledat nepřítele
  raids: boolean // válečné lodě samy útočí na cizí přístavy
}

const SEA: Record<Difficulty, SeaProfile> = {
  beginner: { dockAt: 9, docks: 1, fishers: 1, navy: 0, transports: 1, scoutAt: 600, raids: false },
  easy: { dockAt: 12, docks: 1, fishers: 2, navy: 1, transports: 1, scoutAt: 330, raids: false },
  medium: { dockAt: 12, docks: 1, fishers: 5, navy: 4, transports: 2, scoutAt: 210, raids: false },
  hard: { dockAt: 10, docks: 2, fishers: 10, navy: 8, transports: 2, scoutAt: 150, raids: true },
}
export const seaProfile = (v: View): SeaProfile => SEA[v.level]

// ---- lodě ----
export const isFisher = (k: EntityKind): boolean => isUnit(k) && !!UNITS[k].fisher
export const isTransport = (k: EntityKind): boolean => afloat(k) && isUnit(k) && UNITS[k].garrison > 0
export const isWarship = (k: EntityKind): boolean => afloat(k) && isUnit(k) && !!UNITS[k].attack

export const ships = (v: View, test: (k: EntityKind) => boolean): Entity[] => v.seen.filter((e) => e.owner === v.me && e.hp > 0 && afloat(e.kind) && test(e.kind))
export const docks = (v: View): Entity[] => once(v, 'docks', () => v.built.filter((b) => onShore(b.kind)))

/** Cizí válečné lodě, které právě vidí. */
export const pirates = (v: View): Entity[] => once(v, 'pirates', () => v.foes.filter((f) => isWarship(f.kind)))

/** Dostřelí na místo některá cizí loď, nebo tam za chvíli bude? */
export const raided = (v: View, at: Vec, spare = 3): boolean => pirates(v).some((p) => dist(p, at) < (defFor(v.state, p).attack?.range ?? 0) + spare)

// ---- moře a ostrovy ----
const SEA_KEEP = 3 * SIM_HZ // kroků, po které platí přehled moře
/** Mapa, jak ji vidí loď. */
export const seaMap = (v: View) => once(v, 'sea', () => groundOf(terrain(v), v.me, true))

/** Hlavní moře: dlaždice největší souvislé vody. */
export function openSea(v: View): (x: number, y: number) => boolean {
  const { size } = v.state.map
  const { label, id } = mainSea(v)
  return (x, y) => x >= 0 && y >= 0 && x < size && y < size && label[y * size + x] === id
}

function mainSea(v: View): NonNullable<SeaMemory['main']> {
  const { sea } = v.mem
  if (sea.main && sea.main.until > v.state.tick) return sea.main
  const label = labelRegions(seaMap(v))
  const area = new Map<number, number>()
  for (const l of label) if (l) area.set(l, (area.get(l) ?? 0) + 1)
  const [id] = [...area].reduce((a, b) => (b[1] > a[1] ? b : a), [-1, 0])
  return (sea.main = { label, id, until: v.state.tick + SEA_KEEP })
}

function isles(v: View): Uint16Array {
  const { sea } = v.mem
  if (!sea.isles || sea.isles.until <= v.state.tick) sea.isles = { label: labelRegions(terrain(v)), until: v.state.tick + SEA_KEEP }
  return sea.isles.label
}

/** Souše kolem místa. U budovy stojí na okraji, proto se hledá i o kousek dál. */
function islesAt(v: View, at: Vec, reach = 2): Set<number> {
  const label = isles(v)
  const { size } = v.state.map
  const out = new Set<number>()
  for (let y = Math.round(at.y) - reach; y <= at.y + reach; y++)
    for (let x = Math.round(at.x) - reach; x <= at.x + reach; x++) if (tileAt(v.state.map, x, y) && label[y * size + x]) out.add(label[y * size + x])
  return out
}

/** Je jednotka na jiném ostrově než domov? */
export function abroad(v: View, e: Vec): boolean {
  if (!v.apart) return false
  const home = once(v, 'homeIsle', () => islesAt(v, v.home))
  const here = isles(v)[Math.round(e.y) * v.state.map.size + Math.round(e.x)]
  return here ? !home.has(here) : ![...islesAt(v, e, 1)].some((l) => home.has(l))
}

/** Rozdělí jednotky podle ostrovů, největší skupina první. */
export function byIsle(v: View, men: readonly Entity[]): Entity[][] {
  const out = new Map<number, Entity[]>()
  for (const e of men) {
    const [l] = islesAt(v, e, 1)
    out.set(l, [...(out.get(l) ?? []), e])
  }
  return [...out.values()].sort((a, b) => b.length - a.length)
}

// ---- cizí základny ----
export interface Base {
  at: Vec
  foe: number // -1 = neví, čí je
}

/** Kde nepřátelé jsou, nebo kde by mohli být. */
export const bases = (v: View): Base[] =>
  once(v, 'bases', () => {
    const { starts, size } = v.state.map
    const near = (s: Vec) => (e: Entity): boolean => dist(e, s) < size * 0.3
    const centers = v.foes.filter((f) => isCenter(f.kind))
    const out: Base[] = centers.map((c) => ({ at: { x: c.x, y: c.y }, foe: c.owner }))
    starts.forEach((s, i) => {
      if (i === v.me || centers.some(near(s)) || v.friends.some(near(s)) || visited(v, s)) return
      const owner = v.foes.find((f) => !isUnit(f.kind) && near(s)(f))?.owner ?? -1
      if (owner >= 0 || lost(v)) out.push({ at: { x: s.x, y: s.y }, foe: owner })
    })
    // hlavní budova padla nebo stojí jinde: pluje se k nejbližší budově, o které ví
    for (const foe of new Set(v.foes.map((f) => f.owner))) {
      const left = v.foes.filter((f) => f.owner === foe && !isUnit(f.kind))
      if (!left.length || out.some((b) => b.foe === foe)) continue
      const { x, y } = left.reduce((a, b) => (dist(b, v.home) < dist(a, v.home) ? b : a))
      out.push({ at: { x, y }, foe })
    }
    return out
  })

const SITE_KEEP = 5 * SIM_HZ // kroků, po které platí vybrané místo k přistání
const HIDDEN = 7 // dál od cizí hlavní budovy, než na kolik střílí

/** Kde se u základny vylodit: prozkoumaný břeh co nejblíž, ale mimo dostřel. Null = žádný ještě neviděl. */
export function landingSite(v: View, to: Vec): Vec | null {
  const { sites } = v.mem.sea
  const key = `${to.x},${to.y}`
  const old = sites.get(key)
  if (old && old.until > v.state.tick) return old.at
  const at = findLanding(v, to)
  sites.set(key, { at, until: v.state.tick + SITE_KEEP })
  return at
}

function findLanding(v: View, to: Vec): Vec | null {
  const { size } = v.state.map
  const label = isles(v)
  const isle = islesAt(v, to)
  const sea = openSea(v)
  const known = (x: number, y: number): boolean => isExplored(v.state, v.me, x, y)
  const guns = v.foes.filter((f) => !isUnit(f.kind))
  const men = [...v.foes, ...v.recalled].filter((f) => isFighter(f.kind))
  let best: Vec | null = null
  let bs = Infinity
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!isle.has(label[y * size + x]) || !known(x, y)) continue
      let shore = false
      for (let b = -1; b <= 1 && !shore; b++) for (let a = -1; a <= 1; a++) if (sea(x + a, y + b) && known(x + a, y + b)) shore = true
      if (!shore) continue
      const at = { x, y }
      const bad = dist(at, to) < HIDDEN + 2 || covered(v.state, guns, at)
      const score = dist(at, to) + dist(at, v.home) * 0.15 + (bad ? 30 : 0) + men.filter((m) => dist(m, at) < 7).length * 2
      if (score < bs) [best, bs] = [at, score]
    }
  }
  return best
}

/** Volná voda co nejblíž místu, mimo ta, kam se už nejde. */
export function waterNear(v: View, to: Vec, skip: readonly Vec[] = [], apart = 0): Vec | null {
  const { size } = v.state.map
  const sea = openSea(v)
  let best: Vec | null = null
  let bd = Infinity
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = (x - to.x) ** 2 + (y - to.y) ** 2
      if (d >= bd || !sea(x, y) || skip.some((s) => dist(s, { x, y }) < apart)) continue
      bd = d
      best = { x, y }
    }
  }
  return best
}

/** Nejbližší vlastní přístav. */
export const nearestDock = (v: View, at: Vec): Entity | undefined => docks(v).reduce<Entity | undefined>((a, b) => (a && footprintDist(a, at.x, at.y) <= footprintDist(b, at.x, at.y) ? a : b), undefined)
