// Zvuky hry. Každý je funkce náhody, varianty se liší jen semínkem.
import {
  Rng, SR, Wave, between, brown, burst, env, filter, flute, gain, gen, horn, map, midi, mix, modes, noise, pluck, room, thump,
} from './synth'

const wood = (r: Rng, f: number, ring = 1): Wave =>
  modes(0.35, [[f, 1, 0.05 * ring], [f * 2.3, 0.7, 0.032 * ring], [f * 4.1, 0.45, 0.02 * ring], [f * 6.8, 0.25, 0.011]], r, 0.06)
const metal = (r: Rng, f: number, ring: number): Wave =>
  modes(
    Math.min(1.1, ring * 5),
    [[1, 0.7], [1.51, 0.9], [2.32, 1], [2.94, 0.6], [3.87, 0.6], [5.1, 0.4]].map(([k, a]) => [f * k, a, ring / Math.sqrt(k)]),
    r,
    0.05,
  )
/** Hrst drobných ran náhodně v čase (listí, suť, kroužková zbroj). */
function grains(sec: number, n: number, r: Rng, one: (r: Rng) => Wave, at: (u: number) => number = (u) => u): Wave {
  return mix(sec, ...Array.from({ length: n }, (): [number, number, Wave] => [at(r()) * sec * 0.9, between(r, 0.25, 1), one(r)]))
}
const leaves = (sec: number, n: number, r: Rng): Wave =>
  grains(sec, n, r, (q) => burst(0.06, between(q, 2600, 6500), 1.2, between(q, 0.006, 0.02), q))
const jingle = (sec: number, n: number, r: Rng): Wave =>
  grains(sec, n, r, (q) => modes(0.12, [[between(q, 3200, 5200), 1, 0.018], [between(q, 5500, 8200), 0.7, 0.012]], q))
const drum = (r: Rng, f: number, decay = 0.13): Wave =>
  mix(0.6, [0, 1, thump(0.6, f * 1.9, f, decay)], [0, 0.35, burst(0.08, 900, 0.8, 0.012, r)])
const swish = (sec: number, from: number, to: number, r: Rng): Wave =>
  map(filter(noise(sec, r), 'band', (t) => from + (to - from) * (t / sec), 1.4), (v, t) => v * Math.sin((Math.PI * t) / sec) ** 2)
const lute = (sec: number, note: number, r: Rng): Wave => env(pluck(sec, midi(note), r), 0.001, sec * 0.5)

/** Ohlas rozkazu: dvě struny a pod nimi zvuk toho, co se bude dít. */
const order = (r: Rng, notes: [number, number], under: Wave): Wave =>
  mix(0.55, [0, 0.55, lute(0.45, notes[0], r)], [0.085, 0.6, lute(0.45, notes[1], r)], [0, 0.6, under])

function fanfare(sec: number, seedR: Rng, notes: [number, number, number][], low: [number, number, number][], beats: number[]): Wave {
  return room(
    mix(
      sec,
      ...notes.map(([at, len, n]): [number, number, Wave] => [at, 0.6, horn(len, midi(n), seedR, 1.1)]),
      ...low.map(([at, len, n]): [number, number, Wave] => [at, 0.45, horn(len, midi(n), seedR, 0.7)]),
      ...beats.map((at): [number, number, Wave] => [at, 0.7, drum(seedR, 70, 0.2)]),
    ),
    0.5,
    0.7,
    7,
  )
}

