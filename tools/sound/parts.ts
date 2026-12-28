// Materiály, ze kterých se skládají zvuky hry: dřevo, kov, kůže, zvon, hlas bez slov, skřípání, výbuch.
import {
  Rng, SR, Wave, between, brown, burst, env, filter, gen, horn, map, midi, mix, modes, noise, pluck, room, silence, thump,
} from './synth'

export type Layer = [number, number, Wave]

export const wood = (r: Rng, f: number, ring = 1): Wave =>
  modes(0.35, [[f, 1, 0.05 * ring], [f * 2.3, 0.7, 0.032 * ring], [f * 4.1, 0.45, 0.02 * ring], [f * 6.8, 0.25, 0.011]], r, 0.06)
export const metal = (r: Rng, f: number, ring: number): Wave =>
  modes(
    Math.min(1.1, ring * 5),
    [[1, 0.7], [1.51, 0.9], [2.32, 1], [2.94, 0.6], [3.87, 0.6], [5.1, 0.4]].map(([k, a]) => [f * k, a, ring / Math.sqrt(k)]),
    r,
    0.05,
  )
/** Hrst drobných ran náhodně v čase (listí, suť, kroužková zbroj). */
export function grains(sec: number, n: number, r: Rng, one: (r: Rng) => Wave, at: (u: number) => number = (u) => u): Wave {
  return mix(sec, ...Array.from({ length: n }, (): Layer => [at(r()) * sec * 0.9, between(r, 0.25, 1), one(r)]))
}
export const leaves = (sec: number, n: number, r: Rng): Wave =>
  grains(sec, n, r, (q) => burst(0.06, between(q, 2600, 6500), 1.2, between(q, 0.006, 0.02), q))
export const jingle = (sec: number, n: number, r: Rng): Wave =>
  grains(sec, n, r, (q) => modes(0.12, [[between(q, 3200, 5200), 1, 0.018], [between(q, 5500, 8200), 0.7, 0.012]], q))
export const rubble = (sec: number, n: number, r: Rng, front: (u: number) => number = (u) => u ** 1.7): Wave =>
  grains(sec, n, r, (q) => mix(0.2, [0, 0.7, thump(0.15, between(q, 160, 320), between(q, 80, 160), 0.03)], [0, 0.5, burst(0.08, between(q, 700, 2600), 1, 0.014, q)]), front)
export const splinters = (sec: number, n: number, r: Rng, lo = 260, hi = 900): Wave =>
  grains(sec, n, r, (q) => wood(q, between(q, lo, hi), 0.5), (u) => u ** 1.8)
export const drum = (r: Rng, f: number, decay = 0.13): Wave =>
  mix(0.6, [0, 1, thump(0.6, f * 1.9, f, decay)], [0, 0.35, burst(0.08, 900, 0.8, 0.012, r)])
export const swish = (sec: number, from: number, to: number, r: Rng): Wave =>
  map(filter(noise(sec, r), 'band', (t) => from + (to - from) * (t / sec), 1.4), (v, t) => v * Math.sin((Math.PI * t) / sec) ** 2)
export const lute = (sec: number, note: number, r: Rng): Wave => env(pluck(sec, midi(note), r), 0.001, sec * 0.5)

/** Rána do masa: tupá, bez zvonění. */
export const flesh = (r: Rng): Wave =>
  mix(0.3, [0, 1, thump(0.25, between(r, 170, 230), 85, 0.045)], [0, 0.8, burst(0.12, between(r, 480, 760), 0.7, 0.022, r)], [0.004, 0.25, burst(0.05, 2300, 0.8, 0.008, r)])

/** Kámen o kámen: krátké tvrdé cvaknutí a drť. */
export const stone = (r: Rng, f = 900): Wave =>
  mix(0.35, [0, 0.8, modes(0.2, [[f, 1, 0.012], [f * 1.7, 0.8, 0.009], [f * 2.9, 0.6, 0.007]], r, 0.08)], [0, 0.9, burst(0.08, 2100, 0.6, 0.012, r)], [0.02, 0.3, rubble(0.3, 6, r)])

/** Kopyto: duté klapnutí a pod ním země. */
export const hoof = (r: Rng, f = 520): Wave =>
  mix(0.16, [0, 0.8, modes(0.12, [[f, 1, 0.013], [f * 1.9, 0.5, 0.008]], r, 0.08)], [0, 0.7, thump(0.14, 170, 80, 0.03)], [0, 0.4, burst(0.05, 1500, 0.8, 0.008, r)])

/** Zvon: hučivý spodek, malá tercie a dlouhé doznění výšky, na kterou se ladí. */
export function bell(sec: number, f: number, r: Rng, ring = 1): Wave {
  const parts: [number, number, number][] = [
    [0.5, 0.55, 2.6], [1, 0.8, 1.5], [1.2, 0.65, 1.1], [1.5, 0.35, 0.8], [2, 1, 1], [2.52, 0.4, 0.45], [2.67, 0.35, 0.4], [3.01, 0.35, 0.35], [4.1, 0.25, 0.2], [5.4, 0.15, 0.1],
  ]
  const tone = modes(sec, parts.map(([k, a, d]) => [f * k, a, d * ring]), r, 0.0015)
  return mix(sec, [0, 1, tone], [0, 0.35, burst(0.05, Math.min(5000, f * 6), 0.8, 0.008, r)])
}

