// Nastavení zápasu: skládá se v místnosti, server ho pošle klientům a obě strany z něj postaví stejnou mapu.

export type MapType = 'arabia' | 'blackForest' | 'goldRush' | 'yucatan' | 'coast' | 'rivers' | 'arena' | 'islands'
export type MapSize = 48 | 72 | 96
export type Biome = 'temperate' | 'autumn' | 'mediterranean' | 'jungle' | 'snow'
export type Difficulty = 'beginner' | 'easy' | 'medium' | 'hard'
export type CivId = string // seznam národů je v civs.ts

export const MAX_PLAYERS = 4
export const MAX_NAME = 20

/** `apart` = mezi základnami nevede cesta po souši. */
export const MAPS: Record<MapType, { name: string; hint: string; biome: Biome; naval: boolean; apart?: boolean }> = {
  arabia: { name: 'Arábie', hint: 'Otevřená pláň, útočí se brzy.', biome: 'mediterranean', naval: false },
  blackForest: { name: 'Temný les', hint: 'Husté lesy a pár úzkých průchodů.', biome: 'temperate', naval: false },
  goldRush: { name: 'Zlatá horečka', hint: 'Většina zlata leží uprostřed.', biome: 'autumn', naval: false },
  yucatan: { name: 'Yucatán', hint: 'Džungle, laguny a hodně jídla.', biome: 'jungle', naval: false },
  coast: { name: 'Pobřeží', hint: 'Souš a moře s rybami podél jedné strany.', biome: 'mediterranean', naval: true },
  rivers: { name: 'Řeky', hint: 'Základny dělí řeky s brody.', biome: 'temperate', naval: false },
  arena: { name: 'Aréna', hint: 'Každý začíná za lesem a hradbou se dvěma branami.', biome: 'autumn', naval: false },
  islands: { name: 'Ostrovy', hint: 'Každý má svůj ostrov, bez lodí se nikam nedostane.', biome: 'jungle', naval: true, apart: true },
}

export const MAP_SIZES: Record<MapSize, string> = { 48: 'Malá', 72: 'Střední', 96: 'Velká' }

/** Nejmenší mapa, na kterou se hráči vejdou. Temný les by se pro víc než dva slil do jedné mýtiny. */
export function minSize(type: MapType, players: number): MapSize {
  return type === 'blackForest' && players > 2 ? 72 : 48
}

/** Kdo hraje s kým. Vybírá zakladatel místnosti. */
export const MODES = {
  ffa: { name: 'Každý sám', hint: 'Všichni proti všem.' },
  duos: { name: '2 na 2', hint: 'Dvě dvojice, vyhrávají i prohrávají spolu.' },
  bots: { name: 'Lidé proti počítačům', hint: 'Všichni lidé jsou jeden tým, počítače druhý.' },
  teams: { name: 'Vlastní týmy', hint: 'Každý si zvolí tým, nebo hraje sám za sebe.' },
  free: { name: 'Volná diplomacie', hint: 'Spojenectví a války se domlouvají až ve hře.' },
} as const
export type Mode = keyof typeof MODES
export type Victory = NonNullable<MatchSettings['victory']>
export const TEAMS = [1, 2] as const

/** Co hráči z mapy znají na začátku. */
export const FOGS = {
  hidden: { name: 'Neznámá mapa', hint: 'Krajina je černá, dokud ji někdo neprozkoumá.' },
  explored: { name: 'Známý terén', hint: 'Krajina je vidět celá, soupeř jen v dohledu tvých lidí.' },
  revealed: { name: 'Všechno odkryté', hint: 'Bez mlhy, všichni vidí všechno.' },
} as const
export type FogMode = keyof typeof FOGS

/** Kolik herních sekund uběhne za skutečnou. Pravidla ani výsledek se tím nemění. */
export const SPEEDS = {
  calm: { name: 'Velmi pomalá', rate: 0.5 },
  slow: { name: 'Pomalá', rate: 0.75 },
  normal: { name: 'Běžná', rate: 1 },
  fast: { name: 'Rychlá', rate: 1.5 },
  turbo: { name: 'Velmi rychlá', rate: 2 },
} as const
export type Speed = keyof typeof SPEEDS
export const rateOf = ({ speed = 'normal' }: MatchSettings): number => SPEEDS[speed].rate

export interface PlayerSetup {
  name: string
  civ: CivId
  color: number // 0–7, index do PLAYER_COLORS
  bot: Difficulty | null // null = člověk
}

export interface MatchSettings {
  seed: number
  mapType: MapType
  size: MapSize
  players: PlayerSetup[] // pořadí = index hráče ve hře
  wonders?: boolean // dá se vyhrát i divem světa
  teams?: (number | null)[] // index hráče -> tým, null = sám za sebe
  diplomacy?: 'locked' | 'free' // mění se vztahy za hry? Chybí = ne
  victory?: 'shared' | 'single' // vyhrají i spojenci? Chybí = ano
  fog?: FogMode // chybí = neznámá mapa
  speed?: Speed // chybí = běžná
}

export const PLAYER_COLORS = [0x2456c8, 0xc4261d, 0x2f9e44, 0xe8c11c, 0x18a5a5, 0x8e3bb8, 0x8a8f98, 0xe8751a] as const

export function defaultSettings(over: Partial<MatchSettings> = {}): MatchSettings {
  return {
    seed: 12345,
    mapType: 'arabia',
    size: 48,
    players: [
      { name: 'Hráč 1', civ: 'britons', color: 0, bot: null },
      { name: 'Hráč 2', civ: 'franks', color: 1, bot: null },
    ],
    ...over,
  }
}
