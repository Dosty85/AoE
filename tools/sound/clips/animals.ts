// Zvířata a rybolov. Hlasy jsou jako u koní a velblouda: pilový zdroj a rezonance krku.
import { Rng, Wave, between, brown, burst, env, filter, gen, map, mix, noise, thump } from '../synth'
import { Layer, Recipes, creak, growl, leaves, one, open, saw, snort, throat } from '../parts'

/** Náběh a konec hlasu, `out` = podíl délky, po který doznívá. */
const breath = (w: Wave, sec: number, out: number): Wave => map(w, (v, t) => v * Math.min(1, t / 0.03) * Math.min(1, (sec - t) / (sec * out)))
/** Tělo dopadlo do trávy. */
const fall = (r: Rng, size = 1): Wave => mix(0.4, [0, 1, thump(0.35, 130 / size, 60 / size, 0.06 * size)], [0, 0.4, env(brown(0.3, r), 0.002, 0.05)], [0.02, 0.2, leaves(0.25, 8, r)])

/** Zabečení: hlas nosem, který se třese a ke konci klesne. */
function bleat(sec: number, r: Rng, f: number, drop = 0.16): Wave {
  const [rate, ph] = [between(r, 9, 12), r() * 6]
  const shake = (t: number): number => Math.sin(2 * Math.PI * rate * t + ph)
  const src = saw(sec, (t) => f * (1 + 0.035 * shake(t)) * (1 - drop * (t / sec) ** 2))
  const v = throat(src, [[(t) => 560 + 260 * Math.sin((Math.PI * t) / sec), 4, 1], [1750, 6, 0.8], [2750, 7, 0.4]])
  return breath(map(v, (x, t) => x * (0.62 + 0.38 * shake(t))), sec, 0.3)
}

/** Hudrování: rychlá řada slabik, které seběhnou dolů. */
function gobble(sec: number, r: Rng, f: number): Wave {
  const n = Math.round(sec * 15)
  return mix(sec, ...Array.from({ length: n }, (_, k): Layer => {
    const top = f * (1.15 - (0.4 * k) / n) * between(r, 0.95, 1.05)
    const len = 0.055
    const src = saw(len, (t) => top * (1.25 - 0.5 * (t / len)))
    return [k / 15 + r() * 0.006, 0.5 + 0.5 * Math.sin((Math.PI * (k + 1)) / (n + 1)), map(throat(src, [[950, 3, 1], [2100, 5, 0.6]]), (v, t) => v * Math.sin((Math.PI * t) / len))]
  }))
}

/** Pípnutí srny: tenký hlas skoro bez alikvót, uprostřed se zlomí nahoru. */
const peep = (sec: number, r: Rng, f: number, lift = 0.25): Wave => {
  const src = saw(sec, (t) => f * (1 + lift * Math.sin((Math.PI * t) / sec)))
  return breath(mix(sec, [0, 1, filter(src, 'low', f * 1.6)], [0, 0.18, filter(noise(sec, r), 'band', 3200, 1.5)]), sec, 0.5)
}

/** Chrochtnutí: pár drsných rázů za sebou a odfrknutí. */
const grunt = (sec: number, r: Rng, f = 78): Wave => {
  const src = saw(sec, (t) => f * (1.2 - 0.35 * (t / sec)) * between(r, 0.9, 1.1))
  const v = throat(mix(sec, [0, 1, src], [0, 0.35, noise(sec, r)]), [[430, 3, 1], [1050, 4, 0.7], [2100, 4, 0.25]])
  return breath(map(v, (x, t) => Math.tanh(x * 3) * (0.55 + 0.45 * Math.sin(2 * Math.PI * 31 * t))), sec, 0.5)
}

/** Kvičení: vysoký přeskakující hlas s chrapotem. */
const squeal = (sec: number, r: Rng, from: number, to: number): Wave => {
  const src = saw(sec, (t) => (from + (to - from) * (t / sec)) * (1 + 0.05 * Math.sin(2 * Math.PI * 37 * t)) * between(r, 0.95, 1.05))
  return breath(map(throat(mix(sec, [0, 1, src], [0, 0.3, noise(sec, r)]), [[1300, 3, 1], [2500, 4, 0.9], [3800, 5, 0.4]]), (v) => Math.tanh(v * 2)), sec, 0.3)
}

/** Vlčí hlas: skoro čistý tón, výšku udává `f`. */
const canine = (sec: number, r: Rng, f: (u: number) => number, air = 0.06): Wave => {
  let ph = 0
  const hiss = filter(noise(sec, r), 'band', 1500, 0.8)
  return gen(sec, (t, i) => {
    ph += (2 * Math.PI * f(t / sec) * (1 + 0.008 * Math.sin(2 * Math.PI * 5.5 * t))) / 44100
    return Math.sin(ph) + 0.45 * Math.sin(2 * ph) + 0.2 * Math.sin(3 * ph) + 0.08 * Math.sin(4 * ph) + air * hiss[i]
  })
}
export const howl = (r: Rng, f: number): Wave =>
  breath(canine(1.7, r, (u) => f * (u < 0.2 ? 0.7 + 1.5 * u : u < 0.65 ? 1 : 1 - 0.75 * (u - 0.65))), 1.7, 0.45)
const yelp = (sec: number, r: Rng, f: number): Wave => breath(canine(sec, r, (u) => f * (1.25 - 0.6 * u), 0.3), sec, 0.5)