/** Tramvajový zvonec: tvrdý, vysoký, skoro bez spodku. */
export const gong = (r: Rng, f = 1180): Wave =>
  modes(0.9, [[f, 1, 0.24], [f * 2.71, 0.8, 0.13], [f * 5.15, 0.45, 0.05], [f * 1.004, 0.6, 0.2]], r, 0.004)

export const coin = (r: Rng): Wave => {
  const f = between(r, 4200, 5600)
  return modes(0.35, [[f, 1, 0.06], [f * 1.42, 0.8, 0.045], [f * 1.93, 0.5, 0.03]], r, 0.02)
}

/** Vrzání: trhavý skluz dřeva po dřevě, rychlost trhání se mění. */
export function creak(sec: number, r: Rng, from: number, to: number, body = 620): Wave {
  const pulses = silence(sec)
  let ph = 0
  for (let i = 0; i < pulses.length; i++) {
    const u = i / pulses.length
    ph += ((from + (to - from) * u) * between(r, 0.75, 1.25)) / SR
    if (ph < 1) continue
    ph -= 1
    pulses[i] = between(r, 0.4, 1) * Math.sin(Math.PI * u) ** 0.6
  }
  return mix(sec, [0, 1, filter(pulses, 'band', body, 7)], [0, 0.8, filter(pulses, 'band', body * 1.83, 9)], [0, 0.5, filter(pulses, 'band', body * 3.4, 8)])
}

/** Výbuch prachu: třesk, tlaková vlna a hučení, které temní. */
export function boom(sec: number, r: Rng, size = 1): Wave {
  const crack = env(filter(noise(0.12, r), 'high', 900), 0.0005, 0.014)
  const body = map(filter(noise(sec, r), 'low', (t) => 180 + (3200 / size) * Math.exp(-t / (0.05 * size)), 0.8), (v, t) => v * Math.min(1, t / 0.001) * Math.exp(-t / (0.13 * size)))
  return mix(sec, [0, 0.9, crack], [0, 1.5, body], [0, 1.1, thump(Math.min(sec, 0.9), 150 / size, 44, 0.12 * size)])
}

/** Pilový kmit bez zrcadlení kmitočtů, zdroj pro hlasy a smyčce. */
export function saw(sec: number, f: (t: number) => number): Wave {
  let ph = 0
  return gen(sec, (t) => {
    const d = f(t) / SR
    ph = (ph + d) % 1
    let v = 2 * ph - 1
    if (ph < d) v -= 2 * (ph / d) - (ph / d) ** 2 - 1
    else if (ph > 1 - d) v -= ((ph - 1) / d) ** 2 + (2 * (ph - 1)) / d + 1
    return v
  })
}

type Track = number | ((t: number) => number)
/** Hlas beze slov: zdroj protažený rezonancemi krku [frekvence, jakost, síla]. */
export function throat(source: Wave, formants: [Track, number, number][]): Wave {
  const sec = source.length / SR
  return mix(sec, ...formants.map(([f, q, a]): Layer => [0, a, filter(source, 'band', f, q)]))
}

/** Sbor na jedné samohlásce, `open` 0 = brumendo, 1 = á. */
export function choir(sec: number, notes: number[], r: Rng, open = 0.4): Wave {
  const one = (note: number): Wave => {
    const [rate, ph, off] = [between(r, 4.4, 5.6), r() * 6, between(r, 0.994, 1.006)]
    const src = saw(sec, (t) => midi(note) * off * (1 + 0.006 * Math.sin(2 * Math.PI * rate * t + ph) * Math.min(1, t / 0.6)))
    return filter(src, 'low', 2600)
  }
  const all = mix(sec, ...notes.flatMap((n): Layer[] => [[0, 0.5, one(n)], [0, 0.4, one(n)], [0, 0.4, one(n)]]))
  const sung = throat(all, [[380 + 320 * open, 5, 1], [760 + 380 * open, 6, 0.6], [2500, 8, 0.18], [190, 2, 0.35]])
  return map(sung, (v, t) => v * Math.min(1, t / 0.18) * Math.min(1, (sec - t) / 0.35))
}

/** Koňské frkání. */
export const snort = (sec: number, r: Rng): Wave =>
  map(filter(noise(sec, r), 'band', (t) => 1100 - 500 * (t / sec), 0.8), (v, t) => v * (0.45 + 0.55 * Math.sin(2 * Math.PI * 27 * t)) * Math.min(1, t / 0.03) * Math.exp(-t / (sec * 0.4)))

