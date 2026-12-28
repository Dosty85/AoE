// Výběr, rozkazy, výcvik a chůze podle druhu jednotky.
import { Rng, Wave, between, brown, burst, env, filter, horn, map, midi, mix, noise, thump } from '../synth'
import {
  Layer, Recipes, bell, choir, creak, drum, flames, gong, groan, growl, hoof, jingle, leaves, lute, metal, neigh, one, open, rubble, snort, stone, swish, wood,
} from '../parts'

/** Ohlas rozkazu: dvě struny a pod nimi zvuk toho, co se bude dít. */
const order = (r: Rng, notes: [number, number], under: Wave, low = 0): Wave =>
  mix(0.55, [0, 0.55, lute(0.45, notes[0] - low, r)], [0.085, 0.6, lute(0.45, notes[1] - low, r)], [0, 0.6, under])
const MOVE: [number, number][] = [[62, 69], [64, 69], [65, 72]]

/** Cval: čtyři údery a mezera. `step` = délka jednoho kroku. */
const gallop = (r: Rng, sec: number, f = 520): Wave =>
  mix(sec, ...[0, 0.17, 0.36, 0.6].map((u, k): Layer => [u * sec, [0.7, 0.85, 1, 0.6][k], hoof(r, f * between(r, 0.9, 1.1))]))
const bowstring = (r: Rng, f: number): Wave => mix(0.4, [0, 0.9, creak(0.3, r, 45, 110, 700)], [0.26, 0.6, lute(0.14, f, r)])
const wheels = (sec: number, r: Rng): Wave =>
  mix(sec, [0, 1, map(filter(brown(sec, r), 'low', 320), (v, t) => v * Math.sin((Math.PI * t) / sec))], [0.05, 0.6, creak(sec * 0.8, r, 14, 24, 520)], [0.1, 0.4, rubble(sec * 0.8, 9, r)])

/** Běžné jednotky, bez kterých hra nezačne. */
export const UNITS: Recipes = {
  select_villager: one((r, i) => mix(0.5, [0, 0.7, lute(0.45, [62, 65, 67][i], r)], [0, 0.35, wood(r, 420)], [0.02, 0.2, leaves(0.12, 6, r)]), 3),
  select_soldier: one((r, i) => mix(0.5, [0, 0.8, drum(r, [92, 100, 86][i], 0.09)], [0.01, 0.5, jingle(0.28, 14, r)], [0, 0.3, metal(r, 1500, 0.05)]), 3),
  order_move: one((r, i) => order(r, MOVE[i], mix(0.3, [0, 0.5, burst(0.1, 500, 1, 0.02, r)], [0.13, 0.5, burst(0.1, 420, 1, 0.02, r)])), 3),
  order_gather: one((r, i) => order(r, [[69, 65], [67, 62], [72, 69]][i] as [number, number], mix(0.4, [0.05, 0.7, wood(r, 340)], [0.16, 0.5, wood(r, 380)])), 3),
  order_attack: one((r, i) => mix(0.7, [0, 0.55, swish(0.22, 2500, 6500, r)], [0.07, 0.5, metal(r, 1900, 0.13)], [0, 0.9, drum(r, 82, 0.1)], [0.14, 0.9, drum(r, 98, 0.1)], [0, 0.3, lute(0.5, [50, 53, 48][i], r)]), 3),
  trained_villager: one((r, i) => mix(0.9, [0, 0.6, lute(0.7, 65 + i * 2, r)], [0.1, 0.6, lute(0.8, 69 + i * 2, r)], [0, 0.3, wood(r, 380)]), 2),
  trained_soldier: one((r, i) => mix(1, [0, 0.6, horn(0.42, midi(57 + i * 2), r)], [0.02, 0.5, drum(r, 90)], [0.2, 0.4, jingle(0.3, 14, r)], [0.18, 0.25, metal(r, 2100, 0.12)]), 2),
}

