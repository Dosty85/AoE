import { Kit } from './kit.js'

// Předměty na ikony v panelu.

export function woodPile() {
  const k = new Kit(3)
  k.logs(0, 0, 0.5, 3, 0.5, 0.15)
  return k.build()
}

export function goldPile() {
  const k = new Kit(4)
  const { r } = k
  for (let i = 0; i < 90; i++) {
    const a = r(6.28)
    const q = Math.sqrt(r()) * 0.2
    k.add('cyl', Math.cos(a) * q, 0.01 + (0.2 - q) * r(0.75), Math.sin(a) * q, 0.09, 0.018, 0.09, 0xf4bd2c, { rot: [r.around(0.5), r(6), r.around(0.5)], vary: 0.1 })
  }
  return k.build()
}

export function stonePile() {
  const k = new Kit(12)
  const block = (x, y, z, s, a) => k.add('stone', x, y, z, s * 1.5, s, s, k.r.pick([0xc9ccce, 0xb4b9bd, 0xd8d9d6]), { rot: [0, a, 0], vary: 0.06, hue: 0.004 })
  block(-0.12, 0.08, -0.08, 0.16, 0.3)
  block(0.13, 0.08, -0.13, 0.16, 0.15)
  block(-0.05, 0.08, 0.15, 0.16, 0.45)
  block(0.02, 0.235, -0.02, 0.15, 0.7)
  for (let i = 0; i < 16; i++) k.add('stone', k.r.around(0.3), 0.02, k.r.around(0.3), 0.05, 0.04, 0.045, 0xaeb3b6, { rot: [0, k.r(3), 0], vary: 0.1 })
  return k.build()
}

export function foodBasket() {
  const k = new Kit(6)
  const { r } = k
  for (let y = 0; y < 7; y++)
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * 6.28
      const q = 0.13 + y * 0.009
      k.add('box', Math.cos(a) * q, 0.015 + y * 0.022, Math.sin(a) * q, 0.036, 0.02, 0.018 + (i + y) % 2 * 0.012, 0xb08a4c, { rot: [0, Math.PI / 2 - a, 0], vary: 0.14 })
    }
  k.add('cyl', 0, 0.13, 0, 0.33, 0.02, 0.33, 0x5a4020)
  for (let i = 0; i < 60; i++) {
    const a = r(6.28)
    const q = Math.sqrt(r()) * 0.15
    const s = r(0.05, 0.065)
    k.add('ball', Math.cos(a) * q, 0.15 + (0.16 - q) * r(0.6), Math.sin(a) * q, s, s, s, r.pick([0xc4202c, 0xe0343a, 0x9c1626]), { vary: 0.05 })
  }
  for (let i = 0; i < 5; i++) k.add('leaf', r.around(0.1), 0.24, r.around(0.1), 0.06, 0.09, 0.06, 0x5b8236, { rot: [1.2, r(6), 0] })
  return k.build()
}
