// Stavební kameny syntézy. Všechno je pole vzorků (mono, 44,1 kHz) a čisté funkce nad ním.
import { RNG } from '@shared/sim/rng'

export const SR = 44100
export type Wave = Float32Array
export type Rng = () => number

export const rng = (seed: number): Rng => {
  const r = new RNG(seed)
  return () => r.next()
}
export const between = (r: Rng, lo: number, hi: number): number => lo + (hi - lo) * r()
export const silence = (sec: number): Wave => new Float32Array(Math.round(sec * SR))
export const midi = (n: number): number => 440 * 2 ** ((n - 69) / 12)

/** Vzorek po vzorku z času v sekundách. */
export function gen(sec: number, f: (t: number, i: number) => number): Wave {
  const w = silence(sec)
  for (let i = 0; i < w.length; i++) w[i] = f(i / SR, i)
  return w
}

export const noise = (sec: number, r: Rng): Wave => gen(sec, () => r() * 2 - 1)

/** Hluk, kde jsou hloubky silnější (vítr, dunění). */
export function brown(sec: number, r: Rng): Wave {
  let y = 0
  return gen(sec, () => (y = y * 0.985 + (r() * 2 - 1) * 0.15))
}

export const map = (w: Wave, f: (v: number, t: number) => number): Wave => w.map((v, i) => f(v, i / SR))
export const gain = (w: Wave, k: number): Wave => w.map((v) => v * k)
/** Náběh a exponenciální doznění; `decay` = čas do poklesu na třetinu. */
export const env = (w: Wave, attack: number, decay: number): Wave =>
  map(w, (v, t) => v * Math.min(1, t / attack) * Math.exp(-Math.max(0, t - attack) / decay))

type Kind = 'low' | 'high' | 'band' | 'shelf'

/** Filtr druhého řádu. Frekvence se smí měnit v čase. `loop` = smyčka bez švu. */
export function filter(w: Wave, kind: Kind, freq: number | ((t: number) => number), q = 0.707, loop = false): Wave {
  const out = new Float32Array(w.length)
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  let [b0, b1, b2, a1, a2] = [0, 0, 0, 0, 0]
  const set = (f: number): void => {
    const o = (2 * Math.PI * Math.min(f, SR * 0.45)) / SR
    const [c, al] = [Math.cos(o), Math.sin(o) / (2 * q)]
    let a0 = 1 + al
    a1 = -2 * c
    a2 = 1 - al
    if (kind === 'low') [b0, b1, b2] = [(1 - c) / 2, 1 - c, (1 - c) / 2]
    else if (kind === 'high') [b0, b1, b2] = [(1 + c) / 2, -1 - c, (1 + c) / 2]
    else if (kind === 'band') [b0, b1, b2] = [al, 0, -al]
    else {
      // výšky +4 dB, část váhy podle BS.1770
      const A = 10 ** (4 / 40)
      const s = 2 * Math.sqrt(A) * al
      b0 = A * (A + 1 + (A - 1) * c + s)
      b1 = -2 * A * (A - 1 + (A + 1) * c)
      b2 = A * (A + 1 + (A - 1) * c - s)
      a0 = A + 1 - (A - 1) * c + s
      a1 = 2 * (A - 1 - (A + 1) * c)
      a2 = A + 1 - (A - 1) * c - s
    }
    ;[b0, b1, b2, a1, a2] = [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0]
  }
  if (typeof freq === 'number') set(freq)
  for (let pass = loop ? 0 : 1; pass < 2; pass++) {
    for (let i = 0; i < w.length; i++) {
      if (typeof freq === 'function' && i % 32 === 0) set(freq(i / SR))
      const x = w[i]
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      out[i] = y
    }
  }
  return out
}

