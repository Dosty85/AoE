import { RAID } from '../../data/nature'
import { nearestWalkable, groundOf } from '../pathfinding'
import { Entity, GameState, footprintDist, isUnit } from '../state'
import { defFor } from '../stats'
import { isSacred } from './harm'
import { tellPrize } from './visitors'

// Banda nájezdníků: kdo do ní patří, do čeho se pustí a co za něj je. Kudy chodí, je v raid.ts.

export interface Band {
  ev: number // událost, se kterou přišla
  of: number // na koho jde
  ids: number[]
  whole: boolean // nikdo zatím neodešel ani nepřeběhl
  flee: number | null // krok, kdy se dala na útěk
  land: Uint16Array // oblasti, mezi kterými se nedá přejít, z posledního rozhlédnutí
}

const bandOf = (state: GameState, e: Entity): Band | undefined => state.nature?.bands.find((b) => b.ids.includes(e.id))

/** Dojde se z oblasti `home` k entitě? */
export function reaches(state: GameState, land: Uint16Array, home: number, e: Entity): boolean {
  const { size } = state.map
  const [cx, cy, r] = [Math.round(e.x), Math.round(e.y), e.radius + 1]
  for (let ty = Math.max(0, cy - r); ty <= Math.min(size - 1, cy + r); ty++) {
    for (let tx = Math.max(0, cx - r); tx <= Math.min(size - 1, cx + r); tx++) if (land[ty * size + tx] === home && footprintDist(e, tx, ty) < 2) return true
  }
  return false
}

/** Oblast, ve které jednotka stojí. */
export function areaOf(state: GameState, land: Uint16Array, e: Entity): number {
  const at = nearestWalkable(groundOf(state.map, -1), Math.round(e.x), Math.round(e.y))
  return at ? land[at.y * state.map.size + at.x] : 0
}

/** Pustí se nájezdník do nepřítele sám? Na útěku do nikoho, z budov jen do té, na kterou jde, z cizích lidí jen do toho, kdo bije bandu nebo jí stojí v cestě. */
export function raids(state: GameState, e: Entity, foe: Entity, hit: boolean): boolean {
  const band = bandOf(state, e)
  if (!band || band.flee !== null || isSacred(foe)) return false
  if (!isUnit(foe.kind)) return foe.id === e.prey
  const d = footprintDist(foe, e.x, e.y)
  if (foe.owner !== band.of && !hit && d > RAID.near && !(foe.target !== null && band.ids.includes(foe.target))) return false
  return d <= (defFor(state, e).attack?.range ?? 0) || reaches(state, band.land, areaOf(state, band.land, e), foe)
}

/** Odejde z bandy: došel ke kraji, nebo ho přetáhl mnich. Za zbytek už není odměna navíc. */
export function leaveBand(state: GameState, e: Entity): void {
  const band = bandOf(state, e)
  delete e.raider
  delete e.prey
  if (!band) return
  band.whole = false
  strikeOff(state, band, e)
}

/** Padl: kdo ho zabil, má zlato, a kdo posledního z celé bandy, má navíc. */
export function payRaider(state: GameState, e: Entity): void {
  const band = bandOf(state, e)
  if (!band) return
  strikeOff(state, band, e)
  const killer = state.players[e.hurtBy]
  if (!killer) return
  killer.gold += RAID.gold
  if (band.ids.length || !band.whole) return
  killer.gold += RAID.all
  tellPrize(state, 'raid', killer.id, e)
}

function strikeOff(state: GameState, band: Band, e: Entity): void {
  band.ids = band.ids.filter((id) => id !== e.id)
  const nature = state.nature!
  if (!band.ids.length) nature.bands = nature.bands.filter((b) => b !== band)
}
