// Drobnosti kolem budov. První parametr je vždy Builder.
import { HP } from './builder.js'

export function weaponRack(k, x, z, rot, bows = false) {
  k.at(x, 0, z, rot, () => {
    for (const s of [-1, 1]) k.beam(s * 0.24, 0, 0, s * 0.24, 0.4, 0, 0.03, 0x5b3d24)
    for (const y of [0.14, 0.36]) k.beam(-0.27, y, 0, 0.27, y, 0, 0.025, 0x6d4a2c)
    for (let i = 0; i < 5; i++) {
      const px = -0.18 + i * 0.09
      if (bows) {
        for (let j = 0; j < 6; j++) {
          const bend = (t) => [px + 0.05 * Math.sin(t * Math.PI), 0.06 + t * 0.5, 0.05]
          k.beam(...bend(j / 6), ...bend((j + 1) / 6), 0.016, 0x8a5a2e, { vary: 0.05 })
        }
        k.beam(px, 0.06, 0.05, px, 0.56, 0.05, 0.006, 0xe0d8c0)
      } else {
        k.beam(px, 0, 0.07, px, 0.6, -0.01, 0.016, 0x8a6a42)
        k.add('cone', px, 0.64, -0.014, 0.034, 0.1, 0.016, 0xc9ced4, { vary: 0.05 })
      }
    }
  })
}

export function dummy(k, x, z, rot) {
  k.at(x, 0, z, rot, () => {
    k.beam(0, 0, 0, 0, 0.56, 0, 0.036, 0x5b3d24)
    k.beam(-0.2, 0.42, 0, 0.2, 0.42, 0, 0.032, 0x5b3d24)
    k.add('cyl', 0, 0.35, 0, 0.17, 0.26, 0.14, 0xc3a25a, { vary: 0.05 })
    k.add('ball', 0, 0.58, 0, 0.13, 0.14, 0.13, 0xb08e49)
    for (const y of [0.27, 0.42]) k.add('cyl', 0, y, 0, 0.178, 0.014, 0.148, 0x5f4526)
    k.add('cyl', 0, 0.355, 0.075, 0.1, 0.012, 0.1, 0xb3392c, { rot: [HP, 0, 0], vary: 0 })
  })
}

/** Slaměný terč na stojanu, líc +z. */
export function target(k, x, z, rot, s = 0.46) {
  k.at(x, 0, z, rot, () => {
    for (const e of [-1, 1]) k.beam(e * s * 0.5, 0, 0.08, e * s * 0.12, s * 1.5, -0.03, 0.035, 0x5b3d24)
    k.beam(0, 0, -0.26, 0, s * 1.4, -0.04, 0.035, 0x5b3d24)
    k.at(0, s * 0.92, 0.02, [HP - 0.14, 0, 0], () => {
      k.add('cyl', 0, 0, 0, s, 0.09, s, 0xc9a85e, { vary: 0.03 })
      ;[[0.86, 0xefe6cf], [0.64, 0x2f5f9a], [0.44, 0xb3392c], [0.2, 0xe8c040]].forEach(([q, c], i) => k.add('cyl', 0, 0.045 + i * 0.004, 0, s * q, 0.01, s * q, c, { vary: 0.02 }))
      for (const [ax, az] of [[0.05, 0.02], [-0.07, 0.08], [0.02, -0.12]]) {
        k.beam(ax, 0.04, az, ax + 0.02, 0.24, az + 0.02, 0.01, 0x8a6a42)
        k.add('box', ax + 0.02, 0.23, az + 0.02, 0.03, 0.05, 0.006, 0xe8e4da)
      }
    })
  })
}

