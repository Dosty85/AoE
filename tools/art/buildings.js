import { Kit } from './kit.js'

const HP = Math.PI / 2

/** Stěna na straně kvádru: 'front' = +z (vlevo dole na obrazovce), 'right' = +x (vpravo dole). */
const side = (k, name, w, d, fn) =>
  name === 'front' ? k.at(0, 0, d / 2, 0, fn) : name === 'right' ? k.at(w / 2, 0, 0, HP, fn) : name === 'back' ? k.at(0, 0, -d / 2, Math.PI, fn) : k.at(-w / 2, 0, 0, -HP, fn)

export function house(team) {
  const k = new Kit(11)
  const [w, d, h] = [0.74, 0.56, 0.4]
  k.yard(1.06, 1.06)
  k.at(-0.04, 0, -0.08, 0, () => {
    for (const s of ['front', 'right', 'back', 'left']) {
      const len = s === 'front' || s === 'back' ? w : d
      side(k, s, w, d, () => {
        k.stoneWall(len + 0.03, 0.1, { course: 0.05 })
        k.at(0, 0.1, 0, 0, () => k.timberWall(len, h - 0.1, { bays: s === 'front' ? 4 : 3 }))
      })
    }
    side(k, 'front', w, d, () => {
      k.at(-0.13, 0.01, 0.02, 0, () => k.door(0.13, 0.25))
      k.at(0.19, 0.24, 0.015, 0, () => k.window(0.09, 0.1))
      k.add('stone', -0.13, 0.012, 0.09, 0.2, 0.03, 0.1, 0x9a9282)
    })
    side(k, 'right', w, d, () => {
      k.at(0, 0.24, 0.015, 0, () => k.window(0.09, 0.1))
      k.at(0, h, 0, 0, () => k.gableEnd(d, 0.4))
    })
    side(k, 'left', w, d, () => k.at(0, h, 0, 0, () => k.gableEnd(d, 0.4)))
    k.at(0, h - 0.035, 0, 0, () => k.gable(w + 0.17, d + 0.16, 0.5, { kind: 'thatch' }))
    // komín
    k.at(-0.2, 0.42, -0.1, 0, () => {
      for (const a of [0, HP]) k.at(0, 0, 0, a, () => k.at(0, 0, 0.065, 0, () => k.stoneWall(0.13, 0.58, { course: 0.045 })))
      k.add('stone', 0, 0.59, 0, 0.17, 0.035, 0.17, 0x8d8370)
      k.add('box', 0, 0.605, 0, 0.08, 0.02, 0.08, 0x1a1614, { vary: 0 })
    })
    // vlajka v barvě hráče nad štítem
    k.flag(w / 2 + 0.05, 0.62, 0, 0.42, team, 0.24)
  })
  k.logs(0.4, 0.1, 0, 3, 0.26, 0.06)
  k.barrel(-0.42, 0.33, 0.1)
  k.sack(0.12, 0.37, 0.085)
  k.sack(0.2, 0.41, 0.075, 0xa58c5e)
  return k.build()
}

/** Čtyři zdi se zadaným vzhledem, `fn(strana, délka)` přidá dveře a okna. */
function walls(k, w, d, h, style, fn = () => {}) {
  for (const s of ['front', 'right', 'back', 'left']) {
    const len = s === 'front' || s === 'back' ? w : d
    side(k, s, w, d, () => {
      style(len, s)
      fn(s, len)
    })
  }
}

const cornerStones = (k, w, d, h) => {
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1]])
    for (let y = 0, i = 0; y < h - 0.02; y += 0.1, i++)
      k.add('stone', sx * (w / 2 - 0.02), y + 0.05, sz * (d / 2 - 0.02), i % 2 ? 0.15 : 0.1, 0.097, i % 2 ? 0.1 : 0.15, 0xb8ad97, { vary: 0.12 })
}

/** Cimbuří podél obvodu. */
function battlements(k, w, d, y) {
  for (const s of ['front', 'right', 'back', 'left']) {
    const len = s === 'front' || s === 'back' ? w : d
    side(k, s, w, d, () => {
      k.add('box', 0, y + 0.02, 0.01, len + 0.06, 0.05, 0.08, 0x9c907a, { vary: 0.03 })
      const n = Math.round(len / 0.17)
      for (let i = 0; i < n; i++)
        for (const j of [0, 1]) k.add('stone', ((i + 0.5) / n - 0.5) * len, y + 0.075 + j * 0.06, -0.005, 0.095, 0.06, 0.08, 0xaea28c, { vary: 0.16 })
    })
  }
}

