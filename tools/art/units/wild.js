import * as THREE from 'three'
import { ball, box, cone, cylY, finish, joint, kit, PI, put, ring, sin, cos, sheet } from './rig.js'
import { rng } from '../studio.js'
import { wheel, wreck } from './machines.js'
import { SAN } from './san.js'
import { crop } from './unit.js'

// Postavy bez hráče. Barvu hráče na sobě nemají.

const [OAK, DARK, PALE, SEAM, IRON, ROPE] = [0x9a6c3c, 0x5f4226, 0xb98a52, 0x3a2716, 0x3f4347, 0xc7ab72]

/** Trup z klenutých prken: řezy [y, z, poloměr do stran, na výšku] jako u `loft`, mezi prkny je tmavá spára. */
function staves(parent, rings, n, seed) {
  const r = rng(seed)
  const wood = Array.from({ length: n }, () => r.pick([OAK, OAK, PALE, 0x8a5c30, 0xa67844]))
  const edge = (j) => ((Math.floor(j / 2) + (j % 2 ? 0.88 : 0)) / n) * PI * 2
  const at = (i, j) => {
    const [y, z, rx, ry] = rings[i]
    const [a, b] = [rings[Math.max(0, i - 1)], rings[Math.min(rings.length - 1, i + 1)]]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const q = -edge(j) // ven z trupu, jinak by na sebe prkna házela stín
    return [cos(q) * rx, y + (sin(q) * ry * (b[1] - a[1])) / l, z - (sin(q) * ry * (b[0] - a[0])) / l]
  }
  sheet(parent, rings.length - 1, n * 2, at, (i, j) => (j % 2 ? SEAM : wood[j / 2]), { amount: 0.1, seed }).part.open = false
}

