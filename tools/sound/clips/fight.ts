// Boj zblízka i na dálku.
import { Rng, Wave, between, brown, burst, env, filter, gen, map, mix, modes, noise, pluck, thump } from '../synth'
import { Layer, Recipes, boom, creak, flames, flesh, jingle, leaves, metal, one, open, rubble, splinters, stone, swish, wood } from '../parts'

const clang = (r: Rng): Wave =>
  mix(0.8, [0, 0.8, metal(r, between(r, 1050, 1750), between(r, 0.07, 0.13))], [0, 0.7, burst(0.06, 4200, 0.7, 0.008, r)], [0, 0.4, wood(r, 420, 0.5)], [0.02, 0.2, swish(0.16, 5200, 2600, r)])
/** Hrot v něčem: tělo rány a chvění dříku. */
const quiver = (f: number): Wave => gen(0.3, (t) => Math.sin(2 * Math.PI * f * t) * Math.sin(2 * Math.PI * 27 * t) * Math.exp(-t / 0.07))
const spray = (sec: number, r: Rng, f = 1400): Wave => map(filter(noise(sec, r), 'band', (t) => f + 500 * t, 0.6), (v, t) => v * Math.min(1, t / 0.03) * Math.exp(-t / (sec * 0.28)))

/** To nejběžnější, hned od začátku. */
export const FIGHT: Recipes = {
  sword: one(clang, 6),
  sword_shield: one((r) => mix(0.4, [0, 1, wood(r, between(r, 190, 260))], [0, 0.35, metal(r, 1300, 0.05)], [0, 0.6, burst(0.05, 1900, 0.8, 0.008, r)]), 4),
  sword_flesh: one((r) => mix(0.4, [0, 0.5, swish(0.12, 4200, 2200, r)], [0.07, 1, flesh(r)], [0.07, 0.12, metal(r, 2400, 0.03)]), 5),
  spear: one((r) => mix(0.4, [0, 0.5, swish(0.1, 2400, 1300, r)], [0.06, 0.9, flesh(r)], [0.06, 0.5, wood(r, between(r, 480, 640), 0.7)]), 4),
  punch: one((r) => mix(0.3, [0, 1, flesh(r)], [0, 0.4, wood(r, 380, 0.4)]), 3),
  hit_wood: one((r) => mix(0.45, [0, 1, wood(r, between(r, 200, 300), 1.4)], [0, 0.7, burst(0.06, 1700, 0.7, 0.01, r)], [0.02, 0.4, splinters(0.35, 6, r)]), 4),
  hit_stone: one((r) => mix(0.45, [0, 0.9, stone(r, between(r, 800, 1200))], [0, 0.4, metal(r, between(r, 2100, 2700), 0.05)]), 4),
  arrow_shot: one((r) => mix(0.45, [0, 0.9, env(pluck(0.25, between(r, 125, 160), r, 0.5, 0.8), 0.001, 0.035)], [0, 0.5, burst(0.05, 1500, 1, 0.007, r)], [0.02, 0.9, env(swish(0.4, 3800, 1300, r), 0.01, 0.1)]), 5),
  arrow_hit: one((r) => mix(0.35, [0, 1, wood(r, between(r, 480, 620), 1)], [0, 0.6, burst(0.04, 2100, 0.9, 0.006, r)], [0.01, 0.4, quiver(210)]), 3),
  arrow_flesh: one((r) => mix(0.35, [0, 0.9, burst(0.05, between(r, 2700, 3500), 0.9, 0.009, r)], [0.005, 0.8, flesh(r)]), 3),
  arrow_ground: one((r) => mix(0.3, [0, 0.9, burst(0.1, between(r, 900, 1300), 0.6, 0.02, r)], [0, 0.6, thump(0.12, 240, 130, 0.02)], [0.02, 0.3, leaves(0.2, 6, r)]), 3),
  death: one((r, i) => mix(0.8, [0, 0.5, burst(0.2, 600, 0.8, 0.05, r)], [0.16, 1, thump(0.4, 130, 62, 0.08)], [0.16, 0.6, env(brown(0.4, r), 0.002, 0.06)], [0.18, 0.35, i % 2 ? jingle(0.4, 18, r) : leaves(0.3, 16, r)], [0.32, 0.45, thump(0.3, 110, 70, 0.05)]), 4),
}

