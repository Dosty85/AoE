// Popis sady spritů. Bez PixiJS, aby šel testovat mimo prohlížeč.
import { TILE_W } from '@shared/constants'
import { God, HORSE, WHALE } from '@shared/data/nature'
import { Biome, NatureLevel } from '@shared/match'
import { EntityKind, isAnimal } from '@shared/sim/state'

/** x, y, šířka, výška, kotva x, kotva y v pixelech atlasu. */
type Frame = [number, number, number, number, number, number]
/** Jméno snímku → místa v px při zoomu 1 vůči kotvě. */
type Spots = Record<string, [number, number][]>

export interface Anim {
  frames: number
  time: number // délka cyklu v sekundách
  once: boolean
}

export interface Atlas {
  job: string // z které úlohy `npm run art` vznikl, u jednotek jejich jméno
  file: string
  resolution: number
  team?: boolean // má místa v klíčové barvě, která hra přebarví na barvu hráče
  biome?: Biome // patří jen k jedné krajině
  civ?: string // patří jen k jednomu národu
  nature?: boolean // stahuje se, jen když je zapnutá Příroda
  fires?: Spots // kde hoří poškozená budova, v pořadí, jak ohně přibývají
  smoke?: Spots // odkud se kouří pořád
  frames: Record<string, Frame>
}

export interface Manifest {
  units: Record<string, Record<string, Anim>>
  atlases: Record<string, Atlas>
  grounds: Record<Biome, Record<string, string>>
}

/** Co se bude hrát, podle toho se vybírá, co stáhnout. */
export interface MatchArt {
  biome: Biome
  civs: readonly string[] // národy hráčů v pořadí, klidně se opakují
  nature?: NatureLevel
  god?: God // bůh mapy
}

/** Bez vesničana se nezačíná. Zbytek první vlny se stahuje na pozadí hned po něm. */
export const FIRST_UNIT = 'villager'
export const NEXT_UNITS = ['villagerWoman', 'militia']

/** Atlasy, bez kterých zápas nezačne: krajina, národy ve hře, společné věci a vesničan. */
export const coreAtlases = (m: Manifest, { biome, civs, nature = 'off' }: MatchArt): Atlas[] =>
  Object.values(m.atlases).filter((a) => (a.job in m.units ? a.job === FIRST_UNIT : (!a.biome || a.biome === biome) && (!a.civ || civs.includes(a.civ)) && (!a.nature || nature !== 'off')))

/** Atlasy jedné jednotky, velká jich může mít víc. */
export const unitAtlases = (m: Manifest, kind: string): Atlas[] => Object.values(m.atlases).filter((a) => a.job === kind)

const NATURE = 99 // zvíře bez majitele, žádnou barvu hráče nedostane
/** Voják nebo pocestný bez majitele, místo barvy hráče dostane WILD_COLOR. */
export const WILD = 98

/** Číslo majitele ve jméně snímku. */
export const ownerNo = (player: number): number => (player < 0 ? NATURE : player)

export const unitFrame = (kind: string, player: number, anim: string, dir: number, frame: number): string =>
  `${kind}_${player >= 0 ? player : isAnimal(kind as EntityKind) ? NATURE : WILD}_${anim}_${dir}_${frame}`

/** Směr, podle kterého se jednotka měří a kliká. Trojský kůň a velryba jsou vyfocení jen z jedné strany. */
export const baseFace = (kind: string): number => (kind === 'trojanHorse' ? HORSE.face : kind === 'whale' ? WHALE.face : 0)

/** Snímek je v atlasu jen jednou pro všechny hráče: `militia_2_walk_0_1` → `militia_walk_0_1` hráče 2. */
export function teamFrame(name: string): { frame: string; player: number } | null {
  const m = /^([a-zA-Z]+)_(\d+)(_.+)?$/.exec(name)
  return m && { frame: m[1] + (m[3] ?? ''), player: Number(m[2]) }
}

export function stripOf([x, y, w, h, ax, ay]: Frame, strip: number, resolution: number): Frame {
  const half = (TILE_W / 4) * resolution
  const cuts = [0, Math.round(ax - half), Math.round(ax + half), w]
  const [from, to] = [cuts[strip + 1], cuts[strip + 2]]
  return [x + from, y, to - from, h, ax - from, ay]
}

/** Číslo snímku v čase `t` sekund. */
export function frameAt(t: number, frames: number, time: number, once: boolean): number {
  const i = Math.floor((t / time) * frames)
  return once ? Math.min(i, frames - 1) : i % frames
}