/** Koně, střelci, stroje a mniši: přijdou až po chvíli. */
export const ARMY: Recipes = {
  select_archer: one((r, i) => bowstring(r, [57, 60, 55][i]), 3),
  select_horse: one((r) => mix(0.7, [0, 0.9, snort(0.5, r)], [0.28, 0.6, hoof(r)], [0.42, 0.5, hoof(r, 470)], [0.1, 0.2, jingle(0.3, 9, r)]), 3),
  select_camel: one((r, i) => groan(0.8, r, [118, 104][i]), 2),
  select_siege: one((r) => mix(0.7, [0, 1, creak(0.6, r, 18, 38, 430)], [0.1, 0.6, wood(r, 170, 1.4)], [0.4, 0.4, wood(r, 210, 1.2)]), 2),
  select_gun: one((r) => mix(0.45, [0, 0.8, metal(r, 1250, 0.03)], [0.13, 0.9, metal(r, 1650, 0.04)], [0, 0.6, wood(r, 300)], [0.13, 0.4, burst(0.05, 3000, 1, 0.006, r)]), 2),
  select_monk: one((r, i) => open(mix(1, [0, 0.8, choir(0.95, [[50, 57], [48, 55]][i], r, 0.1)], [0, 0.18, bell(1, 880, r, 0.3)]), 21 + i, 0.4, 0.4), 2),
  select_ship: one((r) => mix(0.9, [0, 0.8, creak(0.7, r, 10, 20, 300)], [0.05, 0.8, map(filter(noise(0.8, r), 'band', (t) => 500 + 700 * Math.sin((Math.PI * t) / 0.8), 0.7), (v, t) => v * Math.sin((Math.PI * t) / 0.8) ** 2)]), 2),
  order_ride: one((r, i) => order(r, MOVE[i], gallop(r, 0.45)), 3),
  order_roll: one((r, i) => order(r, MOVE[i], mix(0.55, [0, 1, creak(0.45, r, 16, 30, 420)], [0, 0.6, wood(r, 180)]), 12), 2),
  order_monk: one((r, i) => mix(0.8, [0, 0.8, choir(0.75, [[57, 62], [55, 62]][i], r, 0.4)], [0, 0.3, lute(0.5, 74, r)]), 2),
  order_sail: one((r, i) => order(r, MOVE[i], mix(0.5, [0, 1, map(filter(noise(0.5, r), 'band', 900, 0.7), (v, t) => v * Math.sin((Math.PI * t) / 0.5) ** 2)], [0, 0.4, wood(r, 160)]), 5), 2),
  hooves: one((r) => gallop(r, 0.55), 5),
  wheels: one((r) => wheels(1.1, r), 3),
  trained_archer: one((r, i) => mix(1, [0, 0.55, horn(0.4, midi(62 + i * 2), r)], [0.15, 0.8, bowstring(r, 60)], [0.55, 0.6, swish(0.3, 3800, 1500, r)]), 2),
  trained_horse: one((r) => mix(1.3, [0, 0.9, neigh(1, r)], [0.1, 0.5, gallop(r, 0.55)], [0.65, 0.4, gallop(r, 0.55)]), 2),
  trained_siege: one((r) => mix(1.2, [0, 0.5, horn(0.45, midi(45), r)], [0.1, 0.9, wheels(1, r)], [0.05, 0.6, wood(r, 150, 1.6)], [0.5, 0.5, wood(r, 190, 1.4)]), 2),
  trained_monk: one((r) => open(mix(1.6, [0, 0.8, choir(1.5, [50, 57, 62], r, 0.5)], [0, 0.35, bell(1.6, 660, r, 0.5)]), 25, 0.4, 0.5)),
  // léčení: světlý klidný zpěv nahoru, přetahování: naléhavý v molu dolů
  chant_heal: one((r, i) => open(mix(2.2, [0, 0.8, choir(1.1, [[62, 69], [64, 69]][i], r, 0.7)], [0.95, 0.9, choir(1.25, [62, 66 + i, 69], r, 0.8)], [0.95, 0.12, bell(1.2, 1320, r, 0.3)]), 31 + i, 0.5, 0.6), 2),
  chant_convert: one((r, i) => open(mix(2.4, [0, 0.9, choir(0.75, [50, 57], r, 0.2)], [0.65, 0.9, choir(0.75, [[53, 60], [51, 58]][i], r, 0.5)], [1.3, 1, choir(1.1, [49, 55], r, 0.9)], [0, 0.4, drum(r, 62, 0.25)], [1.3, 0.4, drum(r, 58, 0.25)]), 41 + i, 0.5, 0.7), 2),
  converted: one((r) => open(mix(1.8, [0, 0.9, choir(1.6, [50, 57, 62, 66], r, 1)], [0, 0.5, bell(1.8, 587, r, 0.6)], [0, 0.4, swish(0.6, 600, 4000, r)]), 51, 0.5, 0.6)),
  converted_lost: one((r) => open(mix(1.8, [0, 1, choir(1.6, [50, 53, 56], r, 0.7)], [0, 0.5, bell(1.8, 277, r, 0.4)], [0, 0.4, swish(0.7, 3000, 500, r)]), 52, 0.5, 0.6)),
  death_horse: one((r) => mix(1.3, [0, 0.8, neigh(0.75, r, 0.8)], [0.5, 1.1, thump(0.6, 120, 50, 0.12)], [0.5, 0.7, env(brown(0.6, r), 0.002, 0.1)], [0.62, 0.4, jingle(0.4, 16, r)], [0.8, 0.5, thump(0.3, 100, 60, 0.06)]), 2),
  death_siege: one((r) => mix(1.5, [0, 0.9, wood(r, 120, 2)], [0, 1, thump(0.6, 130, 50, 0.12)], [0.03, 0.9, mix(1.3, ...Array.from({ length: 26 }, (): Layer => [1.1 * r() ** 1.8, between(r, 0.3, 0.9), wood(r, between(r, 180, 700), 0.8)]))], [0.2, 0.5, creak(0.8, r, 60, 20, 380)]), 2),
  ship_sink: one((r) => mix(2.2, [0, 0.8, creak(1.2, r, 30, 12, 260)], [0, 0.8, wood(r, 110, 2)], [0.3, 1, map(filter(noise(1.8, r), 'low', (t) => 1600 - 700 * t, 0.7), (v, t) => v * Math.sin((Math.PI * t) / 1.8))], [0.8, 0.4, mix(1.3, ...Array.from({ length: 22 }, (): Layer => [1.1 * r(), between(r, 0.2, 0.8), map(thump(0.08, 260, 520, 0.03), (v) => v)]))])),
}