/** Ohrada: 'poles' zahrocené kůly, 'rails' dvě ráhna. */
export function fence(k, ax, az, bx, bz, kind = 'rails', h = 0.4) {
  const len = Math.hypot(bx - ax, bz - az)
  const at = (t) => [ax + (bx - ax) * t, az + (bz - az) * t]
  if (kind === 'poles') {
    const n = Math.round(len / 0.066)
    for (let i = 0; i <= n; i++) {
      const [x, z] = at(i / n)
      const y = h + k.r(0.05)
      k.add('cyl', x, y / 2, z, 0.064, y, 0.064, 0x73502f, { vary: 0.16 })
      k.add('cone', x, y + 0.035, z, 0.064, 0.075, 0.064, 0xa87f4f, { vary: 0.12 })
    }
    k.beam(ax, h * 0.6, az, bx, h * 0.6, bz, 0.035, 0x5b3d24)
    return
  }
  const n = Math.max(1, Math.round(len / 0.36))
  for (let i = 0; i <= n; i++) {
    const [x, z] = at(i / n)
    k.beam(x, 0, z, x + k.r.around(0.01), h * k.r(0.95, 1.1), z, 0.05, 0x6d4a2c)
  }
  for (const y of [0.45, 0.85]) k.beam(ax, h * y, az, bx, h * y + k.r.around(0.015), bz, 0.032, 0x8a6236)
}

/** Kůň, hlava k +x. */
export function horse(k, x, z, rot, color = 0x7a4a28) {
  const o = { vary: 0.03, hue: 0.004 }
  k.at(x, 0, z, rot, () => {
    k.add('ball', 0, 0.5, 0, 0.56, 0.27, 0.24, color, o)
    k.add('ball', -0.17, 0.53, 0, 0.26, 0.28, 0.25, color, o)
    k.add('ball', 0.17, 0.52, 0, 0.24, 0.28, 0.23, color, o)
    for (const [px, pz] of [[-0.2, 0.07], [-0.2, -0.07], [0.19, 0.07], [0.19, -0.07]]) {
      k.beam(px, 0.44, pz, px + 0.015, 0.2, pz, 0.075, color, { geo: 'cyl', ...o })
      k.beam(px + 0.015, 0.22, pz, px, 0.03, pz, 0.045, 0x3a2416, { geo: 'cyl', ...o })
    }
    k.beam(0.21, 0.54, 0, 0.37, 0.8, 0, 0.13, color, { geo: 'cyl', ...o })
    k.beam(0.35, 0.8, 0, 0.5, 0.66, 0, 0.095, color, { geo: 'cyl', ...o })
    for (let i = 0; i < 7; i++) k.add('box', 0.18 + i * 0.027, 0.63 + i * 0.035, 0, 0.04, 0.09, 0.035, 0x2a1a10, { rot: [0, 0, 0.5], vary: 0.05 })
    for (const e of [-1, 1]) k.add('cone', 0.36, 0.87, e * 0.03, 0.03, 0.06, 0.03, color, o)
    k.beam(-0.28, 0.56, 0, -0.37, 0.25, 0, 0.055, 0x2a1a10, { geo: 'cyl', ...o })
  })
}

export function hay(k, x, z, s = 0.4) {
  k.add('cone', x, s * 0.4, z, s * 0.95, s * 0.85, s * 0.95, 0x9a7a3c, { vary: 0 })
  for (let i = 0; i < 260 * s * 2; i++) {
    const [a, t] = [k.r(6.28), k.r()]
    const q = s * 0.52 * (1 - t * 0.9)
    k.add('box', x + Math.cos(a) * q, t * s * 0.82 + 0.02, z + Math.sin(a) * q, 0.01, 0.12, 0.01, k.r.pick([0xd2b56e, 0xc3a25a, 0xb08e49]), { rot: [k.r.around(0.8), a, k.r.around(0.8)], vary: 0.14 })
  }
}

export function trough(k, x, z, rot, len = 0.5) {
  k.at(x, 0, z, rot, () => {
    k.add('box', 0, 0.11, 0, len, 0.16, 0.18, 0x6d4a2c)
    k.add('box', 0, 0.185, 0, len - 0.05, 0.02, 0.12, 0x3f6f86, { vary: 0.02 })
  })
}

