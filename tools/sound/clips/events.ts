// Vzácné zvuky: nové věky, zprávy ze hry, diplomacie a žerty. Stahují se, až když jsou potřeba.
import { Rng, Wave, between, burst, env, filter, gen, horn, map, midi, mix, noise, thump } from '../synth'
import { Layer, Recipes, bell, choir, coin, creak, drum, hoof, lute, metal, one, open, rubble, throat, saw, wood } from '../parts'

/** Bubny v kvapíku, `hits` v sekundách. */
const drums = (r: Rng, f: number, hits: number[]): Layer[] => hits.map((at): Layer => [at, 0.8, drum(r, f, 0.18)])
const horns = (r: Rng, notes: [number, number, number][], bright: number, k: number): Layer[] => notes.map(([at, len, n]): Layer => [at, k, horn(len, midi(n), r, bright)])

/** Zlatý kohout nad orlojem. */
function rooster(r: Rng): Wave {
  const parts: [number, number, number, number][] = [[0, 0.13, 520, 640], [0.17, 0.12, 640, 700], [0.32, 0.2, 720, 900], [0.55, 0.6, 940, 560]]
  return mix(1.3, ...parts.map(([at, len, a, b]): Layer => {
    const src = saw(len, (t) => (a + (b - a) * (t / len) ** 1.3) * (1 + 0.02 * Math.sin(2 * Math.PI * 31 * t)) * between(r, 0.985, 1.015))
    return [at, 1, map(throat(src, [[1050, 4, 1], [2000, 5, 0.8], [3100, 6, 0.4]]), (v, t) => v * Math.min(1, t / 0.02) * Math.min(1, (len - t) / 0.05))]
  }))
}

/** Píšťala flašinetu s třesavým měchem. */
const organ = (sec: number, n: number): Wave => {
  const f = midi(n)
  return gen(sec, (t) => {
    const puff = 1 + 0.12 * Math.sin(2 * Math.PI * 6.2 * t)
    const w = 2 * Math.PI * f * t
    return Math.min(1, t / 0.015, (sec - t) / 0.04) * puff * (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.35 * Math.sin(3 * w) + 0.15 * Math.sin(5 * w))
  })
}

/** Naše pouliční odrhovačka: osm taktů na tři doby, basa a přiznávky. */
function trdelnik(): Wave {
  const beat = 0.21
  const tune: [number, number, number][] = [ // doba, délka, tón
    [0, 2, 72], [2, 1, 76], [3, 2, 79], [5, 1, 76], [6, 1, 77], [7, 1, 81], [8, 1, 79], [9, 3, 76],
    [12, 2, 74], [14, 1, 77], [15, 2, 76], [17, 1, 72], [18, 1, 74], [19, 1, 71], [20, 1, 67], [21, 3, 72],
  ]
  const bass = [48, 48, 53, 48, 55, 48, 55, 48]
  const chord: Record<number, number[]> = { 48: [64, 67], 53: [65, 69], 55: [62, 65] }
  return mix(
    beat * 24 + 0.3,
    ...tune.map(([at, len, n]): Layer => [at * beat, 0.6, organ(len * beat * 0.92, n)]),
    ...bass.map((n, b): Layer => [b * 3 * beat, 0.5, organ(beat * 0.9, n)]),
    ...bass.flatMap((n, b): Layer[] => [1, 2].flatMap((k) => chord[n].map((c): Layer => [(b * 3 + k) * beat, 0.16, organ(beat * 0.5, c)]))),
  )
}

const clap = (r: Rng): Wave => mix(0.25, ...Array.from({ length: 14 }, (): Layer => [between(r, 0, 0.035), between(r, 0.4, 1), burst(0.09, between(r, 900, 1900), 1.2, 0.012, r)]))

