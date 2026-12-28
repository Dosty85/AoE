// Krajina: ptáci a smyčky větru, moře a hmyzu.
import { Rng, Wave, between, brown, filter, gen, map, mix, noise, room } from '../synth'
import { Recipes, chirps } from '../parts'
import { din } from './fight'

export const BIRDS: Recipes = {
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

export const NATURE_LOOPS: Record<string, { sec: number; make: (r: Rng, sec: number) => Wave }> = {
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
  // vřava za obzorem, zní podle počtu bojujících
  din: { sec: 9, make: (r, s) => din(r, s) },
}