/** Kolo o průměru `s`, osa podél z. */
export function wheel(k, x, y, z, s, rot = 0, color = 0x6d4a2c) {
  k.at(x, y, z, rot, () => {
    const n = 14
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      k.add('box', Math.cos(a) * s * 0.45, Math.sin(a) * s * 0.45, 0, s * 0.1, s * 0.215, 0.045, color, { rot: [0, 0, a], vary: 0.08 })
      if (i % 2 === 0) k.beam(0, 0, 0, Math.cos(a) * s * 0.42, Math.sin(a) * s * 0.42, 0, s * 0.06, 0x8a6236)
    }
    k.add('cyl', 0, 0, 0, s * 0.2, 0.08, s * 0.2, 0x3d3a38, { rot: [HP, 0, 0] })
  })
}

/** Dvoukolák, oj k +x. */
export function cart(k, x, z, rot, load) {
  k.at(x, 0, z, rot, () => {
    k.add('box', 0, 0.24, 0, 0.5, 0.03, 0.3, 0x8a6236)
    for (const e of [-1, 1]) {
      k.at(0, 0.25, e * 0.15, 0, () => k.planks(0.5, 0.13, { color: 0x94703f, pw: 0.06 }))
      wheel(k, 0, 0.17, e * 0.2, 0.34)
      k.beam(0.2, 0.23, e * 0.1, 0.62, 0.12, e * 0.06, 0.03, 0x6d4a2c)
    }
    if (load === 'sacks') for (const [a, b] of [[-0.13, 0.05], [0.04, -0.05], [0.15, 0.06]]) k.at(0, 0.25, 0, 0, () => k.sack(a, b, 0.15))
    else if (load) for (let i = 0; i < 34; i++) k.add('stone', k.r.around(0.2), 0.27 + k.r(0.11), k.r.around(0.11), 0.09, 0.07, 0.08, Array.isArray(load) ? k.r.pick(load) : load, { rot: [k.r(3), k.r(3), 0], vary: 0.12 })
  })
}

export function anvil(k, x, z, rot = 0) {
  k.at(x, 0, z, rot, () => {
    k.add('cyl', 0, 0.12, 0, 0.2, 0.24, 0.2, 0x6a4b2e)
    k.add('box', 0, 0.27, 0, 0.11, 0.07, 0.08, 0x44474c, { vary: 0.03 })
    k.add('box', 0, 0.33, 0, 0.27, 0.06, 0.11, 0x5b6068, { vary: 0.03 })
    k.add('cone', 0.18, 0.335, 0, 0.055, 0.13, 0.08, 0x5b6068, { rot: [0, 0, -HP], vary: 0.03 })
    k.beam(-0.1, 0.38, 0.03, 0.1, 0.375, 0.03, 0.02, 0x8a6a42)
    k.add('box', -0.1, 0.385, 0.03, 0.05, 0.045, 0.08, 0x3a3c40)
  })
}

/** Studna se stříškou. */
export function well(k, x, z, s = 0.5) {
  k.at(x, 0, z, 0, () => {
    k.round([[s * 0.42, 0], [s * 0.42, 0.24]], { color: k.s.stone, geo: 'stone', w: 0.1, row: 0.08, thick: 0.09, vary: 0.16 })
    k.add('cyl', 0, 0.2, 0, s * 0.74, 0.02, s * 0.74, 0x274a5c, { vary: 0 })
    for (const e of [-1, 1]) k.beam(e * s * 0.42, 0.2, 0, e * s * 0.42, 0.66, 0, 0.04, k.s.wood)
    k.beam(-s * 0.46, 0.55, 0, s * 0.46, 0.55, 0, 0.045, 0x8a6236, { geo: 'cyl' })
    k.beam(0, 0.55, 0, 0, 0.36, 0, 0.01, 0xc9b58a)
    k.add('cyl', 0, 0.33, 0, 0.09, 0.09, 0.09, 0x7d5632)
    k.at(0, 0.64, 0, 0, () => k.gable(s * 1.1, s * 0.75, s * 0.4, { kind: 'shingle', color: k.s.roof.color }))
  })
}

