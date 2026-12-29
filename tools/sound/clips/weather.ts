// Příroda: hrom, déšť a výstrahy před událostmi. Pás se stahuje, jen když se hraje s přírodou.
import { Rng, Wave, between, brown, burst, env, filter, flute, horn, map, midi, mix, noise, thump } from '../synth'
import { Layer, Recipes, bell, choir, growl, one, open } from '../parts'
import { howl } from './animals'

/** Dunění, které se převaluje: hluboký hluk v několika vlnách, každá slabší. */
function roll(sec: number, r: Rng, from: number, to: number): Wave {
  const swells = Array.from({ length: 4 }, (_, k) => ({ at: (k * sec) / 5 + between(r, 0, 0.25), k: 0.75 ** k * between(r, 0.7, 1), len: between(r, 0.35, 0.6) }))
  const loud = (t: number): number => swells.reduce((sum, s) => sum + (t < s.at ? 0 : s.k * Math.min(1, (t - s.at) / 0.12) * Math.exp(-(t - s.at) / s.len)), 0)
  return map(filter(mix(sec, [0, 1, brown(sec, r)], [0, 0.35, noise(sec, r)]), 'low', (t) => to + (from - to) * Math.exp(-t / 0.5), 0.6), (v, t) => v * loud(t) * Math.min(1, (sec - t) / 0.5))
}

/** Prasknutí výboje: pár ostrých ran těsně za sebou. */
const crack = (r: Rng): Wave =>
  mix(0.5, [0, 1, env(filter(noise(0.3, r), 'high', 700), 0.0005, 0.035)], ...Array.from({ length: 7 }, (_, k): Layer => [0.02 + k * between(r, 0.02, 0.04), 0.8 * 0.8 ** k, burst(0.09, between(r, 900, 3200), 0.7, 0.018, r)]))

export const OMENS: Recipes = {
  // výstraha: zvon v hloubce a roh, který se nerozvede
  omen: one((r) => open(mix(2.9, [0, 0.9, bell(2.6, 98, r, 0.8)], [0, 0.7, horn(1, midi(45), r, 0.8)], [0.9, 0.8, horn(1.6, midi(51), r, 1)], [0.9, 0.5, horn(1.6, midi(44), r, 0.6)], [0.2, 0.4, choir(2.3, [45, 51], r, 0.2)]), 131, 0.5, 0.9)),
  // smečka: jeden začne, další se přidají
  howl: one((r) => open(mix(3, [0, 1, howl(r, 330)], [0.35, 0.8, howl(r, 415)], [0.9, 0.7, howl(r, 370)], [1.2, 0.5, howl(r, 550)]), 132, 0.6, 1)),
  // krysař: krátká melodie na píšťalu, která zve za sebou
  pipe: one((r) => {
    const tune = [[76, 0.17], [79, 0.17], [83, 0.34], [81, 0.17], [79, 0.17], [81, 0.17], [76, 0.34], [79, 0.15], [83, 0.5]]
    let at = 0
    const notes = tune.map(([note, len]): Layer => [(at += len) - len, 0.8, flute(len + 0.06, midi(note), r)])
    return open(mix(2.3, ...notes), 133, 0.3, 0.3)
  }),
  // spící saň: chraplavý nádech a dlouhé syčivé vydechnutí
  snore: one((r) => {
    const out = map(filter(brown(1.2, r), 'band', (t) => 420 - 180 * t, 0.8), (v, t) => v * Math.sin((Math.PI * t) / 1.2) ** 0.8)
    return filter(mix(2.3, [0, 1, growl(1, r, 38, 0.18)], [1.05, 0.9, out], [1.05, 0.35, growl(1.1, r, 30, -0.1)]), 'low', 1300)
  }),
}

export const WEATHER: Recipes = {
  thunder: one((r) => mix(2.9, [0, 1.1, crack(r)], [0, 1, thump(0.8, 110, 42, 0.16)], [0.03, 2.6, roll(2.8, r, 2200, 420)]), 2),
  rumble: one((r) => roll(3, r, 300, 150)),
}

export const WEATHER_LOOPS: Record<string, { sec: number; make: (r: Rng, sec: number) => Wave }> = {
  rain: {
    sec: 6,
    make: (r, s) => {
      const hiss = filter(noise(s, r), 'band', 2600, 0.4, true)
      const ground = filter(noise(s, r), 'band', 620, 0.5, true)
      const drops = Array.from({ length: 200 }, (): Layer => [r() * (s - 0.05), between(r, 0.2, 0.9), burst(0.04, between(r, 1400, 4200), 1.4, 0.006, r)])
      return mix(s, [0, 0.5, hiss], [0, 0.6, ground], ...drops)
    },
  },
}
