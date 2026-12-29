import * as THREE from 'three'
import { ALTAR } from './altars.js'
import { ball, box, cone, cos, cylY, finish, H, joint, kit, PI, put, sin } from './units/rig.js'
import { crop } from './units/unit.js'

// Legendární místa. Fotí se jako jednotky, ať se stahují, až když je někdo uvidí. Rozměry jsou v dlaždicích, +z míří ke kameře.

const [ROCK, GREY, PALE, SHADE, MOSS] = [0x7d766a, 0x8d877b, 0xa19a8c, 0x5f594f, 0x6f7a3a]
const GOLD = [0xf4bd2c, 0xffd34d, 0xe09a12, 0xffe27a]

/** Balvan se sraženými hranami. */
const rock = (k, x, y, z, s, color) => k.add('stone', x, y, z, s * k.r(0.95, 1.25), s * k.r(0.8, 1.05), s * k.r(0.85, 1.1), color, { rot: [k.r.around(0.35), k.r(3), k.r.around(0.35)], vary: 0.1 })

/** Skála s tlamou jeskyně. Vpředu je volno, tam leží saň. */
function cave(gold) {
  const g = joint(new THREE.Group())
  // tma uvnitř
  put(g, ball(1, 1, 1, 0.3), 0x17100d, 0, 0.05, -1.12, 0.12, 0, 0).scale.set(1.12, 1.3, 1)
  kit(g, 7, (k) => {
    const { r } = k
    const stone = () => r.pick([ROCK, GREY, GREY, PALE, SHADE])
    // oblouk kolem vchodu a za ním větší a větší kopec
    for (const [radius, high, z, size, n] of [[1.22, 1.38, -0.92, 0.42, 11], [1.5, 1.72, -1.2, 0.62, 10], [1.3, 1.55, -1.75, 0.8, 8], [0.7, 1.2, -2.05, 0.9, 5]])
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1)) * PI
        rock(k, cos(a) * radius + r.around(0.05), sin(a) * high + 0.12, z + r.around(0.08), size, stone())
      }
    // mech na hřebeni a trsy pod ním
    for (let i = 0; i < 60; i++) {
      const a = r(0.12, 0.88) * PI
      const size = r(0.12, 0.34)
      k.add('ball', cos(a) * 1.72, sin(a) * 2.05 + 0.1, -1.2 - r(0.6), size * 1.2, 0.1, size, r.pick([MOSS, 0x5f6b30, 0x7d8746]), { rot: [0.35, r(3), -cos(a) * 0.9], vary: 0.1 })
    }
    // balvany po stranách a suť
    for (const s of [-1, 1]) for (const [x, z, size] of [[1.75, -0.75, 0.6], [2.0, -0.35, 0.42], [1.7, -0.2, 0.26], [2.1, -0.95, 0.5]]) rock(k, s * x, size * 0.3, z, size, stone())
    for (let i = 0; i < 40; i++) {
      const s = r(0.05, 0.13)
      k.add('stone', r.around(1.95), s * 0.3, r(-0.85, 0.9), s * 1.2, s * 0.8, s, stone(), { rot: [0, r(3), 0], vary: 0.14 })
    }
    if (!gold) return
    // zlato, na kterém spí
    for (let i = 0; i < 620; i++) {
      const a = r(PI * 2)
      const q = Math.sqrt(r())
      k.add('cyl', cos(a) * q * 1.75, 0.02 + (1 - q) * r(0.34), sin(a) * q * 0.95 + 0.12, 0.13, 0.026, 0.13, r.pick(GOLD), { rot: [r.around(0.6), r(6), r.around(0.6)], vary: 0.1 })
    }
    for (const [x, z, c] of [[-1.15, 0.72, 0xc8301a], [0.95, 0.86, 0x2f6fd0], [1.35, 0.45, 0x2f9a4c]]) k.add('ball', x, 0.1, z, 0.1, 0.1, 0.1, c)
  })
  // krápníky ve vchodu
  for (const [x, l] of [[-0.62, 0.34], [-0.3, 0.5], [0.12, 0.3], [0.42, 0.46], [0.72, 0.26]]) put(g, cone(0.075, l, 6), SHADE, x, 1.3 - Math.abs(x) * 0.42 - l / 2, -0.8, PI, 0, 0)
  // kosti těch, kdo sem přišli dřív
  const skull = joint(g, -1.55, 0.1, 0.55)
  skull.rotation.y = 0.5
  put(skull, ball(0.1, 1, 0.95, 1.15), 0xe9e0c8)
  put(skull, box(0.1, 0.06, 0.08), 0xe0d6bb, 0, -0.06, 0.09)
  for (const s of [-1, 1]) put(skull, ball(0.028), 0x1c1510, s * 0.04, 0.01, 0.1)
  for (const [x, z, a] of [[-1.35, 0.8, 0.4], [-1.7, 0.85, -0.7], [1.6, 0.75, 1.1]]) {
    put(g, cylY(0.024, 0.024, 0.34, 6), 0xe9e0c8, x, 0.03, z, PI / 2, 0, a)
    for (const e of [-1, 1]) put(g, ball(0.042), 0xe9e0c8, x - sin(a) * -0.17 * e, 0.035, z + cos(a) * 0.17 * e)
  }
  return g.parent
}