/** Postavička pro ozdobu, líc +z. */
export function figure(k, x, z, rot, { coat = 0x8a6a42, umbrella = false, y = 0, s = 1, stone = false } = {}) {
  const c = (v) => (stone ? k.s.trim : v)
  const o = { vary: 0.03, hue: 0 }
  k.at(x, y, z, rot, () => {
    for (const e of [-1, 1]) k.beam(e * 0.05 * s, 0, 0, e * 0.04 * s, 0.34 * s, 0, 0.075 * s, c(0x3c4048), { geo: 'cyl', ...o })
    k.add('cyl', 0, 0.45 * s, 0, 0.21 * s, 0.32 * s, 0.14 * s, c(coat), o)
    k.add('ball', 0, 0.7 * s, 0, 0.13 * s, 0.15 * s, 0.13 * s, c(0xe0b28c), o)
    k.add('ball', 0, 0.75 * s, -0.01 * s, 0.14 * s, 0.1 * s, 0.14 * s, c(0x4a3020), o)
    k.beam(-0.11 * s, 0.57 * s, 0, -0.15 * s, 0.3 * s, 0.04 * s, 0.05 * s, c(coat), { geo: 'cyl', ...o })
    k.beam(0.11 * s, 0.57 * s, 0, 0.17 * s, umbrella ? 0.62 * s : 0.32 * s, 0.09 * s, 0.05 * s, c(coat), { geo: 'cyl', ...o })
    if (umbrella) {
      k.beam(0.17, 0.52, 0.09, 0.17, 1.02, 0.09, 0.016, 0x3d3a38)
      k.at(0.17, 0.92, 0.09, 0, () => k.round([[0.23, 0], [0.16, 0.08], [0.01, 0.13]], { w: 0.12, row: 0.07, vary: 0, hue: 0, color: k.team }))
    }
  })
}

export function cypress(k, x, z, h = 0.8) {
  k.beam(x, 0, z, x, 0.15, z, 0.05, 0x5b3d24)
  for (let i = 0; i < 260 * h; i++) {
    const [t, a] = [k.r(), k.r(6.28)]
    const q = h * 0.17 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.84)) * k.r(0.75, 1)
    k.add('leaf', x + Math.cos(a) * q, 0.08 + t * h, z + Math.sin(a) * q, 0.07, 0.1, 0.07, k.r.pick([0x3c5c30, 0x48683a, 0x2f4c28]), { rot: [k.r.around(0.4), a + HP, k.r.around(0.4)], vary: 0.1 })
  }
}

/** Dělo na lafetě, hlaveň k +z. */
export function cannon(k, x, y, z, rot, s = 1) {
  k.at(x, y, z, rot, () => {
    k.beam(0, 0.1 * s, -0.16 * s, 0, 0.16 * s, 0.3 * s, 0.13 * s, 0x8f6a34, { geo: 'cyl', vary: 0.03 })
    for (const t of [0, 0.5, 0.97]) k.add('cyl', 0, (0.1 + 0.06 * t) * s, (-0.16 + 0.46 * t) * s, 0.16 * s, 0.035 * s, 0.16 * s, 0xa9803f, { rot: [HP - 0.13, 0, 0], vary: 0.03 })
    k.add('cyl', 0, 0.161 * s, 0.302 * s, 0.075 * s, 0.01, 0.075 * s, 0x141214, { rot: [HP - 0.13, 0, 0], vary: 0 })
    for (const e of [-1, 1]) k.beam(e * 0.09 * s, 0.03 * s, -0.2 * s, e * 0.09 * s, 0.1 * s, 0.12 * s, 0.05 * s, 0x5b3d24)
  })
}