/** Kuše, oštěpy, stroje, střelný prach. */
export const WAR: Recipes = {
  arrow_stone: one((r) => mix(0.3, [0, 0.8, modes(0.2, [[between(r, 2600, 3400), 1, 0.02], [between(r, 4400, 5600), 0.7, 0.014]], r)], [0, 0.5, stone(r, 1500)]), 3),
  // kuše: suché cvaknutí ořechu, tětiva a krátké hvízdnutí
  crossbow: one((r) => mix(0.4, [0, 1, wood(r, between(r, 620, 760), 0.6)], [0, 0.6, metal(r, 1900, 0.025)], [0.008, 0.9, env(pluck(0.2, between(r, 190, 230), r, 0.5, 0.9), 0.001, 0.025)], [0.02, 0.6, env(swish(0.25, 5200, 2600, r), 0.005, 0.06)]), 4),
  javelin: one((r) => mix(0.45, [0, 1, swish(0.32, 900, 2300, r)], [0.02, 0.35, wood(r, 420, 0.4)]), 3),
  // sekera se točí, šum proto tepe
  axe_throw: one((r) => mix(0.55, [0, 1, map(filter(noise(0.5, r), 'band', (t) => 1700 - 900 * t, 1.1), (v, t) => v * Math.abs(Math.sin(2 * Math.PI * between(r, 6.9, 7.1) * t)) ** 1.5 * Math.exp(-t / 0.25))]), 3),
  axe_hit: one((r) => mix(0.45, [0, 1, wood(r, between(r, 260, 340), 1)], [0, 0.6, metal(r, 1500, 0.07)], [0, 0.6, flesh(r)]), 3),
  bolt_shot: one((r) => mix(0.7, [0, 1, wood(r, 210, 1.6)], [0, 0.8, env(pluck(0.4, 82, r, 0.5, 0.8), 0.001, 0.07)], [0.02, 0.7, env(swish(0.5, 3000, 900, r), 0.01, 0.13)], [0, 0.5, thump(0.3, 160, 90, 0.05)]), 3),
  // mangonel: provaz povolí, rameno narazí do trámu, kámen odletí
  mangonel: one((r) => mix(1, [0, 0.6, creak(0.18, r, 110, 60, 520)], [0.15, 1.1, wood(r, 130, 2)], [0.15, 1, thump(0.4, 140, 58, 0.09)], [0.18, 0.7, env(swish(0.7, 1500, 500, r), 0.02, 0.2)], [0.25, 0.4, wood(r, 210)]), 3),
  // trebuchet: protizávaží dopadne, prak zasviští a rameno se dokývá
  trebuchet: one((r) => mix(1.9, [0, 0.7, creak(0.25, r, 90, 40, 300)], [0.08, 1.2, thump(0.7, 100, 38, 0.17)], [0.08, 0.9, wood(r, 95, 2.4)], [0.05, 1.1, swish(0.8, 350, 1500, r)], [0.2, 0.4, jingle(0.7, 14, r)], [0.75, 0.5, creak(0.9, r, 30, 9, 280)], [0.95, 0.4, wood(r, 130, 1.8)]), 2),
  stone_hit: one((r) => mix(1.1, [0, 1.1, thump(0.5, 130, 46, 0.1)], [0, 0.8, stone(r, 600)], [0.02, 0.9, rubble(0.9, 26, r)], [0, 0.4, env(brown(0.6, r), 0.002, 0.1)]), 3),
  boulder_hit: one((r) => open(mix(1.6, [0, 1.3, thump(0.9, 110, 36, 0.2)], [0, 0.9, stone(r, 420)], [0, 0.8, splinters(1, 18, r, 120, 420)], [0.03, 1, rubble(1.4, 50, r)], [0, 0.7, env(brown(1.2, r), 0.003, 0.25)]), 81, 0.35, 0.5), 2),
  gun: one((r) => open(mix(0.7, [0, 0.35, spray(0.05, r, 4000)], [0.04, 1, boom(0.6, r, 0.6)]), 83, 0.5, 0.4), 4),
  cannon: one((r) => open(boom(1.5, r, 1.7), 84, 0.55, 0.9), 3),
  cannon_hit: one((r) => mix(1.3, [0, 0.9, boom(0.9, r, 1.1)], [0.02, 1, rubble(1.1, 34, r)], [0, 0.5, stone(r, 700)]), 3),
  splash: one((r) => mix(1, [0, 0.8, thump(0.3, 200, 70, 0.06)], [0, 1, spray(0.9, r, 1100)], [0.15, 0.4, mix(0.8, ...Array.from({ length: 14 }, (): Layer => [0.7 * r(), between(r, 0.2, 0.8), thump(0.06, between(r, 500, 900), between(r, 700, 1300), 0.02)]))]), 2),
  ram_wood: one((r) => mix(1, [0, 1.3, thump(0.7, 115, 44, 0.15)], [0, 1, wood(r, 105, 2.4)], [0, 0.5, burst(0.1, 1200, 0.7, 0.02, r)], [0.04, 0.6, splinters(0.8, 14, r, 180, 600)], [0.35, 0.3, creak(0.5, r, 40, 16, 330)]), 3),
  // brána: k ráně zazvoní kování a řetěz
  ram_gate: one((r) => open(mix(1.2, [0, 1.3, thump(0.7, 105, 42, 0.16)], [0, 0.9, wood(r, 125, 2.6)], [0, 0.55, metal(r, 330, 0.2)], [0.05, 0.4, jingle(0.7, 22, r)], [0.3, 0.45, creak(0.7, r, 50, 14, 360)]), 86, 0.35, 0.4), 3),
  ram_stone: one((r) => mix(1, [0, 1.3, thump(0.7, 120, 45, 0.14)], [0, 0.9, stone(r, 520)], [0, 0.6, wood(r, 115, 1.8)], [0.03, 0.7, rubble(0.8, 22, r)]), 3),
  fire: one((r) => flames(0.9, r), 3),
}

/** Vzdálená vřava, když se bije hodně lidí: drobné údery kovu a dřeva, bez hlasů. */
export function din(r: Rng, sec: number): Wave {
  const out = new Float32Array(Math.round(sec * 44100))
  for (let k = 0; k < sec * 16; k++) {
    const w = filter(r() < 0.6 ? metal(r, between(r, 900, 2100), between(r, 0.03, 0.09)) : r() < 0.5 ? wood(r, between(r, 180, 420)) : flesh(r), 'low', 2600)
    const [at, a] = [Math.floor(r() * out.length), between(r, 0.15, 0.8) ** 1.5]
    for (let i = 0; i < w.length; i++) out[(at + i) % out.length] += w[i] * a // přesah se obtočí na začátek
  }
  const dust = filter(brown(sec, r), 'low', 500, 0.7, true)
  return out.map((v, i) => v + dust[i] * 0.25)
}
