import type { AnimalKind } from './animals'
import { MapSize, MapType } from '../match'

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

/** Zvířata u každé základny: kolik stád po kolika kusech a jak daleko, postupně pro 48, 72 a 96. */
export interface Herd {
  kind: AnimalKind
  herds: number
  count: number
  ring: readonly [Ring, Ring, Ring]
}
type Ring = readonly [number, number]

const NEAR: Herd = { kind: 'sheep', herds: 1, count: 4, ring: [[5, 7], [5, 7], [5, 7]] }
const FAR: Herd = { kind: 'sheep', herds: 2, count: 2, ring: [[9, 14], [11, 18], [13, 22]] }
const DEER: Herd = { kind: 'deer', herds: 1, count: 4, ring: [[10, 15], [12, 18], [14, 22]] }
const BOAR: Herd = { kind: 'boar', herds: 2, count: 1, ring: [[9, 13], [11, 15], [13, 18]] }
const USUAL = [NEAR, BOAR, DEER, FAR]

export const HERDS: Record<MapType, readonly Herd[]> = {
  arabia: USUAL,
  blackForest: [NEAR, { ...BOAR, herds: 3 }, DEER, FAR],
  goldRush: USUAL,
  yucatan: [{ ...NEAR, kind: 'turkey', herds: 2 }, { ...BOAR, herds: 3 }, { ...DEER, herds: 2 }, { ...FAR, kind: 'turkey' }],
  coast: USUAL,
  rivers: USUAL,
  arena: [NEAR, BOAR, { ...DEER, ring: [[16, 20], [18, 24], [22, 30]] }],
  islands: [NEAR, { ...BOAR, herds: 1 }, { ...DEER, count: 3 }, { ...FAR, herds: 1 }],
}

/** Vlků je na celé mapě. */
export const WOLVES: Record<MapType, PerSize> = {
  arabia: [2, 4, 6],
  blackForest: [3, 5, 8],
  goldRush: [3, 6, 9],
  yucatan: [2, 4, 6],
  coast: [0, 2, 4],
  rivers: [2, 4, 6],
  arena: [0, 2, 4],
  islands: [0, 0, 0],
}
type PerSize = readonly [number, number, number]

/** Kolik hejn je na celé mapě, postupně pro 48, 72 a 96. U břehu na ně dosáhne i vesničan, na hloubku jen loď. */
export const FISH: Partial<Record<MapType, Record<keyof typeof FISH_AMOUNT, readonly [number, number, number]>>> = {
  yucatan: { shore: [8, 16, 28], deep: [0, 0, 0] },
  coast: { shore: [6, 10, 16], deep: [6, 12, 20] },
  rivers: { shore: [6, 12, 20], deep: [0, 0, 0] },
  islands: { shore: [10, 20, 34], deep: [10, 22, 40] },
}

/** Kolik je na mapě relikvií. Na Ostrovech se dělí mezi ostrovy, každý dostane aspoň jednu. */
export const RELICS: Record<MapSize, number> = { 48: 3, 72: 4, 96: 5 }
