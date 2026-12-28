import * as THREE from 'three'
import { Kit, dust } from './kit.js'

const TAU = Math.PI * 2
const dir = (r) => {
  const y = r(-0.6, 1)
  const a = r(TAU)
  const s = Math.sqrt(1 - y * y)
  return [Math.cos(a) * s, y, Math.sin(a) * s]
}
const SNOW = 0xeef3fa
const MOSS = 0x5d7a2a

/** Shluk listí na povrchu zploštělé koule. */
function foliage(k, x, y, z, rad, n, greens, size, { squash = 0.82, long = 1 } = {}) {
  const { r } = k
  for (let i = 0; i < n; i++) {
    const [dx, dy, dz] = dir(r)
    const q = rad * Math.pow(r(), 0.28)
    const light = (dy + 1) / 2
    const c = new THREE.Color(r.pick(greens)).offsetHSL(0, 0, (light - 0.5) * 0.09)
    k.add('leaf', x + dx * q, y + dy * q * squash, z + dz * q, size * r(0.7, 1.3), size * long * r(0.9, 1.5), size, c, {
      rot: [r.around(1.2), Math.atan2(dx, dz) + r.around(1), r(6.28)],
      vary: 0.09,
      hue: 0.016,
    })
  }
}

/** Lomená větev přes zadané body, tloušťka plynule klesá. */
function path(k, pts, from, to, color, opt = {}) {
  for (let i = 1; i < pts.length; i++) {
    const t = from + ((to - from) * (i - 0.5)) / (pts.length - 1)
    const c = Array.isArray(color) ? color[i % color.length] : color
    k.beam(...pts[i - 1], ...pts[i], t, c, { geo: 'cyl', vary: 0.12, ...opt })
    k.add('ball', ...pts[i], t, t, t, c, { vary: 0.08 })
  }
}

const roots = (k, spread, t, color, n = 6) => {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + k.r(0.6)
    k.beam(0, spread * 0.6, 0, Math.cos(a) * spread, -0.01, Math.sin(a) * spread, t, color, { geo: 'cyl' })
  }
}
const tufts = (k, n, spread, h, colors) => {
  for (let i = 0; i < n; i++) k.tuft(k.r.around(spread), k.r.around(spread), h, 5, colors)
}

// ---- stromy ----

/** Listnáč: kmen, větve a koruna z chomáčů. Druhy se liší poměry a barvou. */
function broadleaf(seed, { height, greens, trunk = 0.46, thick = 0.15, bark = 0x5f4a33, spread = 0.44, crown = 0.38, blobs = 9, puff = 0.27, leaf = 0.05, dense = 640, marks = 0, grass }) {
  const k = new Kit(seed)
  const { r } = k
  const th = height * trunk
  const lean = [r.around(0.08), r.around(0.08)]
  for (let i = 0; i < 9; i++) {
    const [a, b] = [i / 9, (i + 1) / 9]
    k.beam(lean[0] * a, a * th, lean[1] * a, lean[0] * b, b * th + 0.02, lean[1] * b, thick * (1 - a * 0.43), bark, { geo: 'cyl', vary: 0.1 })
  }
  // tmavé šrámy na bílé kůře břízy
  for (let i = 0; i < marks; i++) {
    const [t, a] = [r(0.05, 1), r(TAU)]
    const q = thick * (1 - t * 0.43) * 0.46
    k.add('box', lean[0] * t + Math.cos(a) * q, t * th, lean[1] * t + Math.sin(a) * q, 0.012, r(0.012, 0.03), r(0.03, 0.06), 0x2b2724, { rot: [0, -a, 0], vary: 0.05 })
  }
  roots(k, thick * 0.95, thick * 0.34, bark)
  const turn = r(TAU)
  for (let i = 0; i < blobs; i++) {
    const a = turn + i * 2.4 + r(0.5)
    const lvl = i / (blobs - 1)
    const out = spread * (1 - lvl * 0.68) * r(0.8, 1.2)
    const [x, y, z] = [lean[0] + Math.cos(a) * out, th + lvl * height * crown + r.around(0.05), lean[1] + Math.sin(a) * out]
    k.beam(lean[0] * 0.8, th * 0.8, lean[1] * 0.8, x, y, z, thick * 0.3, bark, { geo: 'cyl' })
    foliage(k, x, y, z, puff * r(0.82, 1.15) * (1 - lvl * 0.12), dense, greens, leaf)
  }
  tufts(k, 9, 0.25, 0.07, grass)
  return k.build()
}

const oak = (seed, i, o) => broadleaf(seed, { height: 1.62 + i * 0.1, ...o })
const beech = (seed, i, o) =>
  broadleaf(seed, { height: 1.95 + i * 0.1, trunk: 0.42, thick: 0.13, bark: 0x8a8375, spread: 0.36, crown: 0.46, blobs: 11, puff: 0.26, leaf: 0.045, ...o })
const birch = (seed, i, o) =>
  broadleaf(seed, { height: 1.75 + i * 0.12, trunk: 0.5, thick: 0.085, bark: 0xe3ded2, spread: 0.25, crown: 0.44, blobs: 9, puff: 0.2, leaf: 0.036, dense: 380, marks: 34, ...o })

