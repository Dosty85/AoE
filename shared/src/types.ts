import { Biome } from './match'

// shallow = brod: dá se přejít, ale nestavět
export type TerrainKind = 'grass' | 'grass_dark' | 'dirt' | 'water' | 'shallow' | 'sand'

// Co stojí "na" dlaždici (zdroje / dekorace). Budovy a jednotky jsou entity, ne tile.
export type ResourceKind = 'wood' | 'food' | 'gold' | 'stone'

export interface MapTile {
  terrain: TerrainKind
  /** Zdroj na dlaždici (les = wood, keř = food, ložisko = gold, kámen = stone), nebo null. */
  resource: ResourceKind | null
  /** Zbývající množství suroviny (0 pokud bez zdroje). */
  amount: number
  /** Neprůchodná (voda, zdroj, budova) — pro pathfinding. */
  blocked: boolean
  /** Brána tohoto hráče: jemu neprůchodná není. */
  gate?: number
  locked?: boolean
  /** Leží tu pole. Chodit po něm jde, stavět ne. */
  farm?: boolean
  /** Stojí tu budova. Rozhoduje na vodě, ta je pro pěší neprůchodná vždy. */
  built?: boolean
}

/** Místo pro základnu. `turn` = o kolik čtvrtotáček je natočená, ať mají všichni totéž okolí. */
export interface StartSpot {
  x: number
  y: number
  turn: number
}

export interface GameMap {
  size: number
  biome: Biome // podle něj klient vybírá stromy a barvu země
  /** Řádkově (index = gy * size + gx). */
  tiles: MapTile[]
  /** Kde začínají hráči, pořadí = index hráče. */
  starts: StartSpot[]
  /** Čími branami hráč projde: bit za každého majitele. Bez toho jen svými. */
  gatePass?: number[]
  /** Dlaždice, kde ložisko přibylo až za hry. Zná jen klient ze snapshotu. */
  grown?: number[]
}

export function tileAt(map: GameMap, gx: number, gy: number): MapTile | undefined {
  if (gx < 0 || gy < 0 || gx >= map.size || gy >= map.size) return undefined
  return map.tiles[gy * map.size + gx]
}

/** Surovina došla: dlaždice zůstane prázdná a na souši se po ní dá chodit. */
export function emptyTile(t: MapTile): void {
  Object.assign(t, { resource: null, amount: 0, blocked: t.terrain === 'water' })
}