export const EVENTS: Recipes = {
  age_feudal: one((r) => open(mix(3.4, ...horns(r, [[0, 0.35, 57], [0.35, 0.35, 62], [0.7, 0.35, 64], [1.05, 1.5, 69]], 1.1, 0.7), ...horns(r, [[0, 1, 50], [1.05, 1.5, 50]], 0.7, 0.5), ...drums(r, 78, [0, 0.35, 0.7, 1.05, 1.22, 1.4])), 101, 0.45, 0.6)),
  age_castle: one((r) => open(mix(4.6, ...horns(r, [[0, 0.5, 62], [0.5, 0.25, 62], [0.75, 0.25, 64], [1, 0.75, 65], [1.75, 0.25, 64], [2, 1.9, 69]], 1.2, 0.65), ...horns(r, [[0, 1, 50], [1, 1, 53], [2, 1.9, 50], [2, 1.9, 57]], 0.7, 0.45), ...drums(r, 70, [0, 0.5, 1, 1.5, 1.75, 2, 2.17, 2.33, 2.5]), [2, 0.5, bell(2.4, 587, r, 0.7)]), 102, 0.45, 0.8)),
  age_imperial: one((r) => open(mix(6, ...horns(r, [[0, 0.5, 62], [0.5, 0.5, 66], [1, 1, 69], [2, 0.5, 67], [2.5, 0.5, 69], [3, 2.4, 74]], 1.4, 0.6), ...horns(r, [[0, 1, 50], [1, 1, 54], [2, 1, 55], [3, 2.4, 50], [3, 2.4, 57], [3, 2.4, 66]], 0.8, 0.4), [1, 0.5, choir(1.9, [57, 62, 66], r, 0.6)], [3, 0.8, choir(2.6, [50, 57, 62, 66], r, 1)], ...drums(r, 62, [0, 1, 2, 2.5, 2.67, 2.83, 3, 3.5, 4, 4.17, 4.33]), [3, 0.5, bell(2.8, 440, r, 0.8)]), 103, 0.5, 0.9)),
  // soupeř postoupil: totéž z dálky, za kopcem
  age_foe: one((r) => filter(open(mix(1.9, ...horns(r, [[0, 0.4, 57], [0.4, 1.2, 62]], 0.7, 0.8), ...drums(r, 66, [0, 0.4])), 104, 0.9, 1), 'low', 850)),
  // Petrov: v jedenáct dvanáct úderů, pod nimi se rozhoupe druhý zvon
  bells_brno: one((r) => open(mix(9.6, ...Array.from({ length: 12 }, (_, k): Layer => [k * 0.62, 0.8, bell(2.6, 262, r, 0.8)]), ...Array.from({ length: 9 }, (_, k): Layer => [0.9 + k * 0.83, 0.35, bell(1.8, 392, r, 0.6)])), 105, 0.5, 0.9)),
  // orloj: kostlivec cinká, okénka vrznou, apoštolové jdou, kohout zakokrhá a odbije
  orloj: one((r) => open(mix(7.6, ...Array.from({ length: 13 }, (_, k): Layer => [k * 0.15, 0.4, bell(0.5, 1568, r, 0.16)]), [1.7, 0.7, creak(0.6, r, 18, 34, 640)], ...[62, 65, 69, 65, 67, 64, 62].map((n, k): Layer => [2.3 + k * 0.32, 0.55, bell(1.2, midi(n + 12), r, 0.35)]), ...Array.from({ length: 9 }, (_, k): Layer => [2.3 + k * 0.25, 0.25, wood(r, k % 2 ? 900 : 1150, 0.4)]), [4.7, 0.9, rooster(r)], [6, 0.9, bell(1.6, 294, r, 0.6)]), 106, 0.4, 0.6)),
  // kulička: seskočí, kutálí se po dlažbě a zazvoní
  marble: one((r) => {
    const glass = (f: number): Wave => env(gen(0.25, (t) => Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.63 * t)), 0.0008, 0.035)
    const hops = [0, 0.32, 0.55, 0.72, 0.84, 0.93, 1]
    return mix(2.2, ...hops.map((at, k): Layer => [at, 1 - k * 0.1, glass(3100 + 60 * k)]), [1.02, 0.5, map(filter(noise(0.9, r), 'band', (t) => 3400 - 900 * t, 5), (v, t) => v * (0.6 + 0.4 * Math.sin(2 * Math.PI * (24 - 14 * t) * t)) * Math.exp(-t / 0.4))], [1.85, 0.7, glass(3900)])
  }),
  marble_taken: one((r) => mix(1.1, [0, 0.8, env(gen(0.3, (t) => Math.sin(2 * Math.PI * 3300 * t)), 0.0008, 0.05)], ...Array.from({ length: 11 }, (_, k): Layer => [0.12 + k * 0.05, between(r, 0.4, 1), coin(r)]), [0.2, 0.4, lute(0.8, 81, r)])),
  bounty: one((r) => open(mix(2.4, ...horns(r, [[0, 0.22, 62], [0.22, 0.22, 66], [0.44, 0.9, 69]], 1.2, 0.6), ...Array.from({ length: 26 }, (): Layer => [0.5 + 1.3 * r(), between(r, 0.3, 0.9), coin(r)])), 107, 0.3, 0.4)),
  // stěhování: vůz, koníci a veselá loutna
  migrants: one((r) => mix(2.8, ...[62, 66, 69, 66, 67, 71, 74].map((n, k): Layer => [0.2 + k * 0.2, 0.55, lute(0.9, n, r)]), ...Array.from({ length: 10 }, (_, k): Layer => [k * 0.24, 0.4, hoof(r, k % 2 ? 480 : 530)]), [0, 0.7, creak(2.4, r, 12, 15, 460)])),
  // derby: tribuna tleská a bubnuje
  derby: one((r) => open(mix(4, ...[0, 0.5, 1, 1.25, 1.5, 2, 2.25, 2.5, 2.75, 3.25].flatMap((at): Layer[] => [[at, 0.8, clap(r)], [at, 0.7, drum(r, 74, 0.14)]]), [3.25, 0.5, horn(0.6, midi(58), r, 1.8)], [3.25, 0.4, horn(0.6, midi(62), r, 1.8)]), 108, 0.6, 0.6)),
  wonder: one((r) => open(mix(5.2, [0, 0.8, choir(4.8, [38, 50, 57, 62], r, 0.7)], [1.4, 0.8, choir(3.4, [66, 69, 74], r, 1)], [0, 0.7, bell(4, 147, r, 1)], [1.4, 0.4, bell(3, 587, r, 0.7)], ...drums(r, 58, [0, 0.7, 1.4])), 109, 0.6, 1)),
  wonder_lost: one((r) => open(mix(3.6, ...horns(r, [[0, 0.6, 62], [0.6, 0.6, 58], [1.2, 1.8, 51]], 0.9, 0.7), [0, 0.7, rubble(2.4, 60, r)], [0, 1, thump(0.9, 90, 38, 0.25)], [1.2, 0.5, choir(1.9, [50, 53, 56], r, 0.4)]), 110, 0.5, 0.8)),

  // diplomacie: nabídka se ptá (končí nahoře), dohoda se usadí doma, válka bubnuje
  ally_offer: one((r) => open(mix(1.7, ...[62, 67, 69].map((n, k): Layer => [k * 0.18, 0.6, lute(1, n, r)]), [0.54, 0.6, lute(1.1, 76, r)], [0, 0.35, horn(0.9, midi(50), r, 0.6)]), 111, 0.35, 0.4)),
  ally: one((r) => open(mix(2.8, ...horns(r, [[0, 0.4, 62], [0.4, 0.4, 64], [0.8, 1.5, 66]], 0.9, 0.55), ...horns(r, [[0, 0.8, 57], [0.8, 1.5, 62], [0.8, 1.5, 50]], 0.7, 0.45), [0.8, 0.5, bell(1.8, 587, r, 0.6)], [0.8, 0.5, lute(1.4, 74, r)]), 112, 0.4, 0.6)),
  ally_declined: one((r) => mix(1.1, [0, 0.6, lute(0.7, 65, r)], [0.18, 0.6, lute(0.7, 62, r)], [0.36, 0.7, lute(0.7, 58, r)], [0.36, 0.5, wood(r, 180)])),
  ally_ending: one((r) => open(mix(2.6, ...horns(r, [[0, 0.7, 62], [0.7, 1.4, 61]], 1, 0.6), ...horns(r, [[0, 0.7, 57], [0.7, 1.4, 55]], 0.8, 0.45), ...drums(r, 64, [0, 0.7, 1.4])), 113, 0.45, 0.6)),
  war: one((r) => open(mix(3.8, ...drums(r, 58, [0, 0.2, 0.4, 0.8, 1, 1.2, 1.6, 1.8, 2, 2.13, 2.27, 2.4]), ...horns(r, [[0.8, 0.7, 50], [1.6, 0.7, 51], [2.4, 1.2, 56]], 1.6, 0.7), ...horns(r, [[0.8, 0.7, 45], [1.6, 0.7, 45], [2.4, 1.2, 50]], 1.2, 0.5), [2.4, 0.4, metal(r, 900, 0.2)]), 114, 0.45, 0.7)),
  player_out: one((r) => open(mix(2.4, [0, 0.9, bell(2.2, 220, r, 0.7)], [0.8, 0.7, bell(1.5, 208, r, 0.6)], [0, 0.4, drum(r, 60, 0.3)]), 115, 0.5, 0.7)),
  trdelnik: one(() => trdelnik()),
}