/** Smrk: patra větví s jehličím. */
function spruce(seed, i, { greens = [0x3b5b30, 0x466a37, 0x325029, 0x567a40], grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const height = 1.75 + i * 0.2
  k.beam(0, 0, 0, 0, height * 0.8, 0, 0.075, 0x57402b, { geo: 'cyl' })
  const tiers = 13
  for (let t = 0; t < tiers; t++) {
    const f = t / tiers
    const y = height * (0.2 + 0.78 * f)
    const rad = (1 - f) * 0.43 + 0.05
    const boughs = Math.round(12 - f * 6)
    for (let b = 0; b < boughs; b++) {
      const a = (b / boughs) * TAU + t * 0.7 + r.around(0.2)
      const len = rad * r(0.8, 1.12)
      const [cx, cz] = [Math.cos(a), Math.sin(a)]
      for (let n = 0; n < 34; n++) {
        const q = r()
        const side = r.around(0.075) * (1.2 - q)
        k.add('box', cx * q * len - cz * side, y - q * q * len * 0.5 + r.around(0.012), cz * q * len + cx * side, 0.011, 0.075, 0.011, r.pick(greens), {
          rot: [Math.PI / 2 + 0.55 + r.around(0.4), Math.PI / 2 - a + r.around(0.9), 0],
          vary: 0.1,
        })
      }
    }
  }
  tufts(k, 7, 0.2, 0.06, grass)
  return k.build()
}

/** Chomáč jehlic, zploštělý do polštáře. */
function needles(k, x, y, z, rad, n, greens, squash) {
  const { r } = k
  for (let i = 0; i < n; i++) {
    const [dx, dy, dz] = dir(r)
    const q = rad * Math.pow(r(), 0.35)
    k.add('box', x + dx * q, y + Math.abs(dy) * q * squash, z + dz * q, 0.01, 0.085, 0.01, r.pick(greens), {
      rot: [r.around(0.9), Math.atan2(dx, dz), r.around(0.9)],
      vary: 0.12,
    })
  }
}

/** Borovice: holý rezavý kmen a koruna v patrech nahoře. */
function pine(seed, i, { greens = [0x4a6a3a, 0x587a42, 0x3d5a30, 0x6a8a4c], grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const height = 1.75 + i * 0.16
  const bend = [r.around(0.13), r.around(0.13)]
  const at = (t) => [bend[0] * Math.sin(t * 2.4), t * height * 0.9, bend[1] * Math.sin(t * 2.4)]
  const pts = Array.from({ length: 11 }, (_, j) => at(j / 10))
  path(k, pts.slice(0, 5), 0.125, 0.095, 0x5f4632)
  path(k, pts.slice(4), 0.095, 0.035, 0xa0663c)
  roots(k, 0.11, 0.045, 0x5a4330)
  for (let j = 0; j < 9; j++) {
    const lvl = j / 8
    const from = at(0.5 + lvl * 0.42)
    const a = seed + j * 2.4 + r(0.6)
    const out = (0.4 - lvl * 0.26) * r(0.8, 1.15)
    const to = [from[0] + Math.cos(a) * out, from[1] + 0.1 + r(0.06), from[2] + Math.sin(a) * out]
    k.beam(...from, ...to, 0.028, 0x8d5a36, { geo: 'cyl' })
    needles(k, ...to, r(0.17, 0.23), 420, greens, 0.55)
  }
  needles(k, ...at(1), 0.18, 420, greens, 0.7)
  tufts(k, 7, 0.22, 0.06, grass)
  return k.build()
}

/** Pinie: vysoký kmen a plochý deštník. */
function umbrellaPine(seed, i, { grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const height = 1.55 + i * 0.16
  const bend = [r.around(0.16), r.around(0.16)]
  const pts = Array.from({ length: 8 }, (_, j) => [bend[0] * Math.sin((j / 7) * 2.6), (j / 7) * height * 0.72, bend[1] * Math.sin((j / 7) * 2.6)])
  path(k, pts, 0.13, 0.085, [0x7d5a40, 0x6d4d37])
  roots(k, 0.11, 0.05, 0x6d4d37)
  const top = pts.at(-1)
  const greens = [0x4c6b32, 0x5c7d3a, 0x3f5b2b, 0x6f8f48]
  for (let j = 0; j < 13; j++) {
    const a = j * 2.4
    const q = Math.sqrt(j / 13) * 0.5
    const to = [top[0] + Math.cos(a) * q, height * 0.94 - q * 0.22, top[2] + Math.sin(a) * q]
    k.beam(...top, ...to, 0.03, 0x7d5a40, { geo: 'cyl' })
    needles(k, ...to, 0.2, 480, greens, 0.5)
  }
  tufts(k, 6, 0.24, 0.07, grass)
  return k.build()
}

/** Oliva: nízká, pokroucený kmen a stříbřité listí. */
function olive(seed, i, { grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const height = 0.95 + i * 0.1
  for (let s = 0; s < 4; s++) {
    const a0 = (s / 4) * TAU
    path(k, Array.from({ length: 8 }, (_, j) => {
      const t = j / 7
      const a = a0 + t * 2.2
      const q = 0.075 - t * 0.02 + Math.max(0, t - 0.7) * 0.25
      return [Math.cos(a) * q, t * height * 0.5, Math.sin(a) * q]
    }), 0.1, 0.06, [0x7a6a54, 0x685a47])
  }
  roots(k, 0.17, 0.06, 0x685a47, 7)
  const greens = [0x7b8a58, 0x8d9a68, 0x67774a, 0xa3ad82]
  for (let j = 0; j < 8; j++) {
    const a = seed + j * 2.4 + r(0.4)
    const lvl = j / 7
    const q = 0.4 * (1 - lvl * 0.65) * r(0.85, 1.15)
    const at = [Math.cos(a) * q, height * (0.62 + lvl * 0.3), Math.sin(a) * q]
    k.beam(0, height * 0.42, 0, ...at, 0.04, 0x685a47, { geo: 'cyl' })
    foliage(k, ...at, r(0.19, 0.25), 560, greens, 0.034, { long: 1.5 })
  }
  tufts(k, 7, 0.28, 0.08, grass)
  return k.build()
}

/** Cypřiš: úzký tmavý plamen. */
function cypress(seed, i, { grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const height = 1.8 + i * 0.2
  k.beam(0, 0, 0, 0, height * 0.5, 0, 0.08, 0x5f4a36, { geo: 'cyl' })
  const greens = [0x36502a, 0x426032, 0x2d4424, 0x50703c]
  for (let n = 0; n < 5200; n++) {
    const t = Math.pow(r(), 0.85)
    const rad = 0.185 * Math.sin(Math.PI * Math.pow(0.06 + t * 0.94, 0.62)) + 0.012
    const a = r(TAU)
    const wob = 1 + 0.16 * Math.sin(a * 3 + t * 9 + seed)
    const q = rad * wob * Math.pow(r(), 0.22)
    k.add('leaf', Math.cos(a) * q, height * (0.07 + t * 0.93), Math.sin(a) * q, 0.03, r(0.06, 0.1), 0.03, r.pick(greens), {
      rot: [r.around(0.35), Math.PI / 2 - a + r.around(0.7), r.around(0.25)],
      vary: 0.12,
    })
  }
  tufts(k, 6, 0.18, 0.07, grass)
  return k.build()
}

/** Zpeřený list: oblouk ze žebra a lístků po stranách. */
function frond(k, x, y, z, a, len, rise, droop, greens, { width = 0.13, n = 26, rib = 0.012 } = {}) {
  const { r } = k
  const [cx, cz] = [Math.cos(a), Math.sin(a)]
  const at = (t) => [x + cx * len * t, y + rise * t - droop * t * t, z + cz * len * t]
  const pts = Array.from({ length: 7 }, (_, i) => at(i / 6))
  path(k, pts, rib, rib * 0.4, 0x8a8f4a)
  for (let i = 1; i <= n; i++) {
    const t = i / n
    const w = width * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.86))
    const [px, py, pz] = at(t)
    for (const s of [-1, 1]) {
      const swing = a + s * (1.05 - t * 0.5)
      const [lx, lz] = [Math.cos(swing) * w * 0.5, Math.sin(swing) * w * 0.5]
      k.add('leaf', px + lx, py - w * 0.16, pz + lz, 0.034, w * 1.15, 0.03, r.pick(greens), {
        rot: [Math.PI / 2 + 0.3, Math.PI / 2 - swing, 0],
        vary: 0.1,
      })
    }
  }
}

const PALM = [0x6d8f35, 0x7fa23f, 0x5a7a2c, 0x93ad4e]
function palm(seed, i, { grass, greens = PALM } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const height = 1.35 + i * 0.2
  const a = r(TAU)
  const lean = r(0.12, 0.34)
  const at = (t) => [Math.cos(a) * lean * t * t, height * t, Math.sin(a) * lean * t * t]
  path(k, Array.from({ length: 25 }, (_, j) => at(j / 24)), 0.105, 0.062, [0x8a7355, 0x6f5b42])
  k.add('ball', 0, 0.02, 0, 0.19, 0.12, 0.19, 0x75614a)
  const [x, y, z] = at(1)
  for (let j = 0; j < 19; j++) {
    const low = j / 18
    frond(k, x, y, z, j * 2.4 + r(0.3), r(0.52, 0.66), 0.42 - low * 0.42, 0.52 + r(0.14), greens, { width: 0.17 })
  }
  for (let j = 0; j < 6; j++) k.add('ball', x + Math.cos(j) * 0.06, y - 0.05, z + Math.sin(j) * 0.06, 0.07, 0.08, 0.07, 0x7d6a35)
  tufts(k, 8, 0.22, 0.08, grass)
  return k.build()
}

/** Pralesní velikán: opěrné kořeny, patrová koruna a liány. */
function kapok(seed, i, { grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const height = 2.35 + i * 0.16
  const th = height * 0.6
  const bark = [0x857963, 0x7d725d]
  path(k, Array.from({ length: 10 }, (_, j) => [0, (j / 9) * th, 0]), 0.2, 0.12, bark)
  for (let j = 0; j < 7; j++) {
    const a = (j / 7) * TAU + r(0.4)
    for (let s = 0; s < 36; s++) {
      const t = s / 36
      const h = 0.46 * Math.pow(1 - t, 1.9) + 0.02
      k.add('box', Math.cos(a) * (0.06 + t * 0.3), h / 2, Math.sin(a) * (0.06 + t * 0.3), 0.012, h, 0.03 - t * 0.012, bark[0], { rot: [0, -a, 0], vary: 0.03 })
    }
  }
  const greens = [0x3f6a28, 0x4d7c2e, 0x325720, 0x659236]
  const pads = [[0, 1, 0, 0.34], [0, 0.88, 0, 0.36], [0.16, 0.92, 0.16, 0.3]]
  for (let j = 0; j < 7; j++) pads.push([Math.cos(j * 0.9 + 0.3) * 0.46, 0.84 + r.around(0.03), Math.sin(j * 0.9 + 0.3) * 0.5, r(0.24, 0.3)])
  for (let j = 0; j < 4; j++) pads.push([Math.cos(j * 1.57) * 0.3, 0.68 + r.around(0.04), Math.sin(j * 1.57) * 0.3, r(0.17, 0.21)])
  for (const [x, y, z, q] of pads) {
    k.beam(0, th * 0.93, 0, x, y * height - 0.05, z, 0.05, bark[1], { geo: 'cyl' })
    foliage(k, x, y * height, z, q, 700, greens, 0.058, { squash: 0.6 })
  }
  // liány visí z koruny, některé se vrací obloukem ke kmeni
  for (let j = 0; j < 17; j++) {
    const a = r(TAU)
    const q = r(0.22, 0.6)
    const top = height * r(0.72, 0.84)
    const len = r(0.35, 1.1)
    const loop = j % 4 === 0
    const pts = Array.from({ length: 9 }, (_, s) => {
      const t = s / 8
      const in2 = loop ? q * (1 - t * 0.85) : q
      return [Math.cos(a) * in2 + Math.sin(t * 6 + j) * 0.012, top - (loop ? Math.sin(t * Math.PI) * 0.4 + t * 0.15 : len * t), Math.sin(a) * in2]
    })
    path(k, pts, 0.016, 0.011, 0x5d6b30)
    for (const p of pts.slice(1)) for (let s = 0; s < 3; s++) k.add('leaf', p[0] + r.around(0.025), p[1] + r.around(0.05), p[2] + r.around(0.025), 0.035, 0.055, 0.03, r.pick(greens), { rot: [r.around(1), r(6), 2.6] })
  }
  for (let j = 0; j < 5; j++) frond(k, 0, th * (0.25 + j * 0.12), 0, r(TAU), 0.22, 0.12, 0.2, greens, { width: 0.09, n: 10 })
  tufts(k, 12, 0.36, 0.1, grass)
  return k.build()
}

const jungleTree = (seed, i, o) =>
  broadleaf(seed, { height: 1.55 + i * 0.14, trunk: 0.4, thick: 0.12, bark: 0x6f6350, spread: 0.42, crown: 0.48, blobs: 11, puff: 0.27, leaf: 0.072, dense: 420, greens: [0x3d7029, 0x4c8430, 0x2f5a22, 0x71a03c], ...o })

function bamboo(seed, i) {
  const k = new Kit(seed)
  const { r } = k
  for (let j = 0; j < 17 + i * 3; j++) {
    const [x, z] = [r.around(0.27), r.around(0.27)]
    const h = r(1.05, 1.75)
    const [lx, lz] = [x * r(0.2, 0.9), z * r(0.2, 0.9)]
    const at = (t) => [x + lx * t * t, h * t, z + lz * t * t]
    path(k, Array.from({ length: 10 }, (_, s) => at(s / 9)), 0.036, 0.018, r.pick([0x8aa045, 0x9fae52, 0x76913c]))
    for (let n = 0; n < 46; n++) {
      const [px, py, pz] = at(r(0.42, 1))
      const a = r(TAU)
      const q = r(0.03, 0.17)
      k.add('leaf', px + Math.cos(a) * q, py - q * 0.35, pz + Math.sin(a) * q, 0.026, 0.13, 0.03, r.pick([0x7d9f3a, 0x92b04a, 0x68882f, 0xa9bd5c]), { rot: [Math.PI / 2 + 0.45, Math.PI / 2 - a, 0], vary: 0.1 })
    }
  }
  tufts(k, 12, 0.3, 0.1)
  return k.build()
}

/** Holý strom: větve se dělí na tenčí a tenčí. */
function bare(seed, i, { bark = 0x6b5c4b, height = 1.45, grass, thick = 0.13 } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const grow = (p, d, len, t, depth) => {
    const pts = [p]
    let v = d
    for (let s = 0; s < 3; s++) {
      v = [v[0] + r.around(0.16), v[1] + 0.03, v[2] + r.around(0.16)]
      const q = pts.at(-1)
      pts.push([q[0] + (v[0] * len) / 3, q[1] + (v[1] * len) / 3, q[2] + (v[2] * len) / 3])
    }
    path(k, pts, t, t * 0.66, bark)
    if (!depth) return
    const n = depth > 2 ? 4 : 3
    const a0 = r(TAU)
    for (let b = 0; b < n; b++) {
      const a = a0 + (b / n) * TAU + r.around(0.4)
      const out = r(0.45, 0.85)
      grow(pts[b === 0 ? 3 : 2 + (b % 2)], [Math.cos(a) * out, r(0.5, 0.95), Math.sin(a) * out], len * r(0.6, 0.78), t * 0.6, depth - 1)
    }
  }
  grow([0, 0, 0], [r.around(0.1), 1, r.around(0.1)], (height + i * 0.13) * 0.42, thick, 4)
  roots(k, thick, thick * 0.35, bark)
  tufts(k, 6, 0.22, 0.06, grass)
  return k.build()
}

function stump(seed, { grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  k.add('cyl', 0, 0.06, 0, 0.17, 0.12, 0.17, 0x5f4a33)
  k.add('cyl', 0, 0.122, 0, 0.145, 0.006, 0.145, 0xc7a267, { vary: 0 })
  k.add('cyl', 0, 0.126, 0, 0.08, 0.004, 0.08, 0xb08a50, { vary: 0 })
  for (let i = 0; i < 5; i++) k.beam(0, 0.05, 0, Math.cos(i * 1.3) * 0.13, -0.01, Math.sin(i * 1.3) * 0.13, 0.05, 0x5a452f, { geo: 'cyl' })
  for (let i = 0; i < 26; i++) k.add('box', r.around(0.28), 0.006, r.around(0.28), 0.03, 0.008, 0.014, 0xc7a267, { rot: [0, r(3), 0] })
  tufts(k, 4, 0.22, 0.06, grass)
  return k.build()
}

// ---- kámen a zlato ----

/** Balvan: koule seříznutá rovinami. Méně rovin = hranatější kus. */
function boulder(r, size, color, { cuts = 16, flat = 0.85 } = {}) {
  const g = new THREE.IcosahedronGeometry(size * 1.12, 5)
  const planes = Array.from({ length: cuts }, () => [new THREE.Vector3(...dir(r)).normalize(), size * r(0.55, 0.86)])
  const p = g.attributes.position
  const colors = []
  const base = new THREE.Color(color)
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i)
    for (const [n, d] of planes) {
      const over = v.dot(n) - d
      if (over > 0) v.addScaledVector(n, -over)
    }
    p.setXYZ(i, v.x, v.y * flat, v.z)
  }
  g.computeVertexNormals()
  for (let i = 0; i < p.count; i += 3) {
    const c = base.clone().offsetHSL(r.around(0.012), 0, r.around(0.03))
    for (let j = 0; j < 3; j++) colors.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }))
  m.castShadow = m.receiveShadow = true
  return m
}
const place = (group, mesh, x, y, z, ry = 0) => {
  mesh.position.set(x, y, z)
  mesh.rotation.y = ry
  group.add(mesh)
}

function goldMine(seed) {
  const k = new Kit(seed)
  const { r } = k
  const group = new THREE.Group()
  const spots = [[0, -0.05, 0.3], [-0.24, 0.14, 0.2], [0.24, 0.1, 0.22], [0.02, 0.27, 0.15], [-0.2, -0.22, 0.18], [0.24, -0.22, 0.16]]
  for (const [x, z, s] of spots) {
    place(group, boulder(r, s, 0x8f8472), x, s * 0.35, z, r(6))
    for (let i = 0; i < 60 * (s / 0.2); i++) {
      const [dx, dy, dz] = dir(r)
      if (dy < 0) continue
      const q = s * r(0.72, 0.86)
      const g = r(0.018, 0.05)
      k.add('stone', x + dx * q, s * 0.35 + dy * q * 0.85, z + dz * q, g, g, g, r.pick([0xf2b920, 0xffd34d, 0xe09a12, 0xffe27a]), { rot: [r(3), r(3), r(3)], vary: 0.1 })
    }
  }
  for (let i = 0; i < 46; i++) {
    const s = r(0.018, 0.05)
    k.add('stone', r.around(0.46), s * 0.3, r.around(0.46), s, s, s, r() < 0.45 ? 0xf2b920 : 0x8f8472, { rot: [0, r(3), 0], vary: 0.16 })
  }
  group.add(k.build())
  return group
}

/** Lom: světlá skála s odštípnutými stěnami, kvádry a drť. */
function stoneMine(seed) {
  const k = new Kit(seed)
  const { r } = k
  const group = new THREE.Group()
  const pale = [0x969a9e, 0x868b90, 0xa3a6a7]
  const spots = [[-0.08, -0.14, 0.34], [0.22, 0.02, 0.24], [-0.26, 0.12, 0.22], [0.14, -0.28, 0.2]]
  for (const [x, z, s] of spots) place(group, boulder(r, s, r.pick(pale), { cuts: 8, flat: 1.05 }), x + r.around(0.03), s * 0.42, z + r.around(0.03), r(6))
  // nalámané kvádry vpředu
  const block = (x, y, z, s, a) => k.add('stone', x, y, z, s * 1.45, s * 0.85, s, r.pick([0xb0b3b3, 0x9fa4a7, 0xbcbdb9]), { rot: [r.around(0.04), a, r.around(0.04)], vary: 0.06, hue: 0.004 })
  const a = r.around(0.5) + 0.4
  block(0.04, 0.06, 0.3, 0.14, a)
  block(0.23, 0.06, 0.26, 0.13, a + 0.35)
  block(0.12, 0.165, 0.28, 0.125, a + 0.12)
  block(-0.2, 0.055, 0.34, 0.12, a - 0.7)
  for (let i = 0; i < 75; i++) {
    const s = r(0.02, 0.065)
    k.add('stone', r.around(0.47), s * 0.3, r.around(0.47), s * 1.2, s * 0.8, s, r.pick(pale), { rot: [r.around(0.4), r(3), r.around(0.4)], vary: 0.14, hue: 0.004 })
  }
  group.add(k.build())
  return group
}

function berryBush(seed, { grass } = {}) {
  const k = new Kit(seed)
  const { r } = k
  const lumps = [[0, 0.2, 0, 0.23], [-0.2, 0.15, 0.08, 0.17], [0.2, 0.15, 0.04, 0.18], [0.02, 0.14, 0.2, 0.17], [0, 0.15, -0.2, 0.16]]
  for (const [x, y, z, s] of lumps) {
    foliage(k, x, y, z, s, 520, [0x4d7330, 0x5b8236, 0x3f6328, 0x6d9140], 0.042)
    for (let i = 0; i < 26; i++) {
      const [dx, dy, dz] = dir(r)
      if (dy < -0.1) continue
      const b = r(0.03, 0.042)
      k.add('ball', x + dx * s * 1.02, y + dy * s * 0.86, z + dz * s * 1.02, b, b, b, r.pick([0xc4202c, 0xe0343a, 0x9c1626]), { vary: 0.06 })
    }
  }
  tufts(k, 8, 0.36, 0.08, grass)
  return k.build()
}

// ---- podrost a okrasa ----
const kit = (fn) => (seed, i, o) => {
  const k = new Kit(seed)
  fn(k, i, o ?? {})
  return k.build()
}
const tuft = kit((k, i, { grass = [0x7c9440, 0x8fa24c, 0x6a8436, 0xa9ab5c] }) => {
  for (let j = 0; j < 5; j++) k.tuft(k.r.around(0.1), k.r.around(0.1), 0.15, 12, grass)
})
const tallGrass = kit((k, i, { tall = [0xa3a552, 0xb8b468, 0x8a9444, 0xc9bf7c] }) => {
  for (let j = 0; j < 13; j++) k.tuft(k.r.around(0.24), k.r.around(0.24), k.r(0.2, 0.3), 11, tall)
})
const flowers = kit((k, i, { petals, grass }) => {
  const { r } = k
  const c = petals[i % petals.length]
  for (let j = 0; j < 8; j++) k.tuft(r.around(0.24), r.around(0.24), 0.09, 7, grass)
  for (let j = 0; j < 26; j++) {
    const [x, z, h] = [r.around(0.28), r.around(0.28), r(0.07, 0.15)]
    k.beam(x, 0, z, x, h, z, 0.007, 0x5a7a2c)
    k.add('ball', x, h, z, 0.05, 0.026, 0.05, c, { vary: 0.08 })
    k.add('ball', x, h + 0.008, z, 0.02, 0.016, 0.02, 0xd89a20)
  }
})
const lavender = kit((k) => {
  const { r } = k
  for (let j = 0; j < 90; j++) {
    const [a, q] = [r(TAU), r(0.02, 0.2)]
    const [x, z, h] = [Math.cos(a) * q, Math.sin(a) * q, r(0.14, 0.24)]
    k.beam(x * 0.5, 0, z * 0.5, x, h, z, 0.007, 0x8a9a6a)
    k.add('ball', x * 1.05, h + 0.02, z * 1.05, 0.022, 0.075, 0.022, r.pick([0x8468b8, 0x9a7cc8, 0x6f56a0]), { vary: 0.08 })
  }
})
const pebbles = (color) => (seed) => {
  const k = new Kit(seed)
  const { r } = k
  const group = new THREE.Group()
  for (let i = 0; i < 4; i++) {
    const s = r(0.035, 0.1)
    place(group, boulder(r, s, color), r.around(0.16), s * 0.2, r.around(0.16))
  }
  return group
}
/** Skupina balvanů, nízká, aby nevypadala jako překážka. */
const rocks = (color) => (seed, i, { grass } = {}) => {
  const k = new Kit(seed)
  const { r } = k
  const group = new THREE.Group()
  for (let j = 0; j < 3 + i; j++) {
    const s = j === 0 ? r(0.17, 0.22) : r(0.07, 0.14)
    const a = j * 2.2 + r(0.6)
    const q = j === 0 ? 0 : r(0.17, 0.28)
    place(group, boulder(r, s, color, { flat: 0.7 }), Math.cos(a) * q, s * 0.28, Math.sin(a) * q, r(6))
  }
  tufts(k, 9, 0.28, 0.09, grass)
  group.add(k.build())
  return group
}
const fern = kit((k, i, { ferns = [0x5c8a34, 0x6d9c3c, 0x4b742a, 0x82aa4a] }) => {
  const plants = i === 0 ? [[0, 0]] : [[-0.12, 0.05], [0.13, -0.04]]
  for (const [x, z] of plants) for (let j = 0; j < 9; j++) frond(k, x, 0.01, z, j * 0.7 + k.r(0.4), k.r(0.17, 0.25), 0.24, 0.26, ferns, { width: 0.085, n: 14, rib: 0.007 })
})
const bush = kit((k, i, { shrub = [0x55792f, 0x648a36, 0x476828, 0x7a9c48], grass }) => {
  const { r } = k
  for (let j = 0; j < 3 + i; j++) foliage(k, r.around(0.15), r(0.09, 0.15), r.around(0.15), r(0.12, 0.17), 380, shrub, 0.038)
  tufts(k, 6, 0.24, 0.07, grass)
})
const dryBush = kit((k, i, { twigs = 0x8d7550 }) => {
  const { r } = k
  for (let j = 0; j < 46; j++) {
    const a = r(TAU)
    const [q, h] = [r(0.08, 0.2), r(0.08, 0.22)]
    const mid = [Math.cos(a) * q * 0.5, h * 0.65, Math.sin(a) * q * 0.5]
    k.beam(0, 0, 0, ...mid, 0.011, twigs, { geo: 'cyl' })
    for (const s of [-0.4, 0.4]) k.beam(...mid, Math.cos(a + s) * q, h, Math.sin(a + s) * q, 0.007, twigs)
  }
})
const mushrooms = kit((k, i, { grass }) => {
  const { r } = k
  const cap = [0xc23a26, 0xa8763c, 0xd9b27a][i % 3]
  for (let j = 0; j < 6; j++) {
    const [x, z, s] = [r.around(0.14), r.around(0.14), r(0.6, 1.2)]
    k.add('cyl', x, 0.035 * s, z, 0.024 * s, 0.07 * s, 0.024 * s, 0xe9dfc8)
    k.add('ball', x, 0.075 * s, z, 0.085 * s, 0.055 * s, 0.085 * s, cap, { vary: 0.08 })
    if (i % 3 === 0) for (let d = 0; d < 6; d++) k.add('ball', x + Math.cos(d) * 0.026 * s, 0.098 * s, z + Math.sin(d) * 0.026 * s, 0.012, 0.008, 0.012, 0xf4efe2, { vary: 0 })
  }
  tufts(k, 5, 0.16, 0.06, grass)
})
const log = kit((k, i, { bark = 0x65503a, grass }) => {
  const { r } = k
  const a = [0.5, -0.65][i % 2]
  const [cx, cz] = [Math.cos(a) * 0.36, Math.sin(a) * 0.36]
  path(k, [[-cx, 0.06, -cz], [-cx * 0.3, 0.065, -cz * 0.3 + 0.01], [cx * 0.4, 0.06, cz * 0.4], [cx, 0.055, cz]], 0.13, 0.1, bark)
  k.beam(cx, 0.055, cz, cx * 1.02, 0.055, cz * 1.02, 0.085, 0xb8945e, { geo: 'cyl' })
  k.beam(0, 0.08, 0, 0.05, 0.2, 0.1, 0.03, bark, { geo: 'cyl' })
  k.beam(cx * 0.5, 0.08, cz * 0.5, cx * 0.5 - 0.08, 0.17, cz * 0.5 + 0.03, 0.024, bark, { geo: 'cyl' })
  for (let j = 0; j < 5; j++) k.add('ball', r.around(0.2) * cx * 3, 0.09, r.around(0.2) * cz * 3 + 0.05, 0.05, 0.016, 0.04, 0xc9a56c)
  tufts(k, 9, 0.3, 0.08, grass)
})
const leafPile = kit((k, i, { fallen }) => {
  const { r } = k
  for (let j = 0; j < 260; j++) {
    const [a, q] = [r(TAU), Math.pow(r(), 0.7) * 0.32]
    k.add('leaf', Math.cos(a) * q, 0.008 + r(0.03) * (1 - q * 3), Math.sin(a) * q, 0.045, 0.06, 0.05, r.pick(fallen), { rot: [Math.PI / 2 + r.around(0.5), r(6.28), 0], vary: 0.1 })
  }
})
/** Rákos s doutníky, roste na mělčině. */
const reeds = kit((k, i, { reed = [0x7f9440, 0x93a24c, 0x6b8036, 0xb0ab62] }) => {
  const { r } = k
  for (let j = 0; j < 60; j++) {
    const [x, z] = [r.around(0.27), r.around(0.2)]
    const h = r(0.28, 0.52)
    k.add('blade', x, 0, z, 0.022, h, h * 0.55, r.pick(reed), { rot: [r.around(0.12), r(6.28), r.around(0.14)], vary: 0.1 })
  }
  for (let j = 0; j < 8 + i * 2; j++) {
    const [x, z, h] = [r.around(0.23), r.around(0.16), r(0.42, 0.58)]
    k.beam(x, 0, z, x + r.around(0.02), h, z, 0.008, 0x8a8f4a)
    k.add('cyl', x, h, z, 0.026, 0.1, 0.026, 0x6b4526)
  }
})
const lilies = kit((k, i, { petals = [0xf6e9f0] }) => {
  const { r } = k
  for (let j = 0; j < 11; j++) {
    const s = r(0.07, 0.14)
    const [x, z] = [r.around(0.36), r.around(0.36)]
    const a = r(TAU)
    k.add('cyl', x, 0.006, z, s, 0.006, s, r.pick([0x4f7f35, 0x5f9040, 0x73a04a]), { vary: 0.08 })
    k.add('box', x + Math.cos(a) * s * 0.3, 0.01, z + Math.sin(a) * s * 0.3, s * 0.5, 0.004, 0.012, 0x3a5a3a, { rot: [0, -a, 0] })
    if (j % 4) continue
    for (let p = 0; p < 9; p++) k.add('leaf', x + Math.cos(p * 0.7) * 0.026, 0.035, z + Math.sin(p * 0.7) * 0.026, 0.03, 0.06, 0.03, petals[i % petals.length], { rot: [0.75, Math.PI / 2 - p * 0.7, 0], vary: 0.04 })
    k.add('ball', x, 0.034, z, 0.024, 0.024, 0.024, 0xe9b93a)
  }
})
const driftwood = kit((k, i) => {
  const c = 0xb5a68c
  path(k, [[-0.34, 0.035, 0.08], [-0.12, 0.05, 0.0], [0.1, 0.045, 0.03], [0.34, 0.03, -0.09]], 0.085, 0.04, c)
  k.beam(-0.05, 0.05, 0, 0.06, 0.16, -0.14, 0.035, c, { geo: 'cyl' })
  k.beam(0.12, 0.04, 0.02, 0.24, 0.09, 0.14, 0.026, c, { geo: 'cyl' })
})
const shells = kit((k) => {
  const { r } = k
  for (let j = 0; j < 9; j++) {
    const s = r(0.03, 0.055)
    k.add(j % 3 ? 'ball' : 'cone', r.around(0.2), s * 0.2, r.around(0.2), s, s * 0.5, s * 1.1, r.pick([0xf3e6d6, 0xe8b8a4, 0xd99a86, 0xfaf4ea]), { rot: [j % 3 ? 0 : 1.3, r(6), 0] })
  }
})
const pricklyPear = kit((k, i) => {
  const { r } = k
  const pad = (x, y, z, s, a, tilt, depth) => {
    const up = [Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a)]
    const c = [x + up[0] * s * 0.5, y + up[1] * s * 0.5, z + up[2] * s * 0.5]
    k.add('ball', ...c, s * 0.72, s, s * 0.2, r.pick([0x6f9148, 0x7da052, 0x5f8040]), { rot: [tilt * Math.sin(a), r(3), -tilt * Math.cos(a)], vary: 0.06 })
    const tip = [x + up[0] * s * 0.95, y + up[1] * s * 0.95, z + up[2] * s * 0.95]
    if (!depth) return k.add('ball', ...tip, 0.04, 0.05, 0.04, r.pick([0xc23a4a, 0xe8b23a]))
    for (let j = 0; j < 2; j++) pad(...tip, s * r(0.7, 0.85), r(TAU), r(0.3, 0.8), depth - 1)
  }
  for (let j = 0; j < 3; j++) pad(r.around(0.12), 0, r.around(0.12), r(0.15, 0.2), r(TAU), r(0.05, 0.4), 2)
})
const agave = kit((k, i) => {
  const { r } = k
  for (let j = 0; j < 26; j++) {
    const a = j * 2.4
    const up = 0.25 + (j / 26) * 1.0
    const len = 0.24 - (j / 26) * 0.05
    const [cx, cy] = [Math.cos(up) * len * 0.5, Math.sin(up) * len * 0.5]
    k.add('leaf', Math.cos(a) * cx, cy + 0.02, Math.sin(a) * cx, 0.075, len * 1.1, 0.06, r.pick([0x7f9a7a, 0x91ab88, 0x6d8768]), { rot: [Math.PI / 2 - up, Math.PI / 2 - a, 0], vary: 0.06 })
  }
})
/** Velké listy pralesního podrostu. */
const bigLeaf = kit((k, i, { ferns = [0x3f7a2c, 0x529236, 0x2f6224, 0x6fae44] }) => {
  const { r } = k
  for (let j = 0; j < 11 + i * 2; j++) {
    const a = j * 2.4 + r(0.3)
    const len = r(0.16, 0.28)
    const h = r(0.1, 0.26)
    const [x, z] = [Math.cos(a) * len, Math.sin(a) * len]
    k.beam(0, 0, 0, x * 0.8, h, z * 0.8, 0.012, 0x6a8a3a, { geo: 'cyl' })
    k.add('leaf', x * 1.15, h - 0.01, z * 1.15, r(0.17, 0.23), r(0.2, 0.28), 0.12, r.pick(ferns), { rot: [Math.PI / 2 + 0.35, Math.PI / 2 - a, 0], vary: 0.08 })
  }
})
const drift = kit((k, i) => {
  const { r } = k
  for (let j = 0; j < 14; j++) {
    const x = r.around(0.3)
    k.add('ball', x, -0.01, -x * 0.5 + r.around(0.07), r(0.16, 0.3), r(0.05, 0.1) * (1 - Math.abs(x) * 2), r(0.14, 0.22), 0xc6d2de, { vary: 0.01, hue: 0 })
  }
})
const floe = (seed, i) => {
  const k = new Kit(seed)
  const { r } = k
  const group = new THREE.Group()
  for (let j = 0; j < 4 + i; j++) {
    const s = r(0.09, 0.2)
    const m = boulder(r, s, 0xb4cad8, { cuts: 9 })
    m.scale.y = 0.16
    place(group, m, r.around(0.28), 0.0, r.around(0.28), r(6))
  }
  return group
}