/** Velký dřevěný kůň na vozíku: prkenné břicho s poklopem, hřeben místo hřívy, provaz na tažení. */
function trojanHorse() {
  const g = new THREE.Group()
  for (const s of [-1, 1]) for (const z of [-0.72, 0.72]) wheel(g, s * 0.56, z, 0.25, 0.2, { w: 0.1, color: DARK })
  // vozík
  kit(g, 11, (k) => {
    for (const s of [-1, 1]) k.beam(s * 0.4, 0.34, -1.05, s * 0.4, 0.34, 1.05, 0.12, DARK)
    for (const z of [-0.72, 0.72]) k.beam(-0.56, 0.27, z, 0.56, 0.27, z, 0.09, DARK)
    for (let i = 0; i < 13; i++) k.add('box', 0, 0.43, (i / 12 - 0.5) * 2.05, 1.02 + k.r.around(0.03), 0.05, 0.155, k.r.pick([OAK, 0x8a5c30, PALE]), { vary: 0.14 })
  })
  // nohy ze silných trámů, kopyta a příčky
  for (const s of [-1, 1])
    for (const [top, foot] of [[0.42, 0.62], [-0.46, -0.66]]) {
      const knee = (foot - top) / 2 + 0.03
      kit(joint(g, s * 0.3, 0.97, top), 20 + s + top * 10, (k) => {
        k.beam(s * -0.03, 0.48, 0, 0, -0.02, knee, 0.23, OAK)
        k.beam(0, 0.03, knee, s * 0.01, -0.47, foot - top, 0.17, 0x8a5c30)
        k.add('box', s * 0.01, -0.46, foot - top + 0.02, 0.23, 0.13, 0.27, DARK)
        k.add('box', 0, 0, knee, 0.22, 0.06, 0.22, IRON)
      })
    }
  // břicho
  const belly = joint(g, 0, 1.55, 0)
  staves(belly, [[0.05, -0.86, 0.02, 0.02], [0.05, -0.84, 0.26, 0.27], [0.03, -0.6, 0.42, 0.43], [0, -0.1, 0.46, 0.45], [0.02, 0.4, 0.44, 0.45], [0.09, 0.7, 0.3, 0.33], [0.11, 0.74, 0.02, 0.02]], 18, 31)
  for (const [z, r] of [[-0.6, 0.43], [-0.02, 0.465], [0.42, 0.445]]) put(belly, ring(r, 0.024, PI * 2, 28), IRON, 0, z < -0.1 ? 0.03 : 0.005, z).scale.z = 2
  // poklop na obou bocích, ze kterého se dá vylézt
  for (const s of [-1, 1]) {
    const hatch = joint(belly, s * 0.455, 0.01, 0.2)
    hatch.rotation.y = (s * PI) / 2
    put(hatch, box(0.34, 0.36, 0.05), SEAM)
    for (const x of [-0.1, 0, 0.1]) put(hatch, box(0.088, 0.31, 0.03), PALE, x, 0, 0.03)
    for (const y of [-0.1, 0.1]) put(hatch, box(0.3, 0.035, 0.02), IRON, 0, y, 0.05)
    put(hatch, ring(0.03, 0.01), IRON, 0.1, 0, 0.065)
  }
  // krk a hlava
  const neck = joint(g, 0, 1.95, 0.7)
  staves(neck, [[-0.4, -0.28, 0.29, 0.42], [-0.13, -0.07, 0.26, 0.37], [0.11, 0.1, 0.22, 0.3], [0.33, 0.23, 0.185, 0.23], [0.49, 0.3, 0.13, 0.12], [0.51, 0.31, 0.01, 0.01]], 12, 37)
  const head = joint(g, 0, 2.27, 0.98)
  head.scale.setScalar(1.18)
  staves(head, [[0.12, -0.14, 0.01, 0.01], [0.11, -0.12, 0.14, 0.16], [0.04, 0.06, 0.165, 0.2], [-0.09, 0.28, 0.135, 0.155], [-0.22, 0.5, 0.115, 0.125], [-0.27, 0.58, 0.09, 0.095], [-0.275, 0.59, 0.01, 0.01]], 10, 41)
  for (const s of [-1, 1]) {
    put(head, cone(0.06, 0.26, 6), OAK, s * 0.1, 0.32, -0.06, -0.15, 0, -s * 0.18)
    put(head, ball(0.05, 0.5, 1, 1), 0xf0e4c4, s * 0.15, 0.07, 0.1)
    put(head, ball(0.028, 0.6, 1, 1), 0x17110c, s * 0.172, 0.07, 0.11)
    put(head, ball(0.022), 0x17110c, s * 0.08, -0.2, 0.53)
    // uzda
    put(head, box(0.02, 0.035, 0.44), ROPE, s * 0.15, -0.04, 0.22, 0.52, s * 0.1, 0)
  }
  put(head, ring(0.15, 0.02), ROPE, 0, -0.12, 0.33, 0.5, 0, 0).scale.y = 1.12
  // hříva z prken na hřebenu krku
  for (let i = 0; i < 9; i++) {
    const u = i / 8
    put(neck, box(0.075, 0.3, 0.14), i % 2 ? 0xa8442c : 0xd9c08a, 0, 0.02 + u * 0.63, -0.43 + u * 0.52 - sin(u * PI) * 0.05, -0.75 + u * 0.5, 0, 0)
  }
  // ocas ze svazku provazů
  const tail = joint(g, 0, 1.75, -0.84)
  for (let i = 0; i < 7; i++) put(tail, cylY(0.034, 0.02, 0.85, 6), i % 2 ? ROPE : 0xa98c56, (i - 3) * 0.032, -0.38, -0.12 - (i % 3) * 0.03, 0.22, 0, (i - 3) * 0.05)
  put(tail, ball(0.09), DARK)
  // provaz, za který ho sem dotáhli
  kit(g, 51, (k) => {
    const at = (u) => [sin(u * 7) * 0.16 * u, u < 0.25 ? 0.34 - u * 1.3 : 0.025, 1.08 + u * 0.75]
    for (let i = 0; i < 14; i++) k.beam(...at(i / 14), ...at((i + 1) / 14), 0.035, ROPE)
  })
  return g
}

export const WILD = {
  san: SAN,
  trojanHorse: {
    anims: { idle: { frames: 1, time: 1 }, die: { frames: 5, time: 0.7, once: true } },
    box: crop(200, 330, 280, 150),
    reach: 3,
    faces: [7], // nikam nechodí a stojí pořád stejně, viz HORSE.face
    build(_team, anim, t, dir) {
      const g = trojanHorse()
      if (anim === 'die') wreck(g, t, 9)
      return finish(g, dir, 1.18)
    },
  },
}
