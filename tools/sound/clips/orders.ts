// Zvon na poplach, relikvie a postoj vojáků.
import { Rng, Wave, burst, filter, map, midi, mix, thump } from '../synth'
import { Layer, Recipes, bell, choir, drum, jingle, lute, one, open, wood } from '../parts'

/** Úder na malý zvon v radnici: tvrdé srdce a kratší dozvuk než u kostela. */
const strike = (r: Rng, f: number, ring: number): Wave => mix(1.6, [0, 1, bell(1.6, f, r, ring)], [0, 0.5, burst(0.04, 4200, 1, 0.006, r)])

export const ORDERS: Recipes = {
  // na poplach: srdce bije o obě strany co nejrychleji
  town_bell: one((r) => open(mix(3, ...Array.from({ length: 10 }, (_, k): Layer => [k * 0.24, k % 2 ? 0.8 : 1, strike(r, k % 2 ? 622 : 587, 0.28)])), 131, 0.35, 0.4)),
  // klid: tři pomalé údery sestupují domů
  town_bell_clear: one((r) => open(mix(2.7, ...[698, 587, 466].map((f, k): Layer => [k * 0.62, 0.9, strike(r, f, 0.5)])), 132, 0.35, 0.4)),
  // relikvie v ruce: třpyt vzhůru a nádech sboru
  relic_pickup: one((r) => open(mix(1.2, ...[74, 78, 81, 86].map((n, k): Layer => [k * 0.075, 0.55, bell(0.8, midi(n + 12), r, 0.16)]), [0, 0.5, choir(1, [62, 69], r, 0.5)], [0, 0.3, jingle(0.3, 10, r)]), 133, 0.4, 0.4)),
  // relikvie na oltáři: položí se, sbor se rozezní a zvon ji přivítá
  relic_placed: one((r) => open(mix(2.1, [0, 0.5, wood(r, 150, 1.5)], [0.08, 0.9, choir(1.8, [55, 62, 67, 71], r, 0.9)], [0.15, 0.6, bell(1.8, midi(79), r, 0.5)], [0.5, 0.35, bell(1.5, midi(83), r, 0.4)]), 134, 0.5, 0.5)),
  // postoj: štít se opře o zem a zbroj cinkne
  order_stance: one((r, i) => mix(0.45, [0, 0.9, wood(r, [250, 280][i], 1.1)], [0, 0.6, drum(r, 120, 0.05)], [0.1, 0.8, wood(r, [330, 370][i], 0.8)], [0.02, 0.45, map(jingle(0.25, 12, r), (v, t) => v * Math.exp(-t / 0.1))], [0.1, 0.25, lute(0.3, [57, 59][i], r)]), 2),
  // trojský kůň: někdo zevnitř dvakrát a pak ještě jednou klepne na duté břicho
  knock: one((r) => {
    const rap = (f: number): Wave => mix(0.4, [0, 1, wood(r, f, 1.6)], [0, 0.8, thump(0.25, 150, 88, 0.05)])
    return open(filter(mix(1.1, [0, 0.9, rap(196)], [0.2, 1, rap(208)], [0.58, 0.8, rap(190)]), 'low', 1500), 135, 0.35, 0.25)
  }),
}