function weaponRack(k, x, z, rot) {
  k.at(x, 0, z, rot, () => {
    for (const s of [-1, 1]) k.beam(s * 0.17, 0, 0, s * 0.17, 0.25, 0, 0.025, 0x5b3d24)
    for (const y of [0.09, 0.22]) k.beam(-0.2, y, 0, 0.2, y, 0, 0.02, 0x6d4a2c)
    for (let i = 0; i < 5; i++) {
      const px = -0.14 + i * 0.07
      k.beam(px, 0, 0.05, px, 0.36, -0.01, 0.012, 0x8a6a42)
      k.add('cone', px, 0.39, -0.014, 0.026, 0.075, 0.012, 0xc9ced4, { vary: 0.05 })
    }
  })
}

function dummy(k, x, z, rot) {
  k.at(x, 0, z, rot, () => {
    k.beam(0, 0, 0, 0, 0.36, 0, 0.03, 0x5b3d24)
    k.beam(-0.14, 0.27, 0, 0.14, 0.27, 0, 0.026, 0x5b3d24)
    k.add('cyl', 0, 0.22, 0, 0.12, 0.17, 0.1, 0xc3a25a, { vary: 0.05 })
    k.add('ball', 0, 0.37, 0, 0.095, 0.1, 0.095, 0xb08e49)
    for (const y of [0.17, 0.27]) k.add('cyl', 0, y, 0, 0.127, 0.012, 0.107, 0x5f4526)
    k.add('cyl', 0, 0.225, 0.055, 0.07, 0.01, 0.07, 0xb3392c, { rot: [HP, 0, 0], vary: 0 })
  })
}

const shield = (k, x, y, team) => {
  k.add('cyl', x, y, 0.03, 0.15, 0.022, 0.15, 0x6b6763, { rot: [HP, 0, 0], vary: 0.03 })
  k.add('cyl', x, y, 0.036, 0.13, 0.022, 0.13, team, { rot: [HP, 0, 0], vary: 0, hue: 0 })
  k.add('ball', x, y, 0.05, 0.045, 0.045, 0.035, 0xd0b060)
}

function palisade(k, ax, az, bx, bz) {
  const len = Math.hypot(bx - ax, bz - az)
  const n = Math.round(len / 0.062)
  for (let i = 0; i <= n; i++) {
    const [x, z] = [ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]
    const h = 0.33 + k.r(0.04)
    k.add('cyl', x, h / 2, z, 0.06, h, 0.06, 0x73502f, { vary: 0.16 })
    k.add('cone', x, h + 0.03, z, 0.06, 0.065, 0.06, 0xa87f4f, { vary: 0.12 })
  }
  k.beam(ax, 0.2, az, bx, 0.2, bz, 0.03, 0x5b3d24)
}

/** Kasárna 3×3: zděná budova v rohu, věž a cvičný dvůr vpředu. */
export function barracks(team) {
  const k = new Kit(23)
  k.yard(2.95, 2.95)
  // hlavní křídlo podél zadní strany
  k.at(0.2, 0, -0.72, 0, () => {
    const [w, d, h] = [1.95, 0.95, 0.62]
    walls(k, w, d, h, (len) => {
      k.stoneWall(len, 0.36, { course: 0.072 })
      k.at(0, 0.36, 0, 0, () => k.timberWall(len, h - 0.36, { bays: Math.round(len / 0.3) }))
    }, (s) => {
      if (s === 'front') {
        k.at(-0.25, 0, 0.02, 0, () => k.door(0.26, 0.36, 0x54361e))
        for (const x of [-0.72, 0.25, 0.72]) k.at(x, 0.49, 0.015, 0, () => k.window(0.1, 0.12))
        shield(k, 0.05, 0.27, team)
        shield(k, 0.48, 0.27, team)
      }
      if (s === 'right') {
        k.at(0, 0.49, 0.015, 0, () => k.window(0.1, 0.12))
        k.at(0, h, 0, 0, () => k.gableEnd(d, 0.52))
        k.at(0, h - 0.06, 0.02, 0, () => k.banner(0.17, 0.34, team))
      }
      if (s === 'left') k.at(0, h, 0, 0, () => k.gableEnd(d, 0.52))
    })
    k.at(0, h - 0.03, 0, 0, () => k.gable(w + 0.18, d + 0.2, 0.62, { color: 0x94492e }))
  })
  // věž
  k.at(-0.98, 0, -0.72, 0, () => {
    const [w, h] = [0.74, 1.25]
    walls(k, w, w, h, (len) => k.stoneWall(len, h, { course: 0.08, color: 0xada18b }), (s) => {
      if (s === 'front' || s === 'right') {
        k.at(0, 0.98, 0.012, 0, () => k.window(0.07, 0.16, false))
        if (s === 'front') k.at(0, 0.4, 0.012, 0, () => k.banner(0.2, 0.42, team))
      }
    })
    cornerStones(k, w, w, h)
    k.add('box', 0, h - 0.01, 0, w, 0.04, w, 0x7a6c56)
    battlements(k, w + 0.05, w + 0.05, h)
    k.flag(0, h, 0, 0.62, team, 0.42)
  })
  // ohrada dvora
  palisade(k, -1.3, -0.25, -1.3, 1.3)
  palisade(k, -1.3, 1.3, -0.35, 1.3)
  palisade(k, 0.4, 1.3, 1.3, 1.3)
  palisade(k, 1.3, 1.3, 1.3, -0.15)
  for (const x of [-0.33, 0.38]) {
    k.beam(x, 0, 1.3, x, 0.56, 1.3, 0.07, 0x5b3d24)
    k.add('ball', x, 0.58, 1.3, 0.08, 0.08, 0.08, team, { vary: 0, hue: 0 })
  }
  weaponRack(k, 0.85, 0.02, 0)
  dummy(k, -0.75, 0.45, 0.7)
  dummy(k, -0.72, 0.95, 0.8)
  dummy(k, 0.85, 0.75, 0.6)
  k.barrel(-1.1, 0.02, 0.12)
  k.barrel(-0.95, 0.06, 0.12)
  k.crate(1.08, 0.25, 0.14)
  k.logs(0.12, 0.42, 0.9, 2, 0.3, 0.07)
  return k.build()
}