// ---- krajiny ----
export const GREEN = [0x55762b, 0x64862f, 0x486a26, 0x769438]
const BEECH = [0x64883a, 0x759a42, 0x547632, 0x8aac52]
const BIRCH = [0x86a344, 0x9ab352, 0x748f3a, 0xb0c066]
const DRY = [0x9a9a4c, 0xaead60, 0x858a40, 0xbdb270]
const STRAW = [0xc0ad66, 0xd0bd7a, 0xa89a54, 0xb7a45a]
const JUNGLE = [0x5d9434, 0x72a83e, 0x4a7c2a, 0x8abb50]
const FROST = [0x9a9a78, 0xb0ad8c, 0x858468, 0xc6c4aa]
const FALLEN = [0xc8662a, 0xd98a34, 0xa84a22, 0xe0ac48, 0x8f5a30]
const GREY = 0x948b7a

/** Co v které krajině roste: jméno → [počet variant, model, vlastnosti]. Hra si jména bere ze scatter.ts. */
const LANDS = {
  temperate: {
    opt: {},
    trees: {
      oak: [4, (s, i) => oak(s, i, { greens: [GREEN, [0x4d7030, 0x5c7f35, 0x41622a, 0x6d8c3e], [0x6c7d2e, 0x7d8c36, 0x5c6e28, 0x8f9a42], GREEN][i] })],
      beech: [3, beech, { greens: BEECH }],
      birch: [3, birch, { greens: BIRCH }],
      pine: [3, pine],
      spruce: [4, spruce],
      dead: [2, bare],
    },
    decor: {
      tuft: [3, tuft], tallgrass: [3, tallGrass], fern: [3, fern], bush: [3, bush], mushrooms: [3, mushrooms], log: [2, log],
      flowers: [4, flowers, { petals: [0xfdf6e0, 0xf4d23c, 0xd06aa8, 0x6f8ae0] }], pebbles: [3, pebbles(GREY)], rocks: [3, rocks(GREY)],
      reeds: [3, reeds], lilies: [2, lilies], driftwood: [1, driftwood],
    },
    coat: { rocks: [MOSS, 0.82], log: [MOSS, 0.7] },
  },
  autumn: {
    opt: { grass: DRY },
    trees: {
      oak: [4, (s, i) => oak(s, i, { grass: DRY, greens: [[0xa8582a, 0xbf6e30, 0x8a4422, 0xcf8a3c], [0xb0402a, 0xc85434, 0x8f3022, 0xd9743c], [0xb88a30, 0xd0a43c, 0x9a7028, 0xe0bc54], [0x8a7a34, 0xa08c3c, 0x74682c, 0xb59a48]][i] })],
      beech: [3, (s, i) => beech(s, i, { grass: DRY, greens: [[0xc87a2c, 0xdc9438, 0xa86024, 0xe8b04c], [0xb8502c, 0xcc6834, 0x98401f, 0xdd8a40], [0xc89a34, 0xdcb244, 0xaa7e2a, 0xeccb62]][i] })],
      birch: [3, birch, { greens: [0xd9b238, 0xe8c64c, 0xc0982c, 0xf0d870] }],
      pine: [2, pine],
      spruce: [3, spruce],
      dead: [2, bare],
    },
    decor: {
      tuft: [3, tuft, { grass: DRY }], tallgrass: [3, tallGrass, { tall: STRAW }], fern: [3, fern, { ferns: [0xa8783a, 0xbd8c48, 0x8f6430, 0x8a8a40] }],
      bush: [3, (s, i) => bush(s, i, { grass: DRY, shrub: [[0xb0482c, 0xc65c34, 0x913a24, 0xd97a40], [0xb8842e, 0xcf9c3c, 0x9a6c26, 0xe0b655], [0x74803a, 0x8a9444, 0x606c30, 0xa09c4c]][i] })],
      mushrooms: [3, mushrooms], log: [2, log], leaves: [3, leafPile, { fallen: FALLEN }],
      flowers: [2, flowers, { petals: [0x9a5aa8, 0xe8dcc0], grass: DRY }], pebbles: [3, pebbles(GREY)], rocks: [3, rocks(GREY)],
      reeds: [3, reeds, { reed: STRAW }], driftwood: [1, driftwood],
    },
    coat: { rocks: [0x7a7a34, 0.85], log: [MOSS, 0.7] },
  },
  mediterranean: {
    opt: { grass: DRY },
    trees: {
      olive: [4, olive],
      cypress: [4, cypress],
      umbrella: [3, umbrellaPine],
      oak: [3, (s, i) => oak(s, i, { height: 1.3 + i * 0.12, grass: DRY, leaf: 0.04, greens: [0x5f7034, 0x6f803c, 0x505f2c, 0x858f4c] })],
      palm: [2, palm],
      dead: [2, bare],
    },
    decor: {
      tuft: [3, tuft, { grass: DRY }], tallgrass: [3, tallGrass, { tall: STRAW }], drybush: [3, dryBush], lavender: [2, lavender],
      cactus: [3, pricklyPear], agave: [2, agave], bush: [3, bush, { shrub: [0x74803f, 0x87914c, 0x606c34, 0x9aa060], grass: DRY }],
      flowers: [2, flowers, { petals: [0xd8361f, 0xf2d04a], grass: DRY }], pebbles: [3, pebbles(0xb8a88a)], rocks: [3, rocks(0xbcae92)],
      reeds: [3, reeds, { reed: DRY }], shells: [2, shells], driftwood: [1, driftwood],
    },
    coat: {},
  },
  jungle: {
    opt: { grass: JUNGLE },
    trees: { kapok: [4, kapok], broad: [4, jungleTree], palm: [4, palm, { greens: [0x5f9232, 0x74a83c, 0x4c7a28, 0x8fb94c] }], bamboo: [3, bamboo], dead: [1, bare] },
    decor: {
      tuft: [3, tuft, { grass: JUNGLE }], tallgrass: [2, tallGrass, { tall: JUNGLE }], fern: [3, fern, { ferns: [0x4a8a2e, 0x5fa038, 0x3a7024, 0x7ab848] }],
      bigleaf: [3, bigLeaf], bush: [3, bush, { shrub: [0x3f7a2a, 0x4f8e34, 0x2f6020, 0x6aa642], grass: JUNGLE }], mushrooms: [2, mushrooms], log: [2, log],
      flowers: [3, flowers, { petals: [0xe0407a, 0xf08a2a, 0xc85ad8], grass: JUNGLE }], pebbles: [2, pebbles(0x827c6c)], rocks: [3, rocks(0x7f7a6a)],
      reeds: [3, reeds, { reed: JUNGLE }], lilies: [3, lilies, { petals: [0xf0a0c8, 0xf6eef0, 0xe070b0] }], shells: [2, shells], driftwood: [1, driftwood],
    },
    coat: { rocks: [0x4f7a26, 0.84], log: [0x4f7a26, 0.5], stump: [0x4f7a26, 0.75] },
  },
  snow: {
    opt: { grass: FROST },
    trees: {
      spruce: [4, spruce, { greens: [0x2f4a36, 0x3a5840, 0x28402f, 0x48684c] }],
      pine: [3, pine, { greens: [0x3f5c40, 0x4c6c4a, 0x345038, 0x5c7c56] }],
      birch: [3, (s, i) => bare(s, i, { bark: 0xd8d2c6, height: 1.55, thick: 0.085, grass: FROST })],
      oak: [3, (s, i) => bare(s, i, { bark: 0x5f4f40, height: 1.45, thick: 0.16, grass: FROST })],
      dead: [1, bare],
    },
    decor: {
      tuft: [3, tuft, { grass: FROST }], tallgrass: [2, tallGrass, { tall: FROST }], drybush: [3, dryBush, { twigs: 0x6d5a48 }],
      bush: [3, bush, { shrub: [0x3d5a3c, 0x4a6a46, 0x324c32, 0x5a7a54], grass: FROST }], log: [2, log], drift: [3, drift],
      pebbles: [2, pebbles(0x8d8f94)], rocks: [3, rocks(0x83868c)], reeds: [3, reeds, { reed: STRAW }], floe: [3, floe], driftwood: [1, driftwood],
    },
    coat: Object.fromEntries(['spruce', 'pine', 'birch', 'oak', 'dead'].map((t) => [t, [SNOW, 0.34]]).concat(
      ['rocks', 'pebbles', 'log', 'bush', 'drybush', 'driftwood', 'stump', 'gold', 'stone', 'berry'].map((t) => [t, [SNOW, t === 'gold' || t === 'stone' ? 0.72 : 0.5]]))),
  },
}
export const BIOMES = Object.keys(LANDS)