/** Úder do tělesa: součet doznívajících vlastních kmitů [frekvence, síla, doznění]. */
export function modes(sec: number, list: [number, number, number][], r: Rng, detune = 0.03): Wave {
  const parts = list.map(([f, a, d]) => ({ w: 2 * Math.PI * f * between(r, 1 - detune, 1 + detune), a: a * between(r, 0.7, 1.2), d, p: r() * 0.6 }))
  return gen(sec, (t) => parts.reduce((s, m) => s + m.a * Math.sin(m.w * t + m.p) * Math.exp(-t / m.d), 0) * Math.min(1, t / 0.0006))
}

/** Krátký šum v pásmu kolem f. */
export const burst = (sec: number, f: number, q: number, decay: number, r: Rng): Wave =>
  env(filter(noise(sec, r), 'band', f, q), 0.001, decay)

/** Tupá rána: tón, který rychle klesne. */
export const thump = (sec: number, from: number, to: number, decay: number): Wave => {
  let ph = 0
  return gen(sec, (t) => {
    ph += (2 * Math.PI * (to + (from - to) * Math.exp(-t / 0.025))) / SR
    return Math.sin(ph) * Math.min(1, t / 0.002) * Math.exp(-t / decay)
  })
}

/** Složí vrstvy [začátek, síla, zvuk] do jednoho zvuku. Vrstva, která končí dřív, se na konci ztiší, ať nelupne. */
export function mix(sec: number, ...layers: [number, number, Wave][]): Wave {
  const out = silence(sec)
  for (const [at, k, w] of layers) {
    const o = Math.round(at * SR)
    const fade = o + w.length < out.length ? Math.min(w.length / 2, 0.02 * SR) : 0
    for (let i = 0; i < w.length && o + i < out.length; i++) out[o + i] += w[i] * k * Math.min(1, fade ? (w.length - 1 - i) / fade : 1)
  }
  return out
}

/** Drnknutá struna (Karplus-Strong) s jemným doladěním. */
export function pluck(sec: number, freq: number, r: Rng, damp = 0.5, soft = 0.5): Wave {
  const period = SR / freq - damp
  const n = Math.floor(period)
  const frac = period - n
  const line = new Float32Array(n + 1)
  let lp = 0
  for (let i = 0; i <= n; i++) line[i] = lp += (r() * 2 - 1 - lp) * soft
  const pick = Math.max(1, Math.floor(n * 0.18)) // místo drnknutí ubere některé harmonické
  const exc = line.map((v, i) => v - line[(i + pick) % (n + 1)])
  const mean = exc.reduce((a, b) => a + b, 0) / exc.length
  const y = silence(sec)
  const keep = Math.exp(-1 / (freq * 1.1))
  for (let i = 0; i < y.length; i++) {
    if (i <= n) {
      y[i] = exc[i] - mean
      continue
    }
    const a = y[i - n]
    const b = i - n - 1 >= 0 ? y[i - n - 1] : 0
    const c = i - n - 2 >= 0 ? y[i - n - 2] : 0
    const d0 = a + (b - a) * frac
    const d1 = b + (c - b) * frac
    y[i] = keep * (d0 * (1 - damp) + d1 * damp)
  }
  // tělo nástroje
  return mix(sec, [0, 1, y], [0, 0.5, filter(y, 'band', 210, 2)], [0, 0.3, filter(y, 'band', 480, 2)])
}

/** Roh: harmonické se s náběhem rozjasní, tón lehce kolísá. */
export function horn(sec: number, freq: number, r: Rng, bright = 1): Wave {
  let ph = 0
  const breath = filter(noise(sec, r), 'band', freq * 3, 1)
  const w = gen(sec, (t, i) => {
    const amp = Math.min(1, t / 0.07) * Math.min(1, Math.max(0, sec - t) / 0.16)
    const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.2 * t) * Math.min(1, t / 0.5) - 0.03 * Math.exp(-t / 0.03)
    ph += (2 * Math.PI * freq * vib) / SR
    let s = 0
    for (let h = 1; h <= 14; h++) s += (Math.sin(ph * h) / h) * Math.exp(-h / (1.5 + 4.5 * bright * amp))
    return (s + breath[i] * 0.05) * amp
  })
  return filter(w, 'low', 3200)
}

