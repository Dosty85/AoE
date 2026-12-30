import { SIM_HZ } from '@shared/constants'
import { EVERYWHERE, MARK_AHEAD, NatureKind } from '@shared/data/nature'
import type { SeenEvent } from '@shared/sim/nature'
import type { FogLook } from '@shared/sim/nature/fog'
import { funnelAt } from '@shared/sim/nature/tornado'
import type { GameState, Vec } from '@shared/sim/state'
import { GameMap, tileAt } from '@shared/types'
import { hash } from './scatter'
import { isTwister } from './tornado'

// Počasí z událostí přírody. Čisté funkce bez PixiJS, kreslí je game/nature.ts.

/** Jak silné počasí je, všechno 0–1. */
export interface WeatherLook {
  dark: number
  rain: number
  fog: number
  sand: number
  rainbow: number
  pour: number // liják, přidává se k dešti
}

const NONE: readonly never[] = []

/** Události, podle kterých se kreslí a hraje počasí. Po zápase žádné, stav zamrzne a jinak by pršelo dál. */
export function skyEvents({ over, seenEvents, tick }: Pick<GameState, 'over' | 'seenEvents' | 'tick'>): readonly SeenEvent[] {
  if (over) return NONE
  // místo tornáda jde s ním, server ho neposílá pořád znovu
  return seenEvents.some(isTwister) ? seenEvents.map((e) => (isTwister(e) ? { ...e, at: funnelAt(e, tick) } : e)) : seenEvents
}

const EASE = 5 * SIM_HZ // tak dlouho počasí doznívá, a když nemá varování, i nabíhá
const FADE = 12 // tolik dlaždic za kruhem už počasí není

/** Co která událost dělá s počasím. Mlha podle mapy. */
const LOOKS: Partial<Record<NatureKind, readonly (keyof WeatherLook)[]>> = { storm: ['dark', 'rain'], tornado: ['dark'], rainbow: ['rainbow'] }
const FOGS: Record<FogLook, readonly (keyof WeatherLook)[]> = { mist: ['fog'], sand: ['sand'], rain: ['dark', 'rain', 'pour'] }

export const clear = (): WeatherLook => ({ dark: 0, rain: 0, fog: 0, sand: 0, rainbow: 0, pour: 0 })

/** Jak je událost právě silná: nabíhá po dobu varování, v posledních sekundách doznívá. */
const strength = ({ start, on, until }: SeenEvent, tick: number): number =>
  Math.max(0, Math.min(1, (tick - start) / (on > start ? on - start : EASE), (until - tick) / EASE))

/** 1 v kruhu události, kousek za ním 0. Bez místa je počasí jinde, u mlhy a duhy na místě nezáleží. */
export function nearness({ kind, at, radius = 0 }: SeenEvent, eye: Vec): number {
  if (EVERYWHERE.has(kind)) return 1
  return at ? Math.max(0, Math.min(1, 1 - (Math.hypot(eye.x - at.x, eye.y - at.y) - radius) / FADE)) : 0
}

/**
 * Počasí tam, kam se hráč dívá (`eye` v dlaždicích), bez `eye` všude. Víc událostí se nesčítá, platí nejsilnější.
 * `out` se přepíše a vrátí, ať se v každém snímku nevyrábí nový objekt. `mist` = čím je na téhle mapě mlha.
 */
export function weatherOf(events: readonly SeenEvent[], tick: number, eye?: Vec, out = clear(), mist: FogLook = 'mist'): WeatherLook {
  out.dark = out.rain = out.fog = out.sand = out.rainbow = out.pour = 0
  for (const e of events) {
    const looks = e.kind === 'fog' ? FOGS[mist] : LOOKS[e.kind]
    if (!looks) continue
    const v = strength(e, tick) * (eye ? nearness(e, eye) : 1)
    for (const k of looks) out[k] = Math.max(out[k], v)
  }
  return out
}

const FLASH_GAP = 2 // s, častější blikání přes celou obrazovku je nebezpečné
const FLASH_FADE = 0.35 // s

/** Záblesk přes celou obrazovku. Čas `now` je skutečný v sekundách, ne herní: zrychlená hra nesmí blikat častěji. */
export class Flash {
  private last = -Infinity
  private power = 0

  /** Uhodilo, `power` 0–1 podle toho, jak blízko. `on` = má je hráč zapnuté? */
  strike(now: number, power: number, on: boolean): void {
    if (!on || power <= 0 || now - this.last < FLASH_GAP) return
    this.last = now
    this.power = power
  }

  level(now: number): number {
    return this.power * Math.max(0, 1 - (now - this.last) / FLASH_FADE) ** 2
  }
}

type Mark = NonNullable<SeenEvent['marks']>[number]

const AHEAD = MARK_AHEAD * SIM_HZ
const BOLT = 0.6 * SIM_HZ // jak dlouho je blesk vidět
const SCAR = 20 * SIM_HZ // za jak dlouho vybledne spálená zem

/** Jaký díl varování zbývá do úderu, 0 = už uhodilo. */
export const warnLeft = ({ at }: Mark, tick: number): number => Math.max(0, Math.min(1, (at - tick) / AHEAD))

/** Jak silně blesk ještě svítí. */
export const boltLight = ({ at }: Mark, tick: number): number => (tick < at ? 0 : Math.max(0, 1 - (tick - at) / BOLT) ** 2)

/** Uhodil blesk od kroku `before` a ještě svítí? Co uhodilo před připojením nebo na pozadí, už neblýská. */
export const justFell = (m: Mark, before: number, tick: number): boolean => before >= 0 && m.at > before && boltLight(m, tick) > 0

/** Jak tmavá je spálená zem. Zmizí nejpozději s bouřkou. */
export const scorch = ({ at }: Mark, tick: number, until: number): number =>
  tick < at ? 0 : Math.max(0, Math.min(1, 1 - (tick - at) / SCAR, (until - tick) / EASE))

const HEIGHT = 900 // px, odkud blesk padá
const JOINTS = 14

/** Lomené čáry blesku v px vůči místu úderu: hlavní shora až na zem a dvě odbočky. */
export function boltLines(seed: number): Vec[][] {
  const main = Array.from({ length: JOINTS + 1 }, (_, i): Vec => {
    const left = 1 - i / JOINTS // u země se blesk sbíhá do místa úderu
    return { x: left ? (hash(i, seed, 71) - 0.5) * 90 * Math.min(1, left * 3) + left * (hash(0, seed, 72) - 0.5) * 260 : 0, y: left ? -HEIGHT * left : 0 }
  })
  const fork = (from: number, side: number): Vec[] =>
    Array.from({ length: 5 }, (_, i) => ({ x: main[from].x + side * i * (18 + 22 * hash(i, seed, 73 + from)), y: main[from].y + i * 38 }))
  const side = hash(1, seed, 72) < 0.5 ? -1 : 1
  return [main, fork(5, side), fork(9, -side)]
}

export const DROPS = 220
export const POUR = 380 // o tolik víc v lijáku

/** Kolik kapek padá. Při omezených animacích žádná, déšť pak poznáš jen podle šera. */
export const raindrops = (rain: number, still: boolean, pour = 0): number => (still ? 0 : Math.round(rain * DROPS + pour * POUR))

/** Které stromy právě hoří. Pokácený už ne. */
export function burningTrees(events: readonly SeenEvent[], map: GameMap): readonly Vec[] {
  let trees: readonly Vec[] = NONE
  for (const { kind, marks } of events) {
    if (kind === 'fire' && marks) trees = [...trees, ...marks.filter(({ x, y }) => tileAt(map, x, y)?.resource === 'wood')]
  }
  return trees
}