/** Town Center 3×3: radnice s věží a otevřenými přístřešky na tři strany. */
export function townCenter(team) {
  const k = new Kit(37)
  k.yard(3.0, 3.0)
  // dlažba pod přístřešky
  for (let i = 0; i < 520; i++) {
    const [x, z] = [k.r.around(1.32), k.r.around(1.32)]
    k.add('stone', x, 0.008, z, k.r(0.07, 0.15), 0.03, k.r(0.07, 0.13), 0xa2977f, { rot: [0, k.r(3), 0], vary: 0.14 })
  }
  // hlavní sál
  k.at(-0.28, 0, -0.28, 0, () => {
    const [w, d, h] = [1.55, 1.3, 1.0]
    walls(k, w, d, h, (len) => {
      k.stoneWall(len, 0.55, { course: 0.08 })
      k.at(0, 0.55, 0, 0, () => k.timberWall(len, h - 0.55, { bays: Math.round(len / 0.26) }))
    }, (s) => {
      if (s === 'front') {
        k.at(0, 0, 0.02, 0, () => k.door(0.34, 0.48, 0x5a3a20))
        for (const x of [-0.5, 0.5]) k.at(x, 0.8, 0.015, 0, () => k.window(0.12, 0.17))
      }
      if (s === 'right') {
        for (const x of [-0.3, 0.3]) k.at(x, 0.8, 0.015, 0, () => k.window(0.12, 0.17))
        k.at(0, h, 0, 0, () => {
          k.gableEnd(d, 0.78)
          k.at(0, 0.12, 0.03, 0, () => k.banner(0.24, 0.4, team))
        })
      }
      if (s === 'left') k.at(0, h, 0, 0, () => k.gableEnd(d, 0.78))
    })
    cornerStones(k, w, d, 0.55)
    k.at(0, h - 0.03, 0, 0, () => k.gable(w + 0.2, d + 0.22, 0.9, { color: 0x9a4a2c }))
    // zvonice na hřebeni
    k.at(-0.42, h + 0.62, 0, 0, () => {
      const t = 0.4
      walls(k, t, t, 0.42, (len) => k.timberWall(len, 0.42, { bays: 1, brace: false }))
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) k.beam(sx * 0.17, 0.42, sz * 0.17, sx * 0.17, 0.68, sz * 0.17, 0.045, 0x5b3d24)
      k.add('cone', 0, 0.55, 0, 0.17, 0.17, 0.17, 0xc79a3c, { vary: 0 })
      k.at(0, 0.67, 0, 0, () => k.hip(t + 0.16, t + 0.16, 0.44, { color: 0x9a4a2c }))
      k.flag(0, 1.08, 0, 0.42, team, 0.42)
    })
  })
  // přístřešky: vpředu a vpravo
  const shed = (x, z, rot, w, run) =>
    k.at(x, 0, z, rot, () => {
      const [hi, lo] = [0.78, 0.46]
      for (let i = 0; i <= Math.round(w / 0.5); i++) {
        const px = -w / 2 + 0.05 + (i * (w - 0.1)) / Math.round(w / 0.5)
        k.beam(px, 0, run - 0.06, px, lo, run - 0.06, 0.06, 0x6b4829)
        k.beam(px, lo, run - 0.06, px, hi - 0.02, 0, 0.04, 0x5b3d24)
        for (const s of [-1, 1]) k.beam(px, lo - 0.14, run - 0.06, px + s * 0.12, lo, run - 0.06, 0.028, 0x5b3d24)
        k.add('stone', px, 0.03, run - 0.06, 0.11, 0.06, 0.11, 0x9a9282)
      }
      k.beam(-w / 2, lo, run - 0.06, w / 2, lo, run - 0.06, 0.05, 0x6b4829)
      k.at(0, lo + 0.03, run + 0.05, 0, () => k.slope(w + 0.12, run + 0.05, hi - lo, { color: 0xa05232 }))
    })
  shed(-0.28, 0.37, 0, 1.75, 0.82)
  shed(0.5, -0.28, HP, 1.5, 0.78)
  // tržiště pod přístřešky a kolem
  k.crate(0.95, 0.95, 0.2, 0.2)
  k.crate(1.17, 0.85, 0.16, 0.6)
  k.crate(0.98, 0.94, 0.15, 0.9)
  k.barrel(1.2, 1.12, 0.14)
  k.barrel(1.03, 1.22, 0.14)
  for (const [x, z, c] of [[0.72, 1.1, 0xb59f74], [0.6, 1.2, 0xa58c5e], [0.75, 1.26, 0xc2ad82]]) k.sack(x, z, 0.12, c)
  k.logs(-1.24, -0.62, 0, 4, 0.5, 0.085)
  k.logs(-0.85, 1.3, HP, 3, 0.45, 0.075)
  k.barrel(-1.25, 0.85, 0.13)
  k.barrel(-1.1, 0.98, 0.13)
  k.flag(1.3, 0, 1.32, 0.95, team, 0.42)
  k.flag(-1.35, 0, 1.32, 0.95, team, 0.42)
  return k.build()
}

