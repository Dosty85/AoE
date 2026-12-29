import * as THREE from 'three'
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

/** Místa: jméno z dat → podoby, výřez a stavba modelu. */
export const PLACES = {
  lair: {
    anims: { idle: { frames: 1, time: 1 }, empty: { frames: 1, time: 1 } }, // empty = zlato je pryč
    box: crop(260, 420, 270, 130),
    reach: 4,
    faces: [0],
    build: (_team, anim, _t, dir) => finish(cave(anim !== 'empty'), dir, 1 / H),
  },
}