const TREE = { x0: -120, x1: 260, y0: -270, y1: 80 }
const TILE = { x0: -90, x1: 130, y0: -110, y1: 70 }

/** Všechny modely krajiny: [jméno snímku, model, výřez, dosah stínu]. Zdroje jsou v každé, ať na nich leží sníh. */
export function* landscape(biome) {
  const { opt, trees, decor, coat } = LANDS[biome]
  const coated = (kind, g) => (coat[kind] ? dust(g, ...coat[kind]) : g)
  let seed = 11
  for (const [kind, [n, make, own]] of Object.entries(trees))
    for (let i = 0; i < n; i++) yield [`tree_${kind}_${i}`, coated(kind, make((seed += 7), i, { ...opt, ...own })), TREE, 2.8]
  for (let i = 0; i < 2; i++) yield [`stump_${i}`, coated('stump', stump(3 + i, opt)), TILE, 0.8]
  for (let i = 0; i < 3; i++) {
    yield [`gold_${i}`, coated('gold', goldMine(5 + i)), TILE, 1]
    yield [`stone_${i}`, coated('stone', stoneMine(15 + i)), TILE, 1]
    yield [`berry_${i}`, coated('berry', berryBush(6 + i, opt)), TILE, 1]
  }
  for (const [kind, [n, make, own]] of Object.entries(decor))
    for (let i = 0; i < n; i++) yield [`${kind}_${i}`, coated(kind, make((seed += 7), i, { ...opt, ...own })), TILE, 0.8]
}

export { oak, stoneMine }