/** Staveniště: založené zdivo, lešení a materiál. */
export function site(size) {
  const k = new Kit(5 + size)
  const w = size === 1 ? 0.76 : 2.2
  k.yard(size === 1 ? 1.05 : 2.95, size === 1 ? 1.05 : 2.95)
  walls(k, w, w, 0.1, (len) => k.stoneWall(len, size === 1 ? 0.07 : 0.14, { course: 0.07 }))
  const hh = size === 1 ? 0.5 : 0.85
  const n = size === 1 ? 2 : 4
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      if (i % n && j % n) continue
      const [x, z] = [(i / n - 0.5) * w, (j / n - 0.5) * w]
      k.beam(x, 0, z, x + k.r.around(0.02), hh * k.r(0.75, 1.1), z + k.r.around(0.02), 0.045, 0x8a6236)
    }
  for (const s of ['front', 'right', 'back', 'left'])
    side(k, s, w, w, () => {
      k.beam(-w / 2, hh * 0.62, 0.02, w / 2, hh * 0.62, 0.02, 0.035, 0xa67a46)
      k.beam(-w / 2, 0.08, 0.03, -w / 2 + w / n, hh * 0.62, 0.03, 0.025, 0xa67a46)
    })
  k.logs(size === 1 ? 0.0 : 0.3, size === 1 ? 0.05 : 0.2, 0.5, 3, size === 1 ? 0.35 : 0.8, 0.075)
  for (let i = 0; i < (size === 1 ? 10 : 46); i++) k.add('stone', k.r.around(w * 0.3) - w * 0.12, 0.04 + k.r(0.05), k.r.around(w * 0.22) - w * 0.2, 0.09, 0.07, 0.08, 0xa89c86, { rot: [0, k.r(3), 0], vary: 0.18 })
  return k.build()
}

/** Trosky po zničené budově. */
export function rubble(size) {
  const k = new Kit(50 + size)
  const { r } = k
  const w = size === 1 ? 0.8 : 2.4
  k.yard(w * 1.2, w * 1.2)
  for (let i = 0; i < w * w * 150; i++) {
    const [x, z] = [r.around(w / 2), r.around(w / 2)]
    const heap = Math.max(0, 1 - Math.hypot(x, z) / (w * 0.6)) * 0.16 * Math.sqrt(size)
    const s = r(0.05, 0.12)
    k.add('stone', x, r(heap) + 0.02, z, s, s * 0.7, s, r.pick([0x8f8472, 0x7d7362, 0x5a5046, 0x9a5236]), { rot: [r(3), r(3), r(3)], vary: 0.18 })
  }
  for (let i = 0; i < w * 14; i++) {
    const [x, z, a] = [r.around(w * 0.4), r.around(w * 0.4), r(6.28)]
    k.beam(x, 0.03, z, x + Math.cos(a) * 0.32, r(0.03, 0.3), z + Math.sin(a) * 0.32, 0.045, 0x2e2119, { vary: 0.12 })
  }
  return k.build()
}

// ---- předměty na ikony ----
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
