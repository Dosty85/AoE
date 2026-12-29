// Nástroje, ze kterých hra skládá hudbu. Jeden tón na nástroj a polohu, ostatní výšky se dopočítají rychlostí.
import { Rng, Wave, between, burst, env, filter, flute, horn, map, midi, mix, noise, pluck, thump } from '../synth'
import { Layer, Recipes, drum, one, saw, throat } from '../parts'

/** Smyčcový sbor: několik rozladěných hlasů, pomalý nástup. */
function strings(sec: number, note: number, r: Rng): Wave {
  const f = midi(note)
  const parts = Array.from({ length: 5 }, (): Layer => {
    const [off, rate, ph] = [between(r, 0.995, 1.005), between(r, 4.2, 5.8), r() * 6]
    return [0, 0.4, saw(sec, (t) => f * off * (1 + 0.003 * Math.sin(2 * Math.PI * rate * t + ph)))]
  })
  const dark = filter(filter(mix(sec, ...parts), 'low', Math.min(2200, f * 5)), 'low', 3000)
  return map(mix(sec, [0, 1, dark], [0, 0.4, filter(dark, 'band', 420, 1.5)]), (v, t) => v * Math.min(1, t / 0.45) ** 1.3 * Math.min(1, (sec - t) / 0.6))
}

/** Fidula: jeden smyčec, vibrato přijde až po nasazení. */
function fiddle(sec: number, note: number, r: Rng): Wave {
  const src = saw(sec, (t) => midi(note) * (1 + 0.006 * Math.sin(2 * Math.PI * 5.4 * t) * Math.min(1, Math.max(0, t - 0.2) / 0.4)) * between(r, 0.999, 1.001))
  const bow = filter(noise(sec, r), 'band', 2600, 0.8)
  const body = throat(mix(sec, [0, 1, filter(src, 'low', 3600)], [0, 0.05, bow]), [[300, 2, 0.8], [520, 3, 0.8], [1150, 3, 0.6], [2300, 3, 0.25]])
  return map(body, (v, t) => v * Math.min(1, t / 0.09) * Math.min(1, (sec - t) / 0.2))
}

/** Šalmaj: plátek, ostřejší než flétna. */
function shawm(sec: number, note: number): Wave {
  const src = saw(sec, (t) => midi(note) * (1 - 0.02 * Math.exp(-t / 0.03)) * (1 + 0.005 * Math.sin(2 * Math.PI * 5.8 * t) * Math.min(1, t / 0.5)))
  return map(throat(filter(src, 'low', 3400), [[620, 2, 0.7], [1150, 3, 1], [2500, 4, 0.3]]), (v, t) => v * Math.min(1, t / 0.04) * Math.min(1, (sec - t) / 0.12))
}

export const TONES: Recipes = {
  lute_bass: one((r) => pluck(2.2, midi(41), r, 0.5, 0.4)),
  lute_low: one((r) => pluck(1.9, midi(50), r, 0.5, 0.45)),
  lute_mid: one((r) => pluck(1.7, midi(59), r, 0.5, 0.45)),
  lute_high: one((r) => pluck(1.5, midi(68), r, 0.5, 0.4)),
  flute_low: one((r) => flute(2.2, midi(67), r)),
  flute_high: one((r) => flute(2.2, midi(74), r)),
  strings_low: one((r) => strings(3.8, 45, r)),
  strings_mid: one((r) => strings(3.8, 57, r)),
  strings_high: one((r) => strings(3.8, 69, r)),
  fiddle_low: one((r) => fiddle(2.2, 64, r)),
  fiddle_high: one((r) => fiddle(2.2, 73, r)),
  shawm_low: one(() => shawm(2, 64)),
  shawm_high: one(() => shawm(2, 72)),
  brass: one((r) => horn(2.4, midi(53), r, 0.7)),
  tabor: one((r, i) => (i ? mix(0.25, [0, 1, burst(0.2, 700, 0.8, 0.03, r)], [0, 0.7, thump(0.2, 190, 150, 0.04)]) : drum(r, 84, 0.16)), 2),
  war_drum: one((r) => mix(1, [0, 1.2, thump(0.9, 105, 48, 0.24)], [0, 0.35, env(filter(noise(0.15, r), 'low', 700), 0.001, 0.03)]), 3),
  shaker: one((r) => map(filter(noise(0.14, r), 'high', 4200), (v, t) => v * Math.sin((Math.PI * t) / 0.14) ** 2), 2),
}
