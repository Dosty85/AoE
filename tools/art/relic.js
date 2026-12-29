import { Kit } from './kit.js'

const GOLD = 0xf0b92e
const LIGHT = 0xffe07a
const DEEP = 0xb9801c
const GEMS = [0xc8301a, 0x2f6fd0, 0x2f9a4c]

/** Zlatý relikviář na kamenném podstavci: skříňka se sedlovou střechou, sloupky, drahokamy a křížek. */
export function relic() {
  const k = new Kit(21)
  const plain = { vary: 0.03, hue: 0.003 }
  k.add('stone', 0, 0.035, 0, 0.5, 0.07, 0.36, 0xa9a59b)
  k.add('stone', 0, 0.09, 0, 0.42, 0.05, 0.28, 0xbdb9ae)
  k.add('box', 0, 0.13, 0, 0.36, 0.03, 0.22, DEEP, plain)
  k.add('box', 0, 0.225, 0, 0.32, 0.17, 0.18, GOLD, plain)
  k.add('box', 0, 0.315, 0, 0.37, 0.022, 0.23, LIGHT, plain)
  for (const x of [-0.165, -0.055, 0.055, 0.165]) for (const z of [-0.1, 0.1]) k.add('cyl', x, 0.225, z, 0.022, 0.17, 0.022, LIGHT, plain)
  for (const z of [-0.1, 0.1]) k.add('cyl', 0.176, 0.225, z * 0.9, 0.022, 0.17, 0.022, LIGHT, plain)
  GEMS.forEach((c, i) => k.add('ball', (i - 1) * 0.11, 0.225, 0.093, 0.045, 0.06, 0.025, c, plain))
  k.add('ball', 0.163, 0.225, 0, 0.025, 0.07, 0.05, GEMS[0], plain)
  // střecha ze dvou desek a hřeben s kuličkami
  for (const s of [-1, 1]) k.add('box', 0, 0.375, s * 0.055, 0.36, 0.018, 0.155, GOLD, { ...plain, rot: [s * 0.78, 0, 0] })
  for (let i = 0; i < 4; i++) k.add('box', 0.15, 0.335 + i * 0.024, 0, 0.012, 0.024, 0.18 - i * 0.05, DEEP, plain)
  k.add('box', 0, 0.43, 0, 0.37, 0.02, 0.025, LIGHT, plain)
  for (const x of [-0.18, 0.18]) k.add('ball', x, 0.445, 0, 0.04, 0.04, 0.04, LIGHT, plain)
  k.add('box', 0, 0.5, 0, 0.022, 0.13, 0.022, LIGHT, plain)
  k.add('box', 0, 0.515, 0, 0.085, 0.022, 0.022, LIGHT, plain)
  return k.build()
}
