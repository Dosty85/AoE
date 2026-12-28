import { BUILDINGS, BUILDING_KINDS, BuildingKind } from './data/buildings'
import { Cost } from './data/defs'
import { UNITS, UNIT_KINDS, UnitKind } from './data/units'

export type { Cost } from './data/defs'

// Izometrická dlaždice: poměr 2:1
export const TILE_W = 128
export const TILE_H = 64

// Velikost mapy (čtvercový grid MAP_SIZE x MAP_SIZE)
export const MAP_SIZE = 48

// Logický tick simulace (Hz) — pevný krok pro deterministické chování
export const SIM_HZ = 20
export const SIM_DT = 1 / SIM_HZ

// ---- ekonomika ----
export const CARRY_CAP = 10 // kolik unese vesničan
export const GATHER_RANGE = 1.6 // vzdálenost ke zdroji pro těžbu
export const DROP_RANGE = 1.8 // vzdálenost k budově pro odložení
export const BASE_POP = 5
export const MAX_POP = 200
export const START = { wood: 200, food: 200, gold: 100, stone: 200 } as const

// ---- stavění ----
export const BUILD_RANGE = 1.5 // vzdálenost stavitele od půdorysu
export const EXTRA_BUILDER = 1 / 3 // o kolik zrychlí stavbu každý další stavitel
export const REPAIR_SLOWDOWN = 4 // oprava z nuly trvá kolikrát déle než stavba
export const REPAIR_COST = 0.5 // oprava z nuly stojí tuhle část ceny

// ---- boj ----
export const LEASH = 12 // jak daleko voják sám od sebe pronásleduje
export const WORKER_LEASH = 4 // napadený vesničan se od práce moc nevzdálí
export const HELP_RANGE = 9 // odkud přijdou nečinní vojáci na pomoc
export const SHOT_SPEED = 9 // dlaždic za sekundu

// ---- pohledy do tabulek v data/, jména a čísla se mění jen tam ----
const pick = <K extends string, V>(kinds: readonly K[], f: (k: K) => V) =>
  Object.fromEntries(kinds.map((k) => [k, f(k)])) as Record<K, V>

export const UNIT_COST: Record<UnitKind, Cost> = pick(UNIT_KINDS, (k) => UNITS[k].cost)
export const TRAIN_TIME: Record<UnitKind, number> = pick(UNIT_KINDS, (k) => UNITS[k].time)
export const BUILDING_COST: Record<BuildingKind, Cost> = pick(BUILDING_KINDS, (k) => BUILDINGS[k].cost)
export const BUILD_TIME: Record<BuildingKind, number> = pick(BUILDING_KINDS, (k) => BUILDINGS[k].time)
export const BUILDING_RADIUS: Record<BuildingKind, number> = pick(BUILDING_KINDS, (k) => BUILDINGS[k].radius)
/** Co která budova cvičí. Jen první stupně linií, vyšší z nich dělá výzkum. */
export const TRAINS: Record<BuildingKind, readonly UnitKind[]> = pick(BUILDING_KINDS, (b) =>
  UNIT_KINDS.filter((u) => UNITS[u].trainedAt === b && !UNITS[u].upgradeFrom),
)