/** Flétna: skoro čistý tón, dech a pomalé vibrato. */
export function flute(sec: number, freq: number, r: Rng): Wave {
  let ph = 0
  const breath = filter(noise(sec, r), 'band', freq * 2, 1.5)
  return gen(sec, (t, i) => {
    const amp = Math.min(1, t / 0.06) * Math.min(1, Math.max(0, sec - t) / 0.25)
    const depth = Math.min(1, Math.max(0, t - 0.25) / 0.5)
    ph += (2 * Math.PI * freq * (1 + 0.005 * depth * Math.sin(2 * Math.PI * 4.7 * t))) / SR
    const puff = 0.12 + 0.35 * Math.exp(-t / 0.04)
    return amp * (1 + 0.08 * depth * Math.sin(2 * Math.PI * 4.7 * t)) * (Math.sin(ph) + 0.22 * Math.sin(2 * ph) + 0.09 * Math.sin(3 * ph) + breath[i] * puff)
  })
}

/** Krátký dozvuk venkovního prostoru, ať zvuky nejsou suché. */
export function room(w: Wave, amount: number, tail: number, seed: number): Wave {
  const r = rng(seed)
  const out = new Float32Array(w.length + Math.round(tail * SR))
  out.set(w)
  const soft = filter(w, 'low', 2600)
  for (let k = 0; k < 26; k++) {
    const at = Math.round((0.011 + tail * (k / 26) ** 1.4 * between(r, 0.85, 1.15)) * SR)
    const g = (amount * Math.exp((-3.2 * at) / SR / tail) * (r() < 0.5 ? -1 : 1)) / 2.2
    for (let i = 0; i < soft.length && at + i < out.length; i++) out[at + i] += soft[i] * g
  }
  return out
}

/** Hlasitost nejsilnějších 100 ms v dB, vážená jako BS.1770. */
export function loudness(w: Wave): number {
  const k = filter(filter(w, 'high', 38, 0.5), 'shelf', 1680)
  const n = Math.min(k.length, Math.round(0.1 * SR))
  let sum = 0
  let best = 0
  for (let i = 0; i < k.length; i++) {
    sum += k[i] ** 2
    if (i >= n) sum -= k[i - n] ** 2
    best = Math.max(best, sum)
  }
  return 10 * Math.log10(best / Math.round(0.1 * SR) + 1e-12)
}

export const peak = (w: Wave): number => w.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
export const db = (v: number): number => 20 * Math.log10(v + 1e-9)

const QUIET = 0.0015 // -56 dB

/** Srovná hlasitost na -19 dB, špičky měkce zkrotí pod -3 dB, uklidí stejnosměrnou složku, okraje a ticho na konci. */
export function finish(w: Wave, loop = false): Wave {
  let out = filter(w, 'high', 35, 0.707, loop)
  const want = loop ? -25 : -19
  const top = 0.68
  for (let i = 0; i < 4; i++) {
    out = gain(out, 10 ** ((want - loudness(out)) / 20))
    out = out.map((v) => top * Math.tanh(v / top))
  }
  if (loop) return out
  const mean = out.reduce((s, v) => s + v, 0) / out.length
  let end = out.length
  while (end > SR * 0.1 && Math.abs(out[end - 1]) < QUIET) end-- // tichý ocas by jen zabíral místo a hlas
  out = out.slice(0, end).map((v) => v - mean)
  const [a, b] = [Math.round(0.001 * SR), Math.min(Math.round(0.03 * SR), out.length >> 2)]
  for (let i = 0; i < a; i++) out[i] *= i / a
  for (let i = 0; i < b; i++) out[out.length - 1 - i] *= i / b
  return out
}
