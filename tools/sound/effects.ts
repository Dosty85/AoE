// Kterému pásu zvuk patří. Pásy se stahují zvlášť, aby hra začala hned a vzácné zvuky nezdržovaly.
import { ANIMALS, FISHING } from './clips/animals'
import { HOUSES } from './clips/buildings'
import { EVENTS } from './clips/events'
import { FIGHT, WAR } from './clips/fight'
import { TONES } from './clips/music'
import { BIRDS, NATURE_LOOPS } from './clips/nature'
import { ORDERS } from './clips/orders'
import { UI } from './clips/ui'
import { ARMY, JOKERS, UNITS } from './clips/units'
import { OMENS, WEATHER, WEATHER_LOOPS } from './clips/weather'
import { WORK } from './clips/work'
import type { Recipes } from './parts'
import { Rng, Wave, gain, gen } from './synth'

export interface Set {
  clips: Recipes
  loops: Record<string, { sec: number; make: (r: Rng, sec: number) => Wave }>
}

export const SETS: Record<string, Set> = {
  zaklad: { clips: { ...UI, ...UNITS, ...WORK, ...FIGHT }, loops: {} }, // hned na začátku
  boj: { clips: { ...ARMY, ...WAR, ...HOUSES }, loops: {} }, // na pozadí po začátku zápasu
  krajina: { clips: BIRDS, loops: NATURE_LOOPS },
  zver: { clips: { ...ANIMALS, ...FISHING }, loops: {} }, // na pozadí po začátku zápasu
  rozkazy: { clips: ORDERS, loops: {} }, // totéž, poplach musí zaznít hned
  priroda: { clips: { ...OMENS, ...WEATHER }, loops: WEATHER_LOOPS }, // jen když se hraje s přírodou
  vzacne: { clips: { ...EVENTS, ...JOKERS }, loops: {} }, // až při prvním použití
  hudba: { clips: TONES, loops: {} }, // jen když hudba hraje
}

/** Značka na začátku pásu, podle které si hra srovná posun dekodéru. */
export const marker = (): Wave => gain(gen(0.004, (t) => Math.sin(2 * Math.PI * 1000 * t)), 0.7)