/** Vtipálci z Brna a Prahy. */
export const JOKERS: Recipes = {
  // zvonec šlape řidič, vždy dvakrát rychle po sobě
  tram_bell: one((r, i) => mix(1.2, [0, 1, gong(r)], [0.17, 0.95, gong(r)], ...(i ? [[0.42, 0.9, gong(r)] as Layer] : [])), 2),
  tram_roll: one((r) => mix(1, [0, 1, map(filter(brown(1, r), 'low', 420), (v, t) => v * Math.sin(Math.PI * t))], [0, 0.25, map(filter(noise(1, r), 'band', (t) => 2300 + 200 * Math.sin(9 * t), 14), (v, t) => v * Math.sin(Math.PI * t) ** 2)], [0.2, 0.5, metal(r, 420, 0.04)], [0.32, 0.5, metal(r, 400, 0.04)]), 2),
  tram_hit: one((r) => mix(0.8, [0, 1.1, thump(0.4, 140, 55, 0.09)], [0, 0.7, wood(r, 200, 1.4)], [0, 0.6, metal(r, 700, 0.12)], [0.05, 0.4, gong(r, 1180)]), 2),
  death_tram: one((r) => mix(1.8, [0, 1, thump(0.6, 120, 48, 0.14)], [0, 0.7, metal(r, 480, 0.2)], [0.05, 0.8, mix(1.2, ...Array.from({ length: 20 }, (): Layer => [1 * r() ** 1.6, between(r, 0.3, 0.9), metal(r, between(r, 2600, 5200), 0.04)]))], [0.9, 0.6, map(gong(r, 1130), (v, t) => v * Math.exp(-t * 3))], [1.25, 0.3, gong(r, 1010)])),
  dragon_growl: one((r) => growl(1.2, r, 46, 0.25), 3),
  dragon_roar: one((r) => open(mix(2.2, [0, 1, growl(2, r, 58, 0.9)], [0.35, 0.55, flames(1.6, r)]), 61, 0.5, 0.8)),
  dragon_bite: one((r) => mix(0.7, [0, 0.8, growl(0.55, r, 62, 0.4)], [0.16, 1, wood(r, 240, 0.6)], [0.16, 0.8, thump(0.3, 160, 70, 0.06)], [0.18, 0.4, burst(0.08, 2600, 0.8, 0.01, r)]), 3),
  golem_step: one((r) => mix(0.7, [0, 1.3, thump(0.6, 85, 38, 0.13)], [0, 0.6, env(filter(brown(0.5, r), 'low', 300), 0.002, 0.08)], [0.02, 0.35, rubble(0.4, 8, r)]), 3),
  golem_hit: one((r) => mix(0.9, [0, 1.2, thump(0.7, 120, 42, 0.14)], [0, 0.8, stone(r, 480)], [0, 0.6, burst(0.2, 900, 0.6, 0.04, r)], [0.05, 0.5, rubble(0.7, 16, r)]), 3),
  // hlína se zvedá a na čele se rozsvítí šém
  golem_wake: one((r) => open(mix(1.9, [0, 0.9, rubble(1.3, 40, r, (u) => u ** 0.6)], [0, 0.8, map(filter(brown(1.4, r), 'low', 200), (v, t) => v * (t / 1.4) ** 2)], [1.2, 1.2, thump(0.6, 90, 40, 0.15)], [1.2, 0.35, bell(0.7, 440, r, 0.3)]), 71, 0.4, 0.5)),
}
