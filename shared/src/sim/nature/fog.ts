import { FOG } from '../../data/nature'
import type { MapType } from '../../match'
import type { Rule } from '../nature'
import type { GameState } from '../state'

export type FogLook = 'mist' | 'sand' | 'rain'

/** Mlha je nad celou mapou a platí pro všechny stejně. */
export const fog: Rule = {
  place: ({ map: { size } }) => ({ at: { x: Math.floor(size / 2), y: Math.floor(size / 2) }, radius: size }),
}

const SAND: readonly MapType[] = ['arabia', 'coast']
const RAIN: readonly MapType[] = ['yucatan', 'islands']

/** Čím je mlha na které mapě. Na pravidla to nemá vliv. */
export const fogLook = (map: MapType): FogLook => (SAND.includes(map) ? 'sand' : RAIN.includes(map) ? 'rain' : 'mist')

/** Jaký díl výhledu teď všem zbývá. Víc mlh naráz se nesčítá. */
export const sightFactor = ({ nature, tick }: GameState): number =>
  nature?.events.some((e) => e.kind === 'fog' && !e.show && tick >= e.on && tick < e.until) ? FOG.sight : 1