/** Kapky a bublinky na hladině. */
const drops = (sec: number, n: number, r: Rng): Wave =>
  mix(sec, ...Array.from({ length: n }, (): Layer => {
    const f = between(r, 700, 1700)
    return [r() * sec * 0.85, between(r, 0.3, 1), map(thump(0.05, f * 0.7, f, 0.014), (v) => v)]
  }))

export const ANIMALS: Recipes = {
  sheep: one((r, i) => bleat([0.75, 0.6, 0.85][i], r, [300, 340, 270][i]), 3),
  select_sheep: one((r, i) => bleat(0.42, r, [350, 310][i], 0.06), 2),
  sheep_hurt: one((r, i) => bleat(0.3, r, [430, 400][i], 0.3), 2),
  sheep_die: one((r) => mix(1, [0, 1, bleat(0.65, r, 390, 0.5)], [0.55, 0.9, fall(r)])),

  turkey: one((r, i) => gobble([0.95, 0.75][i], r, [640, 720][i]), 2),
  select_turkey: one((r, i) => gobble(0.42, r, [700, 620][i]), 2),
  turkey_hurt: one((r, i) => mix(0.3, [0, 1, squeal(0.18, r, [950, 1050][i], 700)], [0.03, 0.25, leaves(0.25, 16, r)]), 2),
  turkey_die: one((r) => mix(0.9, [0, 1, squeal(0.3, r, 1050, 480)], [0, 0.6, leaves(0.6, 46, r)], [0.45, 0.6, fall(r, 0.8)])),

  deer: one((r, i) => mix(0.6, [0, 1, peep(0.28, r, [560, 620][i])], ...(i ? [[0.33, 0.7, peep(0.2, r, 590)] as Layer] : [])), 2),
  deer_hurt: one((r, i) => peep(0.26, r, [780, 850][i], 0.4), 2),
  deer_die: one((r) => mix(1, [0, 1, peep(0.5, r, 760, -0.35)], [0.45, 1, fall(r, 1.1)])),

  boar: one((r, i) => mix(0.75, [0, 0.9, grunt(0.2, r)], [0.27, 1, grunt(0.24, r, 70)], ...(i ? [[0.52, 0.5, snort(0.2, r)] as Layer] : [])), 2),
  boar_attack: one((r, i) => mix(1, [0, 0.9, grunt(0.22, r, 92)], [0.17, 1, squeal(0.6, r, [520, 470][i], [980, 900][i])], [0.6, 0.8, grunt(0.35, r, 100)]), 2),
  boar_hurt: one((r, i) => mix(0.35, [0, 1, squeal(0.24, r, [900, 820][i], 620)], [0.05, 0.7, grunt(0.25, r, 95)]), 2),
  boar_die: one((r) => mix(1.4, [0, 1, squeal(0.8, r, 980, 380)], [0.65, 0.6, grunt(0.35, r, 60)], [0.8, 1.2, fall(r, 1.5)])),

  wolf: one((r, i) => open(howl(r, [430, 480][i]), 121 + i, 0.4, 0.5), 2),
  wolf_attack: one((r, i) => {
    // zavrčení, ze kterého vyrazí štěknutí
    const teeth = map(filter(noise(0.75, r), 'band', 2300, 1.2), (v, t) => v * (0.5 + 0.5 * Math.sin(2 * Math.PI * 34 * t)) * Math.sin((Math.PI * t) / 0.75))
    const bark = breath(throat(mix(0.16, [0, 1, saw(0.16, (t) => [330, 300][i] * (1.3 - 3 * t))], [0, 0.6, noise(0.16, r)]), [[750, 3, 1], [1500, 4, 0.8]]), 0.16, 0.5)
    return mix(0.95, [0, 1, growl(0.75, r, 88, 0.45)], [0, 0.5, teeth], [0.66, 2.2, bark])
  }, 2),
  wolf_hurt: one((r, i) => mix(0.35, [0, 1, yelp(0.17, r, [980, 880][i])], [0.18, 0.6, yelp(0.13, r, 780)]), 2),
  wolf_die: one((r) => mix(1.2, [0, 1, yelp(0.2, r, 920)], [0.22, 0.8, breath(canine(0.6, r, (u) => 620 * (1 - 0.45 * u), 0.2), 0.6, 0.6)], [0.75, 1.1, fall(r, 1.1)])),
}

export const FISHING: Recipes = {
  // síť plácne o hladinu a zůstane po ní pár bublin
  fish_cast: one((r) => mix(0.7, [0, 0.9, thump(0.2, 260, 120, 0.035)], [0, 0.9, env(filter(noise(0.45, r), 'band', (t) => 2300 - 2600 * t, 0.7), 0.012, 0.08)], [0.1, 0.45, drops(0.55, 9, r)]), 3),
  // lano zavrže, z plné sítě kape a ryba sebou mrská
  fish_haul: one((r) => {
    const rope = creak(0.5, r, 26, 48, 560)
    const water = map(filter(noise(0.6, r), 'band', (t) => 900 + 1400 * t, 0.8), (v, t) => v * Math.sin((Math.PI * t) / 0.6) ** 2)
    const flaps = [0.42, 0.5, 0.57].map((at): Layer => [at + r() * 0.02, between(r, 0.8, 1.2), burst(0.06, between(r, 900, 1300), 1, 0.012, r)])
    return mix(0.8, [0, 0.7, rope], [0.05, 0.3, water], [0.2, 0.9, drops(0.55, 16, r)], ...flaps)
  }, 3),
}
