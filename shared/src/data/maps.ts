import type { AnimalKind } from './animals'
import { MapSize, MapType } from '../match'
import type { StartSpot } from '../types'

/** Kolik čeho na mapě je. Počty mimo základny jsou na malou mapu pro dva, s plochou rostou. */
export interface MapRecipe {
  lakes: number
  forests: number
  forestSize: [number, number] // poloměr
  gold: number
  stone: number
  berries: number
  middleGold: number // dlaždic zlata přesně uprostřed
  base: { wood: number; berries: number; gold: number; stone: number } // dlaždic v každém ložisku u základny
  beach: boolean // písek kolem vody
}

/** Prstenec lesa kolem základny v Aréně, dlaždice od Town Center. */
export function arenaRing({ size, starts }: { size: number; starts: readonly StartSpot[] }): { wall: number; from: number; to: number } {
  const apart = Math.min(...starts.flatMap((a, i) => starts.slice(i + 1).map((b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2))))
  const wall = Math.min(ARENA_WALL[size as MapSize], Math.floor(apart / 2 - 2.5))
  return { wall, from: wall - 0.8, to: wall + 1.2 }
}
export const arenaGate = (wall: number): number => Math.round((wall - 1) * Math.SQRT1_2)
export function arenaWall(wall: number, dx: number, dy: number): boolean {
  const away = Math.round(Math.sqrt(dx * dx + dy * dy))
  const gate = arenaGate(wall)
  const aside = Math.abs(dx - gate)
  if (dx <= 0 || dy <= 0 || aside > 2) return away === wall
  if (aside < 2) return dy === gate
  return away === wall || (away < wall ? dy >= gate : dy <= gate)
}
export const arenaShift = (type: MapType, map: { size: number; starts: readonly StartSpot[] }): number => (type === 'arena' ? arenaRing(map).wall - 12 : 0)

const BASE = { wood: 18, berries: 10, gold: 7, stone: 5 }

export const RECIPES: Record<MapType, MapRecipe> = {
  arabia: { lakes: 2, forests: 10, forestSize: [2, 3], gold: 2, stone: 2, berries: 4, middleGold: 8, base: BASE, beach: false },
  blackForest: { lakes: 0, forests: 0, forestSize: [2, 3], gold: 2, stone: 2, berries: 4, middleGold: 9, base: { ...BASE, berries: 12 }, beach: false },
  goldRush: { lakes: 1, forests: 10, forestSize: [2, 3], gold: 0, stone: 2, berries: 4, middleGold: 34, base: { ...BASE, gold: 3 }, beach: false },
  yucatan: { lakes: 4, forests: 14, forestSize: [2, 4], gold: 2, stone: 2, berries: 7, middleGold: 6, base: { ...BASE, berries: 16 }, beach: true },
  coast: { lakes: 0, forests: 10, forestSize: [2, 3], gold: 2, stone: 2, berries: 4, middleGold: 8, base: BASE, beach: true },
  rivers: { lakes: 0, forests: 10, forestSize: [2, 3], gold: 3, stone: 2, berries: 5, middleGold: 0, base: BASE, beach: false },
  arena: { lakes: 1, forests: 6, forestSize: [2, 3], gold: 3, stone: 3, berries: 4, middleGold: 12, base: { ...BASE, berries: 14 }, beach: false },
  islands: { lakes: 0, forests: 0, forestSize: [2, 3], gold: 0, stone: 0, berries: 0, middleGold: 9, base: { wood: 30, berries: 16, gold: 9, stone: 7 }, beach: true },
}

/** Kolik suroviny je na jedné dlaždici. */
export const TILE_AMOUNT = { wood: 100, food: 125, gold: 400, stone: 250 } as const
export const FISH_AMOUNT = { shore: 200, deep: 225 } as const

/** Zvířata u každé základny: kolik stád po kolika kusech a jak daleko, postupně podle velikosti mapy. */
export interface Herd {
  kind: AnimalKind
  herds: number
  count: number
  ring: PerSize<Ring>
}
type Ring = readonly [number, number]
/** Hodnoty pro 60, 90, 120, 150, 180 a 210, viz sizeStep(). */
type PerSize<T> = readonly [T, T, T, T, T, T]
export const sizeStep = (size: number): number => size / 30 - 2

const NEAR: Herd = { kind: 'sheep', herds: 1, count: 4, ring: [[5, 7], [5, 7], [5, 7], [5, 7], [5, 7], [5, 7]] }
const FAR: Herd = { kind: 'sheep', herds: 2, count: 2, ring: [[9, 14], [11, 18], [13, 22], [13, 24], [14, 26], [15, 28]] }
const DEER: Herd = { kind: 'deer', herds: 1, count: 4, ring: [[10, 15], [12, 18], [14, 22], [14, 24], [15, 26], [16, 28]] }
const BOAR: Herd = { kind: 'boar', herds: 2, count: 1, ring: [[9, 13], [11, 15], [13, 18], [13, 20], [14, 22], [15, 24]] }
const USUAL = [NEAR, BOAR, DEER, FAR]

export const HERDS: Record<MapType, readonly Herd[]> = {
  arabia: USUAL,
  blackForest: [NEAR, { ...BOAR, herds: 3 }, DEER, FAR],
  goldRush: USUAL,
  yucatan: [{ ...NEAR, kind: 'turkey', herds: 2 }, { ...BOAR, herds: 3 }, { ...DEER, herds: 2 }, { ...FAR, kind: 'turkey' }],
  coast: USUAL,
  rivers: USUAL,
  arena: [NEAR, BOAR, { ...DEER, ring: [[16, 20], [18, 24], [22, 30], [22, 32], [24, 34], [26, 36]] }],
  islands: [NEAR, { ...BOAR, herds: 1 }, { ...DEER, count: 3 }, { ...FAR, herds: 1 }],
}

/** Vlků je na celé mapě. */
export const WOLVES: Record<MapType, PerSize<number>> = {
  arabia: [2, 4, 6, 8, 12, 16],
  blackForest: [3, 5, 8, 12, 16, 20],
  goldRush: [3, 6, 9, 12, 16, 20],
  yucatan: [2, 4, 6, 8, 12, 16],
  coast: [0, 2, 4, 6, 8, 10],
  rivers: [2, 4, 6, 8, 12, 16],
  arena: [0, 2, 4, 8, 8, 10],
  islands: [0, 0, 0, 0, 0, 0],
}

/** Kolik hejn je na celé mapě. U břehu na ně dosáhne i vesničan, na hloubku jen loď. */
export const FISH: Partial<Record<MapType, Record<keyof typeof FISH_AMOUNT, PerSize<number>>>> = {
  yucatan: { shore: [8, 16, 28, 44, 64, 88], deep: [0, 0, 0, 0, 0, 0] },
  coast: { shore: [6, 10, 16, 24, 32, 42], deep: [6, 12, 20, 32, 46, 62] },
  rivers: { shore: [6, 12, 20, 32, 44, 58], deep: [0, 0, 0, 0, 0, 0] },
  islands: { shore: [10, 20, 34, 52, 72, 96], deep: [10, 22, 40, 64, 92, 124] },
}

/** Kolik je na mapě relikvií. Na Ostrovech a pro víc než čtyři hráče se dělí mezi základny, každá dostane aspoň jednu. */
export const RELICS: Record<MapSize, number> = { 60: 3, 90: 4, 120: 5, 150: 8, 180: 9, 210: 10 }
export const ARENA_WALL: Record<MapSize, number> = { 60: 17, 90: 18, 120: 20, 150: 21, 180: 23, 210: 24 }