const [STEEL, SHINE, EDGE] = [0xb9c9d6, 0xf2fbff, 0x8fa3b3]
const TURF = [0x6c8a35, 0x7e9a40, 0x5a7a2c]

/** Skála s mečem Excalibur. Bez něj v ní zůstane jen štěrbina. */
function stone(sword) {
  const g = joint(new THREE.Group())
  kit(g, 11, (k) => {
    const { r } = k
    // plochý vršek, ze kterého meč trčí, a pod ním širší stupeň
    k.add('stone', 0, 0.12, 0, 1.25, 0.42, 0.95, GREY, { rot: [0.05, 0.4, 0], vary: 0.1 })
    k.add('stone', 0.02, 0.34, 0, 0.8, 0.42, 0.62, PALE, { rot: [0, 1.1, 0.04], vary: 0.08 })
    for (const [x, z, s] of [[-0.62, 0.1, 0.34], [0.6, 0.18, 0.3], [-0.36, 0.42, 0.24], [0.34, 0.46, 0.2], [0.05, -0.5, 0.36], [0.72, -0.2, 0.22]]) rock(k, x, s * 0.25, z, s, r.pick([ROCK, GREY, SHADE]))
    for (let i = 0; i < 26; i++) {
      const a = r(PI * 2)
      k.add('ball', cos(a) * 0.53, 0.33, sin(a) * 0.4, r(0.05, 0.12), 0.035, r(0.05, 0.1), r.pick([MOSS, 0x5f6b30, 0x7d8746]), { vary: 0.1 })
    }
    for (let i = 0; i < 9; i++) {
      const a = r(PI * 2)
      k.tuft(cos(a) * r(0.7, 0.86), sin(a) * r(0.56, 0.7), 0.09, 9, TURF)
    }
  })
  put(g, box(0.24, 0.02, 0.07), 0x1c1712, 0, 0.55, 0.02)
  if (!sword) return g.parent
  const s = joint(g, 0, 0.5, 0.02)
  s.rotation.z = -0.1
  // čepel s žlábkem, široká, ať je vidět i z dálky
  put(s, box(0.13, 0.56, 0.035), STEEL, 0, 0.28)
  put(s, box(0.035, 0.52, 0.045), SHINE, 0, 0.28)
  put(s, box(0.02, 0.56, 0.03), EDGE, 0.07, 0.28)
  put(s, box(0.44, 0.07, 0.09), GOLD[1], 0, 0.59)
  for (const x of [-1, 1]) put(s, ball(0.055), GOLD[0], x * 0.23, 0.59)
  put(s, cylY(0.036, 0.036, 0.22, 8), 0x27408b, 0, 0.73)
  for (const y of [0.68, 0.74, 0.8]) put(s, cylY(0.041, 0.041, 0.018, 8), GOLD[0], 0, y)
  put(s, ball(0.068), GOLD[3], 0, 0.88)
  put(s, ball(0.034), 0xd2322a, 0, 0.88, 0.05)
  return g.parent
}

