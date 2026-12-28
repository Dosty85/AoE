// Popis sady spritů. Bez PixiJS, aby šel testovat mimo prohlížeč.

/** x, y, šířka, výška, kotva x, kotva y v pixelech atlasu. */
type Frame = [number, number, number, number, number, number]

export interface Anim {
  frames: number
  time: number // délka cyklu v sekundách
  once: boolean
}

export interface Manifest {
  units: Record<string, Record<string, Anim>>
  atlases: Record<string, { file: string; resolution: number; frames: Record<string, Frame> }>
  grounds: Record<string, string>
}

export const unitFrame = (kind: string, team: number, anim: string, dir: number, frame: number): string =>
  `${kind}_${team}_${anim}_${dir}_${frame}`

/** Číslo snímku v čase `t` sekund. */
export function frameAt(t: number, frames: number, time: number, once: boolean): number {
  const i = Math.floor((t / time) * frames)
  return once ? Math.min(i, frames - 1) : i % frames
}
