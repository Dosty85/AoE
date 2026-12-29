// Rozhraní, obyčejné rozkazy a hlášení, která musí být slyšet hned od začátku.
import { burst, env, horn, midi, mix, modes, room } from '../synth'
import { Layer, Recipes, bell, choir, drum, lute, one, open, wood } from '../parts'

export const UI: Recipes = {
  horn: one((r, i) => room(mix(2, [0, 0.7, horn(0.5, midi(50 + i * 2), r, 1.2)], [0.46, 0.8, horn(1.35, midi(57 + i * 2), r, 1.3)]), 0.5, 0.6, 3), 2),
  denied: one((r) => mix(0.4, [0, 0.9, env(modes(0.2, [[196, 1, 0.05], [392, 0.5, 0.03], [590, 0.3, 0.02]], r, 0.01), 0.002, 0.05)], [0.12, 1, env(modes(0.25, [[156, 1, 0.07], [312, 0.5, 0.04], [470, 0.3, 0.02]], r, 0.01), 0.002, 0.06)]), 2),
  click: one((r) => mix(0.12, [0, 1, wood(r, 760, 0.4)], [0, 0.5, burst(0.03, 2600, 1, 0.004, r)]), 2),
  chat: one((r, i) => mix(0.7, [0, 0.6, lute(0.6, 74 + i, r)], [0.11, 0.7, lute(0.6, 81 + i, r)]), 2),
  // vítězství: rychlé trubky v C dur letí nahoru, zvony a sbor
  victory: one((r) => open(mix(4.3,
    ...[[0, 0.14, 67], [0.16, 0.14, 67], [0.32, 0.14, 67], [0.48, 0.3, 72], [0.8, 0.14, 72], [0.96, 0.14, 76], [1.12, 0.44, 79], [1.6, 0.14, 79], [1.76, 2, 84]].map(([at, len, n]): Layer => [at, 0.6, horn(len, midi(n), r, 1.7)]),
    ...[[0.48, 0.3, 64], [1.12, 0.44, 72], [1.76, 2, 76], [1.76, 2, 72]].map(([at, len, n]): Layer => [at, 0.35, horn(len, midi(n), r, 1.4)]),
    ...[0, 0.16, 0.32, 0.48, 0.8, 0.96, 1.12, 1.6, 1.76, 2.08, 2.24, 2.4].map((at): Layer => [at, 0.6, drum(r, 98, 0.09)]),
    [1.76, 0.5, choir(2.2, [60, 64, 67, 72], r, 1)],
    ...[1.76, 2.08, 2.4, 2.72].map((at, k): Layer => [at, 0.4, bell(1.6, midi([84, 88, 91, 96][k]), r, 0.5)]),
  ), 7, 0.4, 0.6)),
  // porážka: osamělý roh v d moll pomalu klesá, umíráček a nakonec tiché brumendo
  defeat: one((r) => open(mix(5.4,
    ...[[0, 1.2, 62], [1.25, 1.2, 57], [2.5, 1.2, 53], [3.75, 1.6, 50]].map(([at, len, n]): Layer => [at, 0.6, horn(len, midi(n), r, 0.25)]),
    ...[0.62, 1.87, 3.12].map((at): Layer => [at, 0.35, bell(1.8, midi(65), r, 0.5)]),
    [2.5, 0.6, choir(2.8, [45, 50, 53], r, 0)],
    [3.75, 0.7, drum(r, 52, 0.3)],
  ), 8, 0.5, 0.8)),
}
