import { SIM_HZ } from '../../constants'
import { EntityDef } from '../../data/defs'
import { GameMap, MapTile } from '../../types'
import { isFarm } from '../farm'
import { eventsFor } from '../nature/events'
import { Ground, groundOf } from '../pathfinding'
import { exploredPercent, knowsLand, knownCleared, secretlyGrown, seesTile } from '../sight'
import { Entity, GameState, defOf, entityById, isAnimal, isUnit } from '../state'
import { defFor } from '../stats'
import { natureOf } from '../wildlife'
import { BotMemory, memoryOf } from './memory'

// Co počítač ví o tom, na co zrovna nevidí. Platí pro něj totéž co pro člověka: budovy si pamatuje mlha,
// jednotky si pamatuje sám a neprozkoumaný terén si představuje průchozí.

const FADES = 90 * SIM_HZ // kroků, po které počítá s jednotkou, kterou ztratil z očí

/** Hodnoty jednotky nebo budovy. O té, na kterou nevidí, zná jen základ, ne soupeřova vylepšení. */
export const statsOf = (state: GameState, e: Entity): EntityDef => (entityById(state, e.id) === e ? defFor(state, e) : defOf(e.kind))

/** Uloží si, koho právě vidí, a vrátí ty, kdo mu před chvílí zmizeli z očí. */
export function lastSeen(state: GameState, me: number, mem: BotMemory, foes: readonly Entity[]): Entity[] {
  const now = new Set<number>()
  for (const f of foes) {
    if (!isUnit(f.kind)) continue
    now.add(f.id)
    mem.met.set(f.id, { unit: { ...f }, at: state.tick })
  }
  const out: Entity[] = []
  for (const [id, { unit, at }] of mem.met) {
    if (now.has(id)) continue
    // vidí na místo, kde stál, a on tam není
    if (state.tick - at > FADES || seesTile(state, me, Math.round(unit.x), Math.round(unit.y))) mem.met.delete(id)
    else out.push(unit)
  }
  return out
}

const PACK_AREA = 12 // jak daleko od ohlášeného místa patří vlk ke smečce

/** Vidění nepřátelé bez hráče. Z vlků jen smečka z události a ten, kdo zrovna kouše, a bez přírody (`nature`) žádný, to je obyčejná zvěř. */
export function wildSeen(state: GameState, me: number, seen: readonly Entity[], nature: boolean): Entity[] {
  const roams = (e: Entity): boolean => e.owner < 0 && e.hp > 0 && !e.neutral && isUnit(e.kind)
  const wild = seen.filter((e) => roams(e) && (!isAnimal(e.kind) || (nature && natureOf(e) === 'hunter')))
  if (!wild.some((e) => isAnimal(e.kind))) return wild
  const packs = eventsFor(state, me).flatMap((ev) => (ev.kind === 'pack' && ev.at ? [ev.at] : []))
  return wild.filter((e) => !isAnimal(e.kind) || e.act === 'fight' || packs.some((at) => Math.hypot(e.x - at.x, e.y - at.y) <= PACK_AREA))
}

/** Jednotky, které viděl před chvílí a teď na ně nevidí. */
export function remembered(state: GameState, me: number, seen: readonly Entity[]): Entity[] {
  const now = new Set(seen.map((e) => e.id))
  return [...memoryOf(state, me).met].filter(([id, { at }]) => !now.has(id) && state.tick - at <= FADES).map(([, { unit }]) => unit)
}

const FIRST = 150 // s, kdy soupeři obvykle začínají cvičit vojsko
const PACE = 8 // s na jednoho vojáka
const MOST = 25 // víc neviděných vojáků nepředpokládá

/** Kolik vojáků asi soupeř má, když do jeho základny není vidět. Bez mlhy se nehádá. */
export const usualArmy = (state: GameState): number =>
  !state.fog || state.fog.mode === 'revealed' ? 0 : Math.max(0, Math.min(MOST, Math.floor((state.tick / SIM_HZ - FIRST) / PACE)))

const OPEN: MapTile = { terrain: 'grass', resource: null, amount: 0, blocked: false }

const DEEP: MapTile = { terrain: 'water', resource: null, amount: 0, blocked: true }
const ISLE = 0.24 // jak daleko od základny si ve tmě představuje souš, díl velikosti mapy

const coasts = new WeakMap<GameMap, Uint8Array>()

/** Kde si mezi ostrovy v neprozkoumaném místě představuje souš: u základen. Jinde moře. */
function coastOf(map: GameMap): Uint8Array {
  let land = coasts.get(map)
  if (!land) {
    const { size, starts } = map
    coasts.set(map, (land = new Uint8Array(size * size)))
    for (let i = 0; i < land.length; i++) land[i] = +starts.some((s) => (s.x - (i % size)) ** 2 + (s.y - Math.floor(i / size)) ** 2 <= (ISLE * size) ** 2)
  }
  return land
}

/** Mapa, jak ji hráč zná: neprozkoumané místo je volná tráva a o cizí stavbě, kterou neviděl, neví. `apart` = základny dělí moře. */
export function knownGround(state: GameState, me: number, known: readonly Entity[], apart = false): Ground {
  const real = groundOf(state.map, me)
  if (!state.fog) return real
  const { size } = real
  const tiles = real.tiles.slice()
  if (!knowsLand(state, me)) {
    const { explored } = state.fog
    const land = apart ? coastOf(state.map) : null
    for (let i = 0; i < tiles.length; i++) if (!((explored[i] >> me) & 1)) tiles[i] = !land || land[i] ? OPEN : DEEP
  }
  const cover = (b: Entity, change: (t: MapTile) => MapTile): void => {
    for (let y = b.y - b.radius; y <= b.y + b.radius; y++) {
      for (let x = b.x - b.radius; x <= b.x + b.radius; x++) tiles[y * size + x] = change(tiles[y * size + x])
    }
  }
  const ids = new Set(known.map((e) => e.id))
  for (const e of state.entities) {
    if (!isUnit(e.kind) && e.owner !== me && !ids.has(e.id)) cover(e, (t) => ({ terrain: t.terrain, resource: null, amount: 0, blocked: false }))
  }
  // budova, o jejímž zboření ještě neví, mu pořád stojí v cestě
  for (const e of known) if (!isUnit(e.kind) && !isFarm(e) && !entityById(state, e.id)) cover(e, (t) => ({ ...t, blocked: true }))
  // o ložisku, které přibylo za hry a neviděl ho, neví, ani když je už zase pryč
  const secret = new Set(state.fog.grown.map((g) => g.tile).filter((i) => secretlyGrown(state, me, i % size, Math.floor(i / size))))
  for (const i of secret) if (tiles[i].resource) tiles[i] = { terrain: tiles[i].terrain, resource: null, amount: 0, blocked: false }
  const told = new Set(knownCleared(state, me))
  for (const i of state.fog.cleared) if (!told.has(i) && !secret.has(i) && tiles[i] !== OPEN && tiles[i] !== DEEP) tiles[i] = { ...tiles[i], blocked: true }
  return { ...real, tiles }
}

const LEAST = 25 // %, z menšího kousku mapy se na zbytek nedá usuzovat

/** Kolikrát víc surovin asi na mapě je, než kolik jich zatím našel. */
export const guess = (state: GameState, me: number): number =>
  state.fog?.mode === 'hidden' ? 100 / Math.max(LEAST, exploredPercent(state, me)) : 1