/** Ptačí zpěv: slabiky, které klouzají mezi dvěma výškami. */
function chirps(sec: number, parts: [number, number, number, number][]): Wave {
  return mix(
    sec,
    ...parts.map(([at, len, f0, f1]): [number, number, Wave] => {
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

export const EFFECTS: Record<string, { n: number; make: (r: Rng, i: number) => Wave }> = {
  select_villager: { n: 3, make: (r, i) => mix(0.5, [0, 0.7, lute(0.45, [62, 65, 67][i], r)], [0, 0.35, wood(r, 420)], [0.02, 0.2, leaves(0.12, 6, r)]) },
  select_soldier: { n: 3, make: (r, i) => mix(0.5, [0, 0.8, drum(r, [92, 100, 86][i], 0.09)], [0.01, 0.5, jingle(0.28, 14, r)], [0, 0.3, metal(r, 1500, 0.05)]) },
  order_move: { n: 3, make: (r, i) => order(r, [[62, 69], [64, 69], [65, 72]][i] as [number, number], mix(0.3, [0, 0.5, burst(0.1, 500, 1, 0.02, r)], [0.13, 0.5, burst(0.1, 420, 1, 0.02, r)])) },
  order_gather: { n: 3, make: (r, i) => order(r, [[69, 65], [67, 62], [72, 69]][i] as [number, number], mix(0.4, [0.05, 0.7, wood(r, 340)], [0.16, 0.5, wood(r, 380)])) },
  order_attack: { n: 3, make: (r, i) => mix(0.7, [0, 0.55, swish(0.22, 2500, 6500, r)], [0.07, 0.5, metal(r, 1900, 0.13)], [0, 0.9, drum(r, 82, 0.1)], [0.14, 0.9, drum(r, 98, 0.1)], [0, 0.3, lute(0.5, [50, 53, 48][i], r)]) },
  chop: { n: 5, make: (r) => mix(0.35, [0, 1, wood(r, between(r, 165, 215), 1.2)], [0, 0.9, burst(0.05, 2400, 0.8, 0.006, r)], [0.004, 0.5, burst(0.12, 1100, 1.2, 0.02, r)], [0.03, 0.18, leaves(0.2, 5, r)]) },
  tree_fall: {
    n: 2,
    make: (r) => {
      // praskání: zrychlující se rány přes dřevo, pak šelest koruny a dopad
      const cracks = mix(1.3, ...Array.from({ length: 34 }, (_, k): [number, number, Wave] => [1.15 * (k / 34) ** 0.55 + r() * 0.02, between(r, 0.15, 0.7) * (0.4 + k / 34), wood(r, between(r, 260, 620), 0.5)]))
      const rush = map(filter(noise(1.5, r), 'band', (t) => 1800 + 1600 * t, 0.6), (v, t) => v * (t / 1.5) ** 2.5)
      const hit = mix(1.1, [0, 1.2, thump(0.7, 110, 48, 0.16)], [0, 0.8, env(brown(0.8, r), 0.003, 0.15)], [0, 0.55, leaves(1, 70, r)], [0.02, 0.6, wood(r, 130, 1.6)])
      return mix(2.6, [0, 0.8, cracks], [0.1, 0.8, rush], [1.48, 1, hit])
    },
  },
  mine_stone: { n: 5, make: (r) => mix(0.4, [0, 0.6, metal(r, between(r, 1350, 1700), 0.045)], [0, 0.9, burst(0.06, 3300, 0.8, 0.007, r)], [0, 0.8, wood(r, 310, 0.6)], [0.03, 0.22, grains(0.3, 7, r, (q) => modes(0.05, [[between(q, 1500, 3800), 1, 0.008]], q))]) },
  mine_gold: { n: 4, make: (r) => mix(0.6, [0, 0.8, metal(r, between(r, 1900, 2300), 0.11)], [0, 0.7, burst(0.05, 3800, 0.8, 0.006, r)], [0, 0.5, wood(r, 340, 0.6)]) },
  berries: { n: 3, make: (r) => mix(0.5, [0, 0.8, leaves(0.4, 22, r)], [0.25, 0.35, wood(r, 520, 0.4)]) },
  deliver: { n: 3, make: (r) => mix(0.55, [0, 0.9, thump(0.3, 180, 90, 0.05)], [0, 0.7, wood(r, 240)], [0.09, 0.6, wood(r, 300)], [0.15, 0.4, wood(r, 270)], [0.02, 0.25, leaves(0.3, 14, r)]) },
  place: { n: 2, make: (r) => mix(0.6, [0, 1, thump(0.5, 140, 62, 0.11)], [0, 0.6, wood(r, 210, 1.3)], [0.01, 0.35, env(brown(0.4, r), 0.002, 0.07)], [0.1, 0.35, wood(r, 330)]) },
  hammer: { n: 4, make: (r) => mix(0.3, [0, 0.9, wood(r, between(r, 420, 540), 0.8)], [0, 0.35, metal(r, 2300, 0.03)], [0, 0.6, burst(0.04, 2800, 0.9, 0.005, r)]) },
  built: { n: 2, make: (r, i) => mix(1.5, [0, 0.6, wood(r, 480)], [0.13, 0.7, wood(r, 440)], ...[62, 66, 69, 74].map((n, k): [number, number, Wave] => [0.28 + k * 0.08, 0.6, lute(1.1, n + i * 2, r)])) },
  trained_villager: { n: 2, make: (r, i) => mix(0.9, [0, 0.6, lute(0.7, 65 + i * 2, r)], [0.1, 0.6, lute(0.8, 69 + i * 2, r)], [0, 0.3, wood(r, 380)]) },
  trained_soldier: { n: 2, make: (r, i) => mix(1, [0, 0.6, horn(0.42, midi(57 + i * 2), r)], [0.02, 0.5, drum(r, 90)], [0.2, 0.4, jingle(0.3, 14, r)], [0.18, 0.25, metal(r, 2100, 0.12)]) },
  sword: {
    n: 7,
    make: (r, i) =>
      i % 3 === 2 // rána do štítu
        ? mix(0.4, [0, 1, wood(r, between(r, 190, 260))], [0, 0.35, metal(r, 1300, 0.05)], [0, 0.6, burst(0.05, 1900, 0.8, 0.008, r)])
        : mix(0.8, [0, 0.8, metal(r, between(r, 1050, 1750), between(r, 0.07, 0.13))], [0, 0.7, burst(0.06, 4200, 0.7, 0.008, r)], [0, 0.4, wood(r, 420, 0.5)], [0.02, 0.2, swish(0.16, 5200, 2600, r)]),
  },
  arrow_shot: { n: 3, make: (r) => mix(0.45, [0, 0.9, env(pluck(0.25, between(r, 125, 160), r, 0.5, 0.8), 0.001, 0.035)], [0, 0.5, burst(0.05, 1500, 1, 0.007, r)], [0.02, 0.9, env(swish(0.4, 3800, 1300, r), 0.01, 0.1)]) },
  arrow_hit: { n: 3, make: (r) => mix(0.35, [0, 1, wood(r, between(r, 250, 330), 0.7)], [0, 0.6, burst(0.04, 2100, 0.9, 0.006, r)], [0.01, 0.4, gen(0.3, (t) => Math.sin(2 * Math.PI * 95 * t) * Math.sin(2 * Math.PI * 27 * t) * Math.exp(-t / 0.07))]) },
  death: { n: 4, make: (r, i) => mix(0.8, [0, 0.5, burst(0.2, 600, 0.8, 0.05, r)], [0.16, 1, thump(0.4, 130, 62, 0.08)], [0.16, 0.6, env(brown(0.4, r), 0.002, 0.06)], [0.18, 0.35, i % 2 ? jingle(0.4, 18, r) : leaves(0.3, 16, r)], [0.32, 0.45, thump(0.3, 110, 70, 0.05)]) },
  collapse: {
    n: 2,
    make: (r) => {
      const front = (u: number): number => u ** 1.7
      const beams = grains(2.6, 38, r, (q) => wood(q, between(q, 130, 420), 1.4), front)
      const stones = grains(2.6, 90, r, (q) => mix(0.2, [0, 0.7, thump(0.15, between(q, 160, 320), between(q, 80, 160), 0.03)], [0, 0.5, burst(0.08, between(q, 700, 2600), 1, 0.014, q)]), front)
      const rumble = map(filter(brown(3, r), 'low', 260), (v, t) => v * Math.min(1, t / 0.08) * Math.exp(-t / 0.75))
      const dust = map(filter(noise(3, r), 'band', 1500, 0.5), (v, t) => v * Math.min(1, t / 0.4) * Math.exp(-t / 0.8))
      return mix(3, [0, 1.6, rumble], [0, 0.7, beams], [0, 0.7, stones], [0, 0.18, dust], [0, 1, thump(0.8, 90, 42, 0.2)])
    },
  },
  horn: { n: 2, make: (r, i) => room(mix(2, [0, 0.7, horn(0.5, midi(50 + i * 2), r, 1.2)], [0.46, 0.8, horn(1.35, midi(57 + i * 2), r, 1.3)]), 0.5, 0.6, 3) },
  denied: { n: 2, make: (r) => mix(0.4, [0, 0.9, env(modes(0.2, [[196, 1, 0.05], [392, 0.5, 0.03], [590, 0.3, 0.02]], r, 0.01), 0.002, 0.05)], [0.12, 1, env(modes(0.25, [[156, 1, 0.07], [312, 0.5, 0.04], [470, 0.3, 0.02]], r, 0.01), 0.002, 0.06)]) },
  click: { n: 2, make: (r) => mix(0.12, [0, 1, wood(r, 760, 0.4)], [0, 0.5, burst(0.03, 2600, 1, 0.004, r)]) },
  chat: { n: 2, make: (r, i) => mix(0.7, [0, 0.6, lute(0.6, 74 + i, r)], [0.11, 0.7, lute(0.6, 81 + i, r)]) },
  victory: {
    n: 1,
    make: (r) => fanfare(4.6, r, [[0, 0.3, 62], [0.3, 0.3, 62], [0.6, 0.6, 66], [1.2, 0.3, 64], [1.5, 0.3, 66], [1.8, 0.7, 69], [2.5, 1.9, 74]], [[0, 0.6, 50], [0.6, 0.6, 50], [1.2, 0.6, 52], [1.8, 0.7, 54], [2.5, 1.9, 50], [2.5, 1.9, 57]], [0, 0.6, 1.2, 1.8, 2.5, 2.65, 2.8, 3.1]),
  },
  defeat: {
    n: 1,
    make: (r) => fanfare(4.8, r, [[0, 0.9, 62], [0.95, 0.7, 60], [1.7, 0.9, 58], [2.7, 1.9, 57]], [[0, 0.9, 50], [0.95, 0.7, 48], [1.7, 0.9, 46], [2.7, 1.9, 38]], [0, 1.7, 2.7]),
  },
  bird: {
    n: 5,
    make: (r, i) => {
      const f = between(r, 2700, 4200)
      const n = 3 + ((i * 2) % 5)
      const step = between(r, 0.09, 0.2)
      return room(chirps(n * step + 0.2, Array.from({ length: n }, (_, k) => [k * step, step * between(r, 0.5, 0.85), f * between(r, 0.85, 1.15), f * between(r, 0.8, 1.3)])), 0.3, 0.4, i)
    },
  },
  jungle_bird: {
    n: 4,
    make: (r, i) => {
      const f = between(r, 900, 1700)
      return room(i % 2 ? chirps(1.3, [[0, 0.3, f, f * 1.7], [0.4, 0.3, f, f * 1.7], [0.8, 0.45, f * 1.1, f * 2]]) : chirps(1.2, Array.from({ length: 7 }, (_, k) => [k * 0.14, 0.1, f * (1.6 - k * 0.09), f * (1.3 - k * 0.08)])), 0.45, 0.5, i)
    },
  },
  lute_low: { n: 1, make: (r) => pluck(1.9, midi(50), r, 0.5, 0.45) },
  lute_mid: { n: 1, make: (r) => pluck(1.7, midi(59), r, 0.5, 0.45) },
  lute_high: { n: 1, make: (r) => pluck(1.5, midi(68), r, 0.5, 0.4) },
  flute_low: { n: 1, make: (r) => flute(2.2, midi(67), r) },
  flute_high: { n: 1, make: (r) => flute(2.2, midi(74), r) },
  tabor: { n: 2, make: (r, i) => (i ? mix(0.25, [0, 1, burst(0.2, 700, 0.8, 0.03, r)], [0, 0.7, thump(0.2, 190, 150, 0.04)]) : drum(r, 84, 0.16)) },
}

/** Pomalá vlna, která po `sec` sekundách přesně navazuje. */
const slow = (sec: number, turns: number, phase = 0) => (t: number): number => 0.5 + 0.5 * Math.sin((2 * Math.PI * turns * t) / sec + phase)

/** Cvrkání: rychle klapající vysoký tón, v dávkách. */
const crickets = (sec: number, f: number, rate: number, bursts: number, phase: number): Wave =>
  gen(sec, (t) => {
    const cyc = (t * bursts) / sec + phase
    const on = cyc % 1 < 0.55 ? Math.sin((Math.PI * (cyc % 1)) / 0.55) : 0
    const n = Math.round(rate * sec) / sec
    return Math.sin(2 * Math.PI * (Math.round(f * sec) / sec) * t) * Math.max(0, Math.sin(2 * Math.PI * n * t)) ** 2 * on
  })

export const LOOPS: Record<string, { sec: number; make: (r: Rng, sec: number) => Wave }> = {
  wind: {
    sec: 12,
    make: (r, s) => {
      const [a, b] = [slow(s, 1), slow(s, 3, 1)]
      const body = filter(noise(s, r), 'band', (t) => 260 + 260 * a(t) + 120 * b(t), 0.9, true)
      const hiss = filter(noise(s, r), 'band', (t) => 1100 + 900 * b(t), 1.2, true)
      return mix(s, [0, 1, map(body, (v, t) => v * (0.45 + 0.4 * a(t) + 0.15 * b(t)))], [0, 0.25, map(hiss, (v, t) => v * a(t) ** 2)])
    },
  },
  waves: {
    sec: 12,
    make: (r, s) => {
      // dvě vlny za smyčku: rychle naběhne, pomalu se stáhne
      const swell = (t: number, off: number): number => {
        const u = ((t / s) * 2 + off) % 1
        return u < 0.3 ? (u / 0.3) ** 2 : ((1 - u) / 0.7) ** 1.7
      }
      const low = filter(noise(s, r), 'low', 420, 0.6, true)
      const foam = filter(noise(s, r), 'band', (t) => 1200 + 1800 * swell(t, 0), 0.6, true)
      return mix(s, [0, 0.8, map(low, (v, t) => v * (0.25 + 0.75 * swell(t, 0.06)))], [0, 0.7, map(foam, (v, t) => v * (0.08 + swell(t, 0)))])
    },
  },
  crickets: { sec: 8, make: (r, s) => mix(s, [0, 0.5, crickets(s, 4300, 31, 9, 0)], [0, 0.35, crickets(s, 4720, 27, 7, 0.4)], [0, 0.25, crickets(s, 5150, 35, 11, 0.7)], [0, 0.06, filter(noise(s, r), 'band', 5000, 1, true)]) },
  jungle: {
    sec: 10,
    make: (r, s) => {
      const hum = filter(noise(s, r), 'band', 3300, 5, true)
      const frogs = gen(s, (t) => {
        const c = (t * 12) / s
        const u = c % 1
        return u < 0.3 ? Math.sin(2 * Math.PI * 520 * t) * Math.max(0, Math.sin(2 * Math.PI * 44 * t)) * Math.sin((Math.PI * u) / 0.3) * (Math.floor(c) % 3 === 0 ? 1 : 0.4) : 0
      })
      return mix(s, [0, 0.8, map(hum, (v, t) => v * (0.6 + 0.4 * slow(s, 20)(t)))], [0, 0.25, crickets(s, 5600, 48, 14, 0.2)], [0, 0.16, frogs], [0, 0.5, filter(brown(s, r), 'low', 500, 0.7, true)])
    },
  },
  drone: {
    sec: 8,
    make: (_r, s) => {
      // kvinta D a A se slabými harmonickými, celé násobky délky smyčky
      const f = (hz: number): number => Math.round(hz * s) / s
      const voice = (hz: number, ph: number) => (t: number): number =>
        [1, 0.6, 0.45, 0.25, 0.2, 0.1].reduce((sum, a, k) => sum + a * Math.sin(2 * Math.PI * f(hz) * (k + 1) * t + ph * k), 0)
      const [d, d2, a] = [voice(73.4, 0), voice(73.8, 1), voice(110, 2)]
      return filter(gen(s, (t) => 0.5 * d(t) + 0.35 * d2(t) + 0.4 * a(t) * (0.7 + 0.3 * slow(s, 1)(t))), 'low', 900, 0.7, true)
    },
  },
}

/** Značka na začátku souboru, podle které si hra srovná posun dekodéru. */
export const marker = (): Wave => gain(gen(0.004, (t) => Math.sin(2 * Math.PI * 1000 * t)), 0.7)
