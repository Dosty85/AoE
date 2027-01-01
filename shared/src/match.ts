// Nastavení zápasu: skládá se v místnosti, server ho pošle klientům a obě strany z něj postaví stejnou mapu.

export type MapType = 'arabia' | 'blackForest' | 'goldRush' | 'yucatan' | 'coast' | 'rivers' | 'arena' | 'islands'
export type MapSize = 60 | 90 | 120 | 150 | 180 | 210
export type Biome = 'temperate' | 'autumn' | 'mediterranean' | 'jungle' | 'snow'
export type Difficulty = 'beginner' | 'easy' | 'medium' | 'hard'
export type CivId = string // seznam národů je v civs.ts

export const MAX_PLAYERS = 8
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

export const MAP_SIZES: Record<MapSize, string> = { 60: 'Malá', 90: 'Střední', 120: 'Velká', 150: 'Obrovská', 180: 'Gigantická', 210: 'Kolosální' }

/** Víc hráčů, než má mapa rohů: další základny leží uprostřed stran. */
export const isCrowded = (players: number): boolean => players > 4

/** Nejmenší mapa, na kterou se hráči vejdou. Temný les potřebuje víc, jinak se slije do jedné mýtiny. */
export function minSize(type: MapType, players: number): MapSize {
  const dense = type === 'blackForest'
  if (isCrowded(players)) return dense ? 150 : 120
  return dense && players > 2 ? 90 : 60
}

/** Kdo hraje s kým. Vybírá zakladatel místnosti. */
export const MODES = {
  ffa: { name: 'Každý sám', hint: 'Všichni proti všem.' },
  two: { name: 'Dva týmy', hint: 'Tým 1 proti Týmu 2. Každý si vybere stranu, tým vyhrává i prohrává spolu.' },
  bots: { name: 'Lidé proti počítačům', hint: 'Všichni lidé jsou jeden tým, počítače druhý.' },
  teams: { name: 'Vlastní týmy', hint: 'Každý si zvolí tým, nebo hraje sám za sebe.' },
} as const
export type Mode = keyof typeof MODES
export type Victory = NonNullable<MatchSettings['victory']>
export const TEAMS = [1, 2, 3, 4] as const
/** Ze kterých týmů se v režimu vybírá. Prázdné = týmy určí režim sám. */
export const teamsIn = (mode: Mode): readonly number[] => (mode === 'two' ? TEAMS.slice(0, 2) : mode === 'teams' ? TEAMS : [])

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

/** Kolik jednotek smí hráč nejvýš mít. */
export const POP_LIMITS = [100, 200, 300] as const
export type PopLimit = (typeof POP_LIMITS)[number]

/** Suroviny na začátku. */
export const STOCKS = {
  standard: { name: 'Standard', goods: { wood: 200, food: 200, gold: 100, stone: 200 } },
  low: { name: 'Nízké', goods: { wood: 100, food: 100, gold: 50, stone: 100 } },
  medium: { name: 'Střední', goods: { wood: 500, food: 500, gold: 300, stone: 300 } },
  high: { name: 'Vysoké', goods: { wood: 1000, food: 1000, gold: 700, stone: 700 } },
} as const
export type Stock = keyof typeof STOCKS

/** V jaké době se začíná. */
export const ERAS = {
  standard: { name: 'Standard', hint: 'Temný věk, dům a kasárna už stojí.' },
  dark: { name: 'Temný věk', hint: 'Jen Town Center a vesničané, dům i kasárna si postavíš.' },
  feudal: { name: 'Feudální věk', hint: 'Všichni začínají ve feudálním věku.' },
  castle: { name: 'Hradní věk', hint: 'Všichni začínají v hradním věku.' },
  imperial: { name: 'Imperiální věk', hint: 'Všichni začínají v imperiálním věku.' },
  postImperial: { name: 'Post-Imperial', hint: 'Imperiální věk a všechno už vyzkoumané.' },
} as const
export type Era = keyof typeof ERAS

/** Jak často do zápasu zasahuje příroda. Co z voleb plyne, říká místnost větou, viz client/src/ui/natureText.ts. */
export const NATURES = {
  off: { name: 'Žádné' },
  low: { name: 'Občas' },
  medium: { name: 'Často' },
  high: { name: 'Velmi často' },
} as const
export type NatureLevel = keyof typeof NATURES

/** Jaká je příroda a jaké jsou legendy. */
export const MOODS = {
  both: { name: 'Dobré i škodlivé' },
  good: { name: 'Jen dobré' },
  harsh: { name: 'Jen škodlivé' },
  show: { name: 'Jen na pohled' },
} as const
export type Mood = keyof typeof MOODS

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
  pop?: PopLimit // chybí = 200
  stock?: Stock // chybí = standard
  era?: Era // chybí = standard
  allTechs?: boolean // všichni mají celý společný strom a žádné bonusy národů
  nature?: NatureLevel // chybí = off
  legends?: boolean
  mood?: Mood // chybí = obojí
}

export const PLAYER_COLORS = [0x2456c8, 0xc4261d, 0x2f9e44, 0xe8c11c, 0x18a5a5, 0x8e3bb8, 0x8a8f98, 0xe8751a] as const

export function defaultSettings(over: Partial<MatchSettings> = {}): MatchSettings {
  return {
    seed: 12345,
    mapType: 'arabia',
    size: 60,
    players: [
      { name: 'Hráč 1', civ: 'britons', color: 0, bot: null },
      { name: 'Hráč 2', civ: 'franks', color: 1, bot: null },
    ],
    ...over,
  }
}