/** Stonehenge: podkova trojkamenů otevřená dopředu, ať je uvnitř vidět na lidi, a vpředu jen nízké kameny. */
function henge() {
  const g = joint(new THREE.Group())
  kit(g, 23, (k) => {
    const { r } = k
    const slab = (x, y, z, w, h, d, turn, color, tilt = 0) => k.add('stone', x, y, z, w, h, d, color, { rot: [tilt, turn, r.around(0.03)], vary: 0.1 })
    const SARSEN = [GREY, PALE, 0x969184, 0x867f72]
    const R = 1.2
    const at = (deg, q = R) => [sin((deg * PI) / 180) * q, -cos((deg * PI) / 180) * q]
    // trojkameny: dva stojany a překlad, uprostřed nejvyšší
    for (const [mid, high] of [[-86, 0.84], [-43, 0.96], [0, 1.1], [43, 0.96], [86, 0.84]]) {
      const turn = (-mid * PI) / 180
      for (const d of [-12, 12]) {
        const [x, z] = at(mid + d)
        slab(x, high / 2, z, 0.3, high * 1.12, 0.24, turn, r.pick(SARSEN))
      }
      const [x, z] = at(mid)
      slab(x, high + 0.09, z, 0.8, 0.22, 0.32, turn, PALE)
      k.add('ball', x + r.around(0.2), high + 0.2, z, 0.16, 0.04, 0.12, r.pick([MOSS, 0x7d8746]), { vary: 0.1 })
    }
    // vpředu: pařez kamene, nakloněný a dva spadlé
    for (const [deg, w, h, tilt] of [[128, 0.3, 0.42, 0.12], [-130, 0.28, 0.5, -0.1], [160, 0.3, 0.24, 0]]) {
      const [x, z] = at(deg)
      slab(x, h / 2, z, w, h * 1.1, 0.22, (-deg * PI) / 180, r.pick(SARSEN), tilt)
    }
    slab(...[-0.42, 0.08, 1.12], 0.72, 0.18, 0.28, 0.3, GREY)
    slab(...[1.36, 0.07, 0.72], 0.5, 0.16, 0.24, -0.9, ROCK)
    // oltářní kámen uprostřed leží naplocho
    slab(0, 0.04, -0.28, 0.62, 0.12, 0.28, 0.12, SHADE)
    for (let i = 0; i < 40; i++) {
      const [x, z] = at(r(360), R + r.around(0.24))
      if (i % 2) k.add('ball', x, 0.02, z, r(0.05, 0.11), 0.03, r(0.05, 0.1), r.pick([MOSS, 0x5f6b30]), { vary: 0.1 })
      else k.tuft(x, z, 0.08, 8, TURF)
    }
  })
  return g.parent
}

/** Místa: jméno z dat → podoby, výřez a stavba modelu. */
export const PLACES = {
  altar: ALTAR,
  lair: {
    anims: { idle: { frames: 1, time: 1 }, empty: { frames: 1, time: 1 } }, // empty = zlato je pryč
    box: crop(260, 420, 270, 130),
    reach: 4,
    faces: [0],
    build: (_team, anim, _t, dir) => finish(cave(anim !== 'empty'), dir, 1 / H),
  },
  sword: {
    anims: { idle: { frames: 1, time: 1 }, empty: { frames: 1, time: 1 } }, // empty = meč má hrdina
    box: crop(85, 115, 125, 65),
    reach: 1.5,
    faces: [0],
    build: (_team, anim, _t, dir) => finish(stone(anim !== 'empty'), dir, 1 / H),
  },
  henge: {
    anims: { idle: { frames: 1, time: 1 } },
    box: crop(165, 235, 190, 110),
    reach: 2.5,
    faces: [0],
    build: (_team, _anim, _t, dir) => finish(henge(), dir, 1 / H),
  },
}