/** Zaržání: vysoký hlas, který vyletí a třesavě klesá. */
export function neigh(sec: number, r: Rng, high = 1): Wave {
  const top = between(r, 850, 1050) * high
  const wob = between(r, 9, 12)
  const u = (t: number): number => t / sec
  const src = saw(sec, (t) => (u(t) < 0.18 ? top * (0.55 + 2.5 * u(t)) : top * (1 - 0.6 * (u(t) - 0.18) ** 0.8)) * (1 + 0.07 * Math.sin(2 * Math.PI * wob * t) * Math.min(1, t / 0.2)))
  const air = filter(noise(sec, r), 'band', 2400, 0.7)
  const v = throat(mix(sec, [0, 0.7, src], [0, 0.25, air]), [[1000, 3, 1], [1900, 4, 0.8], [3100, 5, 0.35]])
  return map(v, (x, t) => x * Math.min(1, t / 0.05) * (0.7 + 0.3 * Math.sin(2 * Math.PI * wob * t + 1)) * Math.min(1, (sec - t) / (sec * 0.35)))
}

/** Velbloud: hrubé bručivé zařvání. */
export function groan(sec: number, r: Rng, f = 118): Wave {
  const src = saw(sec, (t) => f * (1 + 0.35 * Math.sin((Math.PI * t) / sec) + 0.03 * Math.sin(2 * Math.PI * 19 * t)) * between(r, 0.97, 1.03))
  const v = throat(src, [[(t) => 330 + 320 * Math.sin((Math.PI * t) / sec), 4, 1], [1050, 5, 0.6], [2300, 6, 0.25]])
  return map(v, (x, t) => x * Math.sin((Math.PI * t) / sec) * (0.65 + 0.35 * Math.sin(2 * Math.PI * 23 * t)))
}

/** Drak: hluboké vrčení, `lift` = o kolik se hlas uprostřed zvedne. */
export function growl(sec: number, r: Rng, f = 46, lift = 0.3): Wave {
  let jit = 0
  const src = saw(sec, (t) => f * (1 + lift * Math.sin((Math.PI * t) / sec) + (jit = jit * 0.995 + (r() - 0.5) * 0.012)))
  const breath = brown(sec, r)
  const v = throat(mix(sec, [0, 1, src], [0, 1.2, breath]), [
    [(t) => 210 + 260 * lift * Math.sin((Math.PI * t) / sec), 3, 1],
    [(t) => 560 + 700 * lift * Math.sin((Math.PI * t) / sec), 4, 0.7],
    [1500, 3, 0.2],
  ])
  return map(v, (x, t) => Math.tanh(x * 3.5) * Math.min(1, t / 0.08) * Math.min(1, (sec - t) / (sec * 0.4)) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 17 * t)))
}

/** Hučení ohně. */
export const flames = (sec: number, r: Rng): Wave =>
  mix(sec, [0, 1, map(filter(noise(sec, r), 'band', (t) => 500 + 500 * Math.sin((Math.PI * t) / sec), 0.5), (v, t) => v * Math.sin((Math.PI * t) / sec) ** 0.7)], [0, 0.5, grains(sec, Math.round(sec * 40), r, (q) => burst(0.03, between(q, 1800, 5000), 1, 0.004, q))])

export function fanfare(sec: number, seedR: Rng, notes: [number, number, number][], low: [number, number, number][], beats: number[]): Wave {
  return room(
    mix(
      sec,
      ...notes.map(([at, len, n]): Layer => [at, 0.6, horn(len, midi(n), seedR, 1.1)]),
      ...low.map(([at, len, n]): Layer => [at, 0.45, horn(len, midi(n), seedR, 0.7)]),
      ...beats.map((at): Layer => [at, 0.7, drum(seedR, 70, 0.2)]),
    ),
    0.5,
    0.7,
    7,
  )
}

/** Ptačí zpěv: slabiky, které klouzají mezi dvěma výškami. */
export function chirps(sec: number, parts: [number, number, number, number][]): Wave {
  return mix(
    sec,
    ...parts.map(([at, len, f0, f1]): Layer => {
      let ph = 0
      return [
        at,
        0.6,
        gen(len, (t) => {
          const u = t / len
          ph += (2 * Math.PI * (f0 + (f1 - f0) * u + 60 * Math.sin(2 * Math.PI * 38 * t))) / SR
          return Math.sin(Math.PI * u) ** 1.3 * (Math.sin(ph) + 0.12 * Math.sin(2 * ph))
        }),
      ]
    }),
  )
}

/** Dozvuk pro velké zvuky, ať mají kolem sebe prostor. */
export const open = (w: Wave, seed: number, amount = 0.45, tail = 0.7): Wave => room(w, amount, tail, seed)

/** Jeden druh zvuku: kolik má variant a jak se vyrobí. */
export interface Recipe {
  n: number
  make: (r: Rng, i: number) => Wave
}
export type Recipes = Record<string, Recipe>
export const one = (make: Recipe['make'], n = 1): Recipe => ({ n, make })
