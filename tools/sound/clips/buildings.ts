// Budovy: výběr podle toho, co se v nich dělá, brány a zřícení podle velikosti.
import { Rng, Wave, between, brown, filter, horn, map, midi, mix, noise, thump } from '../synth'
import { Layer, Recipes, bell, coin, creak, drum, hoof, jingle, leaves, lute, metal, one, open, rubble, snort, stone, swish, wood } from '../parts'

const door = (r: Rng): Wave => mix(0.7, [0, 0.8, creak(0.4, r, 30, 62, 760)], [0.42, 0.9, wood(r, 210, 1.2)], [0.42, 0.4, metal(r, 1100, 0.03)])
const ring = (sec: number, r: Rng, n: number, ...layers: Layer[]): Wave => mix(sec, ...layers, [0, 0.25, lute(Math.min(sec, 0.6), n, r)])
const saw = (r: Rng): Wave => map(filter(noise(0.22, r), 'band', (t) => 1300 + 2600 * t, 1.5), (v, t) => v * Math.sin((Math.PI * t) / 0.22) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 90 * t)))

export const HOUSES: Recipes = {
  select_hall: one((r) => open(mix(1.1, [0, 0.8, bell(1.1, 440, r, 0.4)], [0, 0.4, wood(r, 200, 1.3)]), 91, 0.35, 0.3)),
  select_farm: one((r) => ring(0.7, r, 64, [0, 0.9, map(filter(noise(0.5, r), 'band', 3000, 0.7), (v, t) => v * Math.sin((Math.PI * t) / 0.5) ** 2)], [0.05, 0.5, leaves(0.5, 24, r)])),
  select_mill: one((r) => ring(0.9, r, 60, [0, 0.9, creak(0.8, r, 9, 13, 480)], [0.1, 0.5, map(filter(brown(0.8, r), 'low', 500), (v, t) => v * Math.sin((Math.PI * t) / 0.8))])),
  select_wood: one((r) => ring(0.6, r, 57, [0, 0.9, saw(r)], [0.24, 0.9, saw(r)])),
  select_mine: one((r) => ring(0.6, r, 55, [0, 0.8, metal(r, 1700, 0.08)], [0, 0.6, stone(r, 900)], [0.24, 0.6, metal(r, 1900, 0.08)])),
  select_barracks: one((r) => ring(0.7, r, 50, [0, 0.9, drum(r, 90, 0.1)], [0.14, 0.7, drum(r, 104, 0.08)], [0.24, 0.9, drum(r, 90, 0.1)], [0.05, 0.4, jingle(0.4, 12, r)])),
  select_range: one((r) => ring(0.7, r, 62, [0, 0.7, creak(0.25, r, 50, 110, 700)], [0.24, 0.9, swish(0.25, 3800, 1600, r)], [0.45, 0.9, wood(r, 300, 0.7)])),
  select_stable: one((r) => ring(0.8, r, 57, [0, 0.8, hoof(r)], [0.13, 0.6, hoof(r, 480)], [0.22, 0.9, snort(0.5, r)])),
  select_smith: one((r) => ring(0.9, r, 66, [0, 1, metal(r, 1450, 0.16)], [0.2, 0.55, metal(r, 1500, 0.12)], [0.32, 0.8, metal(r, 1450, 0.16)])),
  select_market: one((r) => ring(0.7, r, 69, ...Array.from({ length: 5 }, (_, k): Layer => [k * 0.06, between(r, 0.5, 1), coin(r)]))),
  select_tower: one((r) => ring(0.7, r, 50, [0, 0.8, stone(r, 420)], [0.02, 0.7, thump(0.3, 130, 70, 0.06)], [0.1, 0.4, jingle(0.35, 10, r)])),
  select_wall: one((r) => mix(0.45, [0, 0.9, stone(r, 520)], [0.12, 0.6, stone(r, 640)])),
  select_palisade: one((r) => mix(0.4, [0, 1, wood(r, 240, 1.1)], [0.11, 0.7, wood(r, 290, 1)])),
  select_castle: one((r) => open(mix(1.1, [0, 0.8, horn(0.8, midi(45), r, 0.8)], [0, 0.6, drum(r, 68, 0.2)], [0, 0.5, stone(r, 380)]), 92, 0.45, 0.5)),
  select_church: one((r) => open(mix(1.5, [0, 1, bell(1.4, 330, r, 0.6)], [0.45, 0.6, bell(1, 392, r, 0.5)]), 93, 0.4, 0.4)),
  select_school: one((r) => mix(0.8, [0, 0.8, swish(0.18, 2600, 5200, r)], [0.2, 0.7, swish(0.16, 3000, 5600, r)], [0.42, 0.7, map(filter(noise(0.3, r), 'band', 5200, 2.5), (v, t) => v * (0.5 + 0.5 * Math.sin(2 * Math.PI * 14 * t)) * Math.sin((Math.PI * t) / 0.3))], [0, 0.25, lute(0.6, 74, r)])),
  select_workshop: one((r) => ring(0.8, r, 45, [0, 0.8, creak(0.45, r, 20, 40, 420)], [0.25, 0.8, wood(r, 460, 0.8)], [0.45, 0.8, wood(r, 480, 0.8)])),
  select_dock: one((r) => mix(1, [0, 0.8, map(filter(noise(0.9, r), 'band', (t) => 500 + 600 * Math.sin((Math.PI * t) / 0.9), 0.7), (v, t) => v * Math.sin((Math.PI * t) / 0.9) ** 2)], [0.2, 0.5, creak(0.6, r, 11, 18, 330)], [0, 0.35, bell(0.8, 988, r, 0.25)])),
  // hodinový stroj: tik, tak a zoubek
  select_clock: one((r) => open(mix(1.1, ...[0, 0.25, 0.5].flatMap((at, k): Layer[] => [[at, 0.8, wood(r, k % 2 ? 900 : 1150, 0.4)], [at, 0.4, metal(r, 2600, 0.02)]]), [0.75, 0.6, bell(0.35, 1175, r, 0.25)]), 94, 0.3, 0.3)),
  select_wonder: one((r) => open(mix(1.8, [0, 0.6, bell(1.8, 196, r, 0.6)], ...[50, 57, 62, 66, 69].map((n, k): Layer => [k * 0.07, 0.5, lute(1.3, n, r)])), 95, 0.5, 0.5)),
  gate_open: one((r) => mix(1.1, [0, 0.4, jingle(0.7, 20, r)], [0, 1, creak(0.9, r, 22, 50, 380)], [0.85, 0.7, wood(r, 150, 1.6)])),
  gate_close: one((r) => mix(1, [0, 0.9, creak(0.55, r, 52, 26, 360)], [0.55, 1.1, wood(r, 130, 2)], [0.55, 0.8, thump(0.4, 120, 55, 0.09)], [0.55, 0.35, metal(r, 700, 0.07)])),
  door: one((r) => door(r), 2),
  research: one((r) => open(mix(1.4, [0, 0.5, swish(0.2, 2600, 5000, r)], ...[69, 74, 78, 81].map((n, k): Layer => [0.12 + k * 0.09, 0.6, lute(1, n, r)]), [0.48, 0.25, bell(0.9, 1175, r, 0.4)]), 96, 0.35, 0.3), 2),
  // malá stavba: jen trámy, žádné dunění
  collapse_small: one((r) => mix(1.4, [0, 0.9, wood(r, 170, 1.6)], [0, 0.9, thump(0.4, 120, 60, 0.09)], [0.02, 1, mix(1.2, ...Array.from({ length: 24 }, (): Layer => [1 * r() ** 1.7, between(r, 0.3, 0.9), wood(r, between(r, 200, 620), 0.9)]))], [0.05, 0.25, map(filter(noise(1.2, r), 'band', 1700, 0.5), (v, t) => v * Math.exp(-t / 0.35))]), 2),
  collapse: one((r) => fall(r, 3, 1), 2),
  // hrad a div: tři vlny za sebou a dlouhý prach
  collapse_big: one((r) => open(mix(4.6, [0, 0.9, fall(r, 2.6, 1.2)], [0.9, 1, fall(r, 2.8, 1.2)], [1.8, 1.1, fall(r, 2.8, 1.4)], [0, 0.6, map(filter(brown(4.6, r), 'low', 120), (v, t) => v * Math.min(1, t / 0.3) * Math.exp(-t / 1.6))]), 97, 0.35, 0.8)),
  collapse_stone: one((r) => mix(2, [0, 1.1, thump(0.8, 100, 42, 0.18)], [0, 1.1, rubble(1.9, 95, r)], [0, 0.9, stone(r, 420)], [0, 0.9, map(filter(brown(1.8, r), 'low', 240), (v, t) => v * Math.exp(-t / 0.5))]), 2),
}

function fall(r: Rng, sec: number, size: number): Wave {
  const front = (u: number): number => u ** 1.7
  const beams = mix(sec * 0.87, ...Array.from({ length: 38 }, (): Layer => [front(r()) * sec * 0.78, between(r, 0.25, 1), wood(r, between(r, 130, 420) / size, 1.4)]))
  const rumble = map(filter(brown(sec, r), 'low', 260), (v, t) => v * Math.min(1, t / 0.08) * Math.exp(-t / (0.25 * sec)))
  const dust = map(filter(noise(sec, r), 'band', 1500, 0.5), (v, t) => v * Math.min(1, t / 0.4) * Math.exp(-t / (0.27 * sec)))
  return mix(sec, [0, 1.6, rumble], [0, 0.7, beams], [0, 0.7, rubble(sec * 0.87, 90, r, front)], [0, 0.18, dust], [0, 1, thump(0.8, 90 / size, 42, 0.2)])
}
