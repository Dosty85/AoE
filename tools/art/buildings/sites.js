import { Builder } from './builder.js'

const STONE = 0xa89c86
const POLE = 0x8a6236

/** Staveniště `size` = 1, 3 nebo 5 dlaždic, `stage` 0 základy, 1 lešení a zdi, 2 krov. */
export function site(s, size, stage = 0) {
  const k = new Builder(5 + size * 3 + stage, 0, s)
  const { r } = k
  const w = size === 1 ? 0.72 : size - 0.75
  const o = w + 0.16
  const full = { 1: 0.78, 3: 1.15, 5: 1.5 }[size]
  k.yard(size - 0.05, size - 0.05)
  const wallH = [0.12, full * 0.5, full * 0.92][stage]
  k.sides(w, w, (len) => {
    // rozestavěná zeď má zubatý okraj; zadní je vidět zevnitř
    const parts = Math.max(3, Math.round(len / 0.3))
    k.at(0, 0, k.seen() ? 0 : 0.03, k.seen() ? 0 : Math.PI, () => {
      for (let i = 0; i < parts; i++) k.at(((i + 0.5) / parts - 0.5) * len, 0, 0, 0, () => k.stoneWall(len / parts, stage ? wallH * r(0.68, 1.05) : wallH, { course: 0.085 }))
    })
  })
  const n = Math.max(2, Math.round(w / 0.6))
  const tall = [0.42, full * 0.95, full * 1.2][stage]
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      if (i % n && j % n) continue
      const [x, z] = [(i / n - 0.5) * o, (j / n - 0.5) * o]
      k.beam(x, 0, z, x + r.around(0.02), tall * r(0.9, 1.1), z + r.around(0.02), 0.045, POLE)
    }
  k.sides(o, o, (len) => {
    if (!stage) return k.beam(-len / 2, 0.3, 0, len / 2, 0.3, 0, 0.012, 0xd8c69a)
    for (let y = full * 0.5; y < tall; y += full * 0.45) {
      k.beam(-len / 2, y, 0.02, len / 2, y, 0.02, 0.035, 0xa67a46)
      k.add('box', 0, y + 0.02, -0.01, len, 0.025, 0.12, 0xb08a54, { vary: 0.08 })
    }
    for (let i = 0; i < n; i += 2) k.beam((i / n - 0.5) * len, 0.05, 0.03, ((i + 1) / n - 0.5) * len, full * 0.5, 0.03, 0.026, 0xa67a46)
  })
  if (stage === 2) {
    const m = Math.max(2, Math.round(w / 0.36))
    const [low, top] = [full * 0.92, full * 0.92 + Math.min(1.1, w * 0.42)]
    for (let i = 0; i <= m; i++) {
      const x = (i / m - 0.5) * w
      for (const e of [-1, 1]) k.beam(x, low, (e * w) / 2, x, top, 0, 0.05, 0xb98c50)
      k.beam(x, low, -w / 2, x, low, w / 2, 0.045, 0xa67a46)
    }
    k.beam(-w / 2, top, 0, w / 2, top, 0, 0.06, 0xb98c50)
  }
  if (size > 1 && stage) {
    // jeřáb s kladkou
    const h = full * 1.75
    k.at(w * 0.2, 0, -w * 0.12, 0, () => {
      k.beam(0, 0, 0, 0, h, 0, 0.09, 0x7a5433)
      for (const [x, z] of [[0.3, 0], [-0.3, 0], [0, 0.3]]) k.beam(x, 0, z, 0, h * 0.45, 0, 0.045, 0x7a5433)
      k.beam(-0.35, h * 0.86, 0, 0.75, h * 1.08, 0, 0.065, 0x7a5433)
      k.beam(0.72, h * 1.07, 0, 0.72, h * 0.55, 0, 0.014, 0xd0bd90)
      k.add('stone', 0.72, h * 0.52, 0, 0.2, 0.15, 0.16, STONE)
    })
  }
  const q = size === 1 ? 0.12 : w * 0.24
  k.logs(q, size === 1 ? 0.05 : w * 0.25, 0.5, 3, size === 1 ? 0.35 : 0.8, 0.08)
  for (let i = 0; i < size * size * 6 + 6; i++) k.add('stone', -q + r.around(size * 0.1), 0.04 + r(0.03 * size), -q * 0.4 + r.around(size * 0.09), 0.12, 0.09, 0.1, STONE, { rot: [0, r(3), 0], vary: 0.18 })
  return k.build()
}

/** Trosky, `size` = 1, 3 nebo 5 dlaždic. */
export function rubble(s, size) {
  const k = new Builder(50 + size, 0, s)
  const { r } = k
  const w = size * 0.82
  k.yard(size - 0.05, size - 0.05)
  for (let i = 0; i < w * w * 60; i++) {
    const q = r(0.1, 0.22)
    k.add('ball', r.around(w / 2), 0.006, r.around(w / 2), q, 0.014, q, r.pick([0x3a332c, 0x4a4036, 0x2c2723]), { vary: 0.06 })
  }
  for (let i = 0; i < w * w * (size === 5 ? 110 : 150); i++) {
    const [x, z] = [r.around(w / 2), r.around(w / 2)]
    const heap = Math.max(0, 1 - Math.hypot(x, z) / (w * 0.6)) * 0.16 * Math.sqrt(size)
    const q = r(0.05, 0.12) * (1 + size * 0.06)
    k.add('stone', x, r(heap) + 0.02, z, q, q * 0.7, q, r.pick([0x8f8472, 0x7d7362, 0x5a5046, 0x9a5236]), { rot: [r(3), r(3), r(3)], vary: 0.18 })
  }
  for (let i = 0; i < w * 14; i++) {
    const [x, z, a] = [r.around(w * 0.38), r.around(w * 0.38), r(6.28)]
    k.beam(x, 0.03, z, x + Math.cos(a) * 0.32, r(0.03, 0.3), z + Math.sin(a) * 0.32, 0.05, 0x2e2119, { vary: 0.12 })
  }
  // torza zdí v rozích
  for (const [cx, cz] of size === 1 ? [[-1, -1]] : [[-1, -1], [1, -1], [-1, 1]])
    k.at(cx * w * 0.4, 0, cz * w * 0.4, 0, () => {
      for (let i = 0; i < 5; i++) {
        const h = (0.5 - i * 0.09) * (size === 1 ? 0.8 : 1.3)
        for (const a of [0, 1]) for (let y = 0; y < h; y += 0.09) k.add('stone', a ? 0 : -cx * i * 0.12, y + 0.045, a ? -cz * i * 0.12 : 0, 0.12, 0.088, 0.12, 0x7d7362, { vary: 0.2, rot: [0, r.around(0.12), 0] })
      }
    })
  return k.build()
}
