// Měření zvuků. Uši nenahradí, ale chytí lupance, přebuzení a nevyrovnanou hlasitost.
import { SR, Wave, db, loudness, peak } from './synth'

export interface Report {
  peak: number // dBFS
  loud: number // dB, nejhlasitějších 100 ms
  dc: number // stejnosměrná složka vůči plnému rozsahu
  edge: number // největší hodnota na krajích
  centroid: number // těžiště spektra v Hz
  hush: number // největší podíl délky, kdy je před koncem ticho
}

/** Délka ticha (pod -60 dB) od začátku a na konci vůči celku. */
function hush(w: Wave): number {
  const loud = (v: number): boolean => Math.abs(v) > 0.001
  const from = w.findIndex(loud)
  let to = w.length - 1
  while (to > 0 && !loud(w[to])) to--
  return from < 0 ? 1 : (from + w.length - 1 - to) / w.length
}

/** Výkonové spektrum výřezu délky 2^k (Hannovo okno). */
export function spectrum(w: Wave, from: number, size: number): Float64Array {
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let i = 0; i < size; i++) re[i] = (w[from + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size))
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1
    for (; j & bit; bit >>= 1) j ^= bit
    j ^= bit
    if (i < j) [re[i], re[j]] = [re[j], re[i]]
  }
  for (let len = 2; len <= size; len <<= 1) {
    for (let k = 0; k < len / 2; k++) {
      const [c, s] = [Math.cos((-2 * Math.PI * k) / len), Math.sin((-2 * Math.PI * k) / len)]
      for (let i = k; i < size; i += len) {
        const j = i + len / 2
        const [x, y] = [re[j] * c - im[j] * s, re[j] * s + im[j] * c]
        ;[re[j], im[j], re[i], im[i]] = [re[i] - x, im[i] - y, re[i] + x, im[i] + y]
      }
    }
  }
  return new Float64Array(size / 2).map((_, i) => re[i] ** 2 + im[i] ** 2)
}

export function measure(w: Wave): Report {
  let [num, den] = [0, 0]
  for (let at = 0; at < w.length; at += 1024) {
    spectrum(w, at, 1024).forEach((p, i) => {
      num += (p * i * SR) / 1024
      den += p
    })
  }
  return {
    peak: db(peak(w)),
    loud: loudness(w),
    dc: Math.abs(w.reduce((a, v) => a + v, 0) / w.length),
    edge: Math.max(...[...w.slice(0, 3), ...w.slice(-3)].map(Math.abs)),
    centroid: num / den,
    hush: hush(w),
  }
}

const BANDS = 20
const STEPS = 6
/**
 * Otisk zvuku pro porovnání: energie v pásmech po třetinách oktávy a jak se vyvíjí v čase.
 * Dva zvuky se stejným otiskem ucho rozezná těžko.
 */
export function print(w: Wave): Float64Array {
  const out = new Float64Array(BANDS * STEPS)
  const hops = Math.max(STEPS, Math.ceil(w.length / 1024))
  for (let h = 0; h < hops; h++) {
    const s = Math.min(STEPS - 1, Math.floor(STEPS * Math.min(1, (h * 1024) / SR / 0.6) ** 0.6)) // začátek je nejdůležitější
    spectrum(w, h * 1024, 2048).forEach((p, i) => {
      const hz = (i * SR) / 2048
      const b = Math.floor((Math.log2(Math.max(hz, 1) / 70) / 7.3) * BANDS)
      if (b >= 0 && b < BANDS) out[s * BANDS + b] += p
    })
  }
  const top = Math.max(...out)
  return out.map((v) => Math.max(-50, 10 * Math.log10(v / top + 1e-9)))
}

/** Průměrný rozdíl dvou otisků v dB, délka se počítá zvlášť. */
export function apart(a: Float64Array, b: Float64Array): number {
  return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length
}

const LONG = 16384 // okno, které rozliší sousední půltóny i v hloubce

/** Kolik energie má která z dvanácti výšek, 0 = C. Jen spodní pásmo, výš už zní alikvóty. */
export function chroma(w: Wave, lo = 120, hi = 700): Float64Array {
  const out = new Float64Array(12)
  for (let at = 0; at < w.length; at += LONG / 2) {
    spectrum(w, at, LONG).forEach((p, i) => {
      const hz = (i * SR) / LONG
      if (hz >= lo && hz <= hi) out[Math.round(12 * Math.log2(hz / 440) + 69) % 12] += p
    })
  }
  return out
}

/** Nejsilnější výška (MIDI) po čtvrtinách délky, ukáže, kam melodie míří. */
export function line(w: Wave, lo = 120, hi = 1200): number[] {
  return [0, 1, 2, 3].map((q) => {
    const sum = new Float64Array(LONG / 2)
    for (let at = (q * w.length) / 4; at < ((q + 1) * w.length) / 4; at += LONG / 2) spectrum(w, Math.floor(at), LONG).forEach((p, i) => (sum[i] += p))
    const from = Math.ceil((lo * LONG) / SR)
    const band = sum.slice(from, Math.floor((hi * LONG) / SR))
    return 12 * Math.log2(((from + band.indexOf(Math.max(...band))) * SR) / LONG / 440) + 69
  })
}

/** Časy nasazení: kde hlasitost za 40 ms vyskočí o 3 dB. */
export function strikes(w: Wave): number[] {
  const hop = Math.round(0.01 * SR)
  const level = Array.from({ length: Math.floor(w.length / hop) }, (_, i) => db(Math.sqrt(w.slice(i * hop, (i + 2) * hop).reduce((s, v) => s + v * v, 0) / (2 * hop))))
  const out: number[] = []
  level.forEach((v, i) => {
    const before = Math.min(...level.slice(Math.max(0, i - 4), i), i ? Infinity : -90)
    if (v > -40 && v - before > 3 && i * 0.01 - (out.at(-1) ?? -1) > 0.1) out.push(i * 0.01)
  })
  return out
}
