// Popis sady spritů. Bez PixiJS, aby šel testovat mimo prohlížeč.
import { Biome } from '@shared/match'

/** x, y, šířka, výška, kotva x, kotva y v pixelech atlasu. */
type Frame = [number, number, number, number, number, number]

export interface Anim {
  frames: number
  time: number // délka cyklu v sekundách
  once: boolean
}

export interface Atlas {
  job: string // z které úlohy `npm run art` vznikl
  file: string
  resolution: number
  team?: boolean // má místa v klíčové barvě, která hra přebarví na barvu hráče
  biome?: Biome // patří jen k jedné krajině
  frames: Record<string, Frame>
}

export interface Manifest {
  units: Record<string, Record<string, Anim>>
  atlases: Record<string, Atlas>
  grounds: Record<Biome, Record<string, string>>
}

/** Atlasy, které zápas v dané krajině potřebuje. */
export const atlasesFor = (m: Manifest, biome: Biome): Atlas[] => Object.values(m.atlases).filter((a) => !a.biome || a.biome === biome)

export const unitFrame = (kind: string, player: number, anim: string, dir: number, frame: number): string =>
  `${kind}_${player}_${anim}_${dir}_${frame}`

/** Snímek je v atlasu jen jednou pro všechny hráče: `soldier_2_walk_0_1` → `soldier_walk_0_1` hráče 2. */
export function teamFrame(name: string): { frame: string; player: number } | null {
  const m = /^([a-zA-Z]+)_(\d+)(_.+)?$/.exec(name)
  return m && { frame: m[1] + (m[3] ?? ''), player: Number(m[2]) }
}

/** Číslo snímku v čase `t` sekund. */
export function frameAt(t: number, frames: number, time: number, once: boolean): number {
  const i = Math.floor((t / time) * frames)
  return once ? Math.min(i, frames - 1) : i % frames
}
