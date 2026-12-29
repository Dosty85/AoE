// Práce vesničanů a stavba.
import { between, brown, burst, env, filter, map, mix, modes, noise, thump } from '../synth'
import { Layer, Recipes, coin, creak, grains, jingle, leaves, lute, metal, one, stone, wood } from '../parts'

export const WORK: Recipes = {
  chop: one((r) => mix(0.35, [0, 1, wood(r, between(r, 165, 215), 1.2)], [0, 0.9, burst(0.05, 2400, 0.8, 0.006, r)], [0.004, 0.5, burst(0.12, 1100, 1.2, 0.02, r)], [0.03, 0.18, leaves(0.2, 5, r)]), 5),
  tree_fall: one((r) => {
    // praskání: zrychlující se rány přes dřevo, pak šelest koruny a dopad
    const cracks = mix(1.3, ...Array.from({ length: 34 }, (_, k): Layer => [1.15 * (k / 34) ** 0.55 + r() * 0.02, between(r, 0.15, 0.7) * (0.4 + k / 34), wood(r, between(r, 260, 620), 0.5)]))
    const rush = map(filter(noise(1.5, r), 'band', (t) => 1800 + 1600 * t, 0.6), (v, t) => v * (t / 1.5) ** 2.5)
    const hit = mix(1.1, [0, 1.2, thump(0.7, 110, 48, 0.16)], [0, 0.8, env(brown(0.8, r), 0.003, 0.15)], [0, 0.55, leaves(1, 70, r)], [0.02, 0.6, wood(r, 130, 1.6)])
    return mix(2.6, [0, 0.8, cracks], [0.1, 0.8, rush], [1.48, 1, hit])
  }, 2),
  mine_stone: one((r) => mix(0.4, [0, 0.6, metal(r, between(r, 1350, 1700), 0.045)], [0, 0.9, burst(0.06, 3300, 0.8, 0.007, r)], [0, 0.8, wood(r, 310, 0.6)], [0.03, 0.22, grains(0.3, 7, r, (q) => modes(0.05, [[between(q, 1500, 3800), 1, 0.008]], q))]), 5),
  mine_gold: one((r) => mix(0.6, [0, 0.8, metal(r, between(r, 1900, 2300), 0.11)], [0, 0.7, burst(0.05, 3800, 0.8, 0.006, r)], [0, 0.5, wood(r, 340, 0.6)]), 4),
  berries: one((r) => mix(0.5, [0, 0.8, leaves(0.4, 22, r)], [0.25, 0.35, wood(r, 520, 0.4)]), 3),
  // motyka: zakousne se do hlíny, pak se hrudky sesypou
  farm: one((r) => mix(0.6, [0, 1, thump(0.2, 150, 80, 0.04)], [0, 0.9, burst(0.18, between(r, 800, 1150), 0.6, 0.04, r)], [0.12, 0.7, map(filter(noise(0.3, r), 'band', 1500, 0.6), (v, t) => v * Math.sin((Math.PI * t) / 0.3) ** 2 * (0.6 + 0.4 * Math.sin(260 * t)))], [0.3, 0.3, leaves(0.25, 9, r)]), 4),
  deliver: one((r) => mix(0.55, [0, 0.9, thump(0.3, 180, 90, 0.05)], [0, 0.7, wood(r, 240)], [0.09, 0.6, wood(r, 300)], [0.15, 0.4, wood(r, 270)], [0.02, 0.25, leaves(0.3, 14, r)]), 3),
  place: one((r) => mix(0.6, [0, 1, thump(0.5, 140, 62, 0.11)], [0, 0.6, wood(r, 210, 1.3)], [0.01, 0.35, env(brown(0.4, r), 0.002, 0.07)], [0.1, 0.35, wood(r, 330)]), 2),
  hammer: one((r) => mix(0.3, [0, 0.9, wood(r, between(r, 420, 540), 0.8)], [0, 0.35, metal(r, 2300, 0.03)], [0, 0.6, burst(0.04, 2800, 0.9, 0.005, r)]), 4),
  // oprava: pila tam a zpátky, nebo zednická lžíce o kámen
  repair: one((r, i) => {
    const pull = (at: number, f: number): Layer => [at, 0.9, map(filter(noise(0.2, r), 'band', (t) => f + 1800 * t, 1.6), (v, t) => v * Math.sin((Math.PI * t) / 0.2) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 85 * t)))]
    return i % 2 ? mix(0.5, [0, 0.6, stone(r, 1300)], [0.03, 0.5, metal(r, 2700, 0.05)], [0.2, 0.4, stone(r, 1100)]) : mix(0.5, pull(0, 1500), pull(0.23, 1900), [0, 0.2, creak(0.4, r, 80, 95, 900)])
  }, 4),
  built: one((r, i) => mix(1.5, [0, 0.6, wood(r, 480)], [0.13, 0.7, wood(r, 440)], ...[62, 66, 69, 74].map((n, k): Layer => [0.28 + k * 0.08, 0.6, lute(1.1, n + i * 2, r)])), 2),
  coins: one((r) => mix(0.9, ...Array.from({ length: 9 }, (_, k): Layer => [k * 0.045 + r() * 0.03, between(r, 0.4, 1), coin(r)]), [0, 0.3, jingle(0.4, 12, r)], [0, 0.35, thump(0.2, 220, 140, 0.03)]), 3),
}
