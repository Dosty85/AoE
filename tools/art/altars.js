import * as THREE from 'three'
import { ball, box, cone, cos, cylY, finish, H, joint, kit, limb, PI, plate, put, ringY, sin } from './units/rig.js'
import { crop } from './units/unit.js'

// Obětiště: jedno místo, čtyři bohové. Každý má svůj materiál a barvu, ať se pozná i z dálky. Rozměry v dlaždicích, +z míří ke kameře.

const GOLD = [0xf4bd2c, 0xffd34d, 0xffe27a]
const TURF = [0x6c8a35, 0x7e9a40, 0x5a7a2c]

/** Oheň: jazyky od tmavých po světlé a pod nimi žhavé uhlíky. */
function fire(g, x, y, z, s) {
  const f = joint(g, x, y, z)
  for (const [dx, dz, h, r, c, tilt] of [[0, -0.05, 0.62, 0.2, 0xe4481a, 0.05], [-0.14, 0, 0.42, 0.14, 0xea5a1c, 0.22], [0.15, 0.02, 0.46, 0.14, 0xe4481a, -0.2], [0.02, 0.07, 0.46, 0.14, 0xffa21f, -0.04], [-0.08, 0.1, 0.3, 0.1, 0xffc23a, 0.12], [0.09, 0.11, 0.28, 0.09, 0xffc23a, -0.12], [0.01, 0.14, 0.24, 0.07, 0xfff0a0, 0]])
    put(f, cone(r * s, h * s, 7), c, dx * s, (h * s) / 2, dz * s, 0, 0, tilt)
}

/** Perun: dřevěný idol s vousatou tváří, před ním oheň v kruhu z kamenů a dva menší kůly po stranách. */
function perun() {
  const g = joint(new THREE.Group())
  const [WOOD, DARK, LIGHT, SILVER] = [0x7a4a24, 0x4a2a14, 0x9c6636, 0xe4e6ea]
  kit(g, 31, (k) => {
    const { r } = k
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * PI * 2
      const s = r(0.15, 0.21)
      k.add('stone', cos(a) * 0.42, s * 0.35, sin(a) * 0.34 + 0.62, s, s * 0.8, s, r.pick([0x8d877b, 0x7d766a, 0xa19a8c]), { rot: [0, r(3), 0], vary: 0.1 })
    }
    for (const a of [0.2, 1.3, 2.3]) k.add('cyl', 0, 0.08, 0.62, 0.09, 0.56, 0.09, r.pick([DARK, 0x5a351a]), { rot: [PI / 2, a, 0], vary: 0.1 })
    k.add('stone', 0, 0.05, -0.35, 1.0, 0.2, 0.8, 0x7d766a, { rot: [0, 0.3, 0] })
    for (let i = 0; i < 16; i++) {
      const a = r(PI * 2)
      k.tuft(cos(a) * r(0.95, 1.15), sin(a) * r(0.75, 0.95) - 0.05, 0.09, 8, TURF)
    }
  })
  fire(g, 0, 0.06, 0.62, 0.95)
  const post = (x, z, s, main) => {
    const p = joint(g, x, 0, z)
    p.scale.setScalar(s)
    put(p, box(0.44, 1.0, 0.4), WOOD, 0, 0.5)
    for (const y of [0.24, 0.62]) put(p, box(0.49, 0.07, 0.45), main ? 0xc8301a : DARK, 0, y)
    for (const s of [-1, 0, 1]) put(p, box(0.06, 0.24, 0.42), LIGHT, s * 0.14, 0.43, 0.012)
    // hlava: širší než tělo, vous a knír stříbrné, čelo pod kloboukem
    put(p, box(0.5, 0.56, 0.46), LIGHT, 0, 1.24)
    put(p, box(0.42, 0.07, 0.1), DARK, 0, 1.4, 0.22)
    for (const s of [-1, 1]) {
      put(p, box(0.11, 0.08, 0.05), 0x1c1510, s * 0.12, 1.32, 0.23)
      put(p, box(0.23, 0.08, 0.1), main ? SILVER : DARK, s * 0.11, 1.16, 0.25, 0, 0, s * -0.32)
    }
    put(p, box(0.09, 0.2, 0.12), WOOD, 0, 1.27, 0.26)
    put(p, plate(0.1, -0.2, 0.16, 0.2, 0.16, 0.13, -0.16, 0, -0.32, -0.13, -0.16), main ? SILVER : DARK, 0, 1.0, 0.25)
    // nízká čapka s lemem
    put(p, cylY(0.35, 0.35, 0.1, 12), main ? GOLD[0] : WOOD, 0, 1.55)
    put(p, ball(0.31, 1, 0.8, 1), main ? 0xa8281a : DARK, 0, 1.58)
    return p
  }
  const big = post(0, -0.35, 1.06, true)
  // sekera, znamení hromovládce
  const axe = joint(big, 0.42, 0.62, 0.2)
  axe.rotation.z = -0.22
  put(axe, cylY(0.035, 0.035, 0.95, 7), DARK)
  put(axe, plate(0.06, 0, 0.1, 0.3, 0.24, 0.36, 0, 0.3, -0.24, 0, -0.1), 0xc3cad2, 0.01, 0.36, 0)
  for (const s of [-1, 1]) post(s * 0.9, -0.2, 0.56, false).rotation.y = s * -0.25
  return g.parent
}

/** Poseidon: modravý kámen omývaný vodou, nad ním zlatý trojzubec, kolem mušle a korály. */
function poseidon() {
  const g = joint(new THREE.Group())
  const [ROCK, WET, FOAM, SEA] = [0x6f8fa0, 0x4f7186, 0xd8f0f4, 0x2f9fc4]
  put(g, cylY(1.12, 1.16, 0.07, 28), 0x5d7d8c, 0, 0.03).scale.z = 0.86
  put(g, cylY(1.0, 1.0, 0.03, 28), SEA, 0, 0.075).scale.z = 0.84
  put(g, ringY(0.8, 0.014), FOAM, 0, 0.093).scale.z = 0.8
  kit(g, 37, (k) => {
    const { r } = k
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * PI * 2 + r.around(0.08)
      const s = r(0.16, 0.26)
      k.add('stone', cos(a) * 1.1, s * 0.3, sin(a) * 0.94, s * 1.2, s * 0.9, s, r.pick([ROCK, WET, 0x88a3ae]), { rot: [r.around(0.2), r(3), 0], vary: 0.1 })
    }
    k.add('stone', 0, 0.28, -0.1, 1.05, 0.5, 0.75, WET, { rot: [0, 0.1, 0] })
    k.add('stone', 0, 0.62, -0.1, 0.8, 0.34, 0.58, ROCK, { rot: [0, -0.08, 0] })
    k.add('stone', 0, 0.82, -0.1, 0.98, 0.14, 0.72, 0xa4bcc4)
    // korály
    for (const [x, z, c] of [[-0.78, 0.36, 0xf0705a], [0.82, 0.28, 0xf0705a], [0.66, 0.56, 0xf59a6a]])
      for (let i = 0; i < 7; i++) k.add('cone', x + r.around(0.08), 0.2 + r(0.05), z + r.around(0.06), 0.07, r(0.26, 0.4), 0.07, c, { rot: [r.around(0.5), 0, r.around(0.6)], vary: 0.1 })
  })
  // mušle: velká vpředu na oltáři a dvě ve vodě
  const shell = (x, y, z, s, c, turn) => {
    const m = joint(g, x, y, z)
    m.rotation.set(-0.35, turn, 0)
    m.scale.setScalar(s)
    for (let i = -3; i <= 3; i++) put(m, limb(0.075, 0.03, 0.44), i % 2 ? c : 0xfff2e2, sin(i * 0.3) * 0.36, cos(i * 0.3) * 0.36 + 0.06, 0, 0, 0, i * -0.3)
    put(m, ball(0.075), 0xfff2e2, 0, 0, 0.02)
  }
  shell(0, 0.36, 0.38, 0.8, 0xf2a58c, 0)
  shell(-0.42, 0.1, 0.68, 0.55, 0xe9c08a, 0.4)
  shell(0.32, 0.1, 0.76, 0.45, 0xf4c06a, -0.3)
  const t = joint(g, 0, 0.86, -0.12)
  put(t, cylY(0.045, 0.045, 1.0, 8), GOLD[0], 0, 0.42)
  put(t, box(0.66, 0.075, 0.08), GOLD[1], 0, 0.88)
  put(t, ball(0.085), GOLD[2], 0, 0.88)
  for (const x of [-0.3, 0, 0.3]) {
    const h = x ? 0.32 : 0.46
    put(t, cylY(0.036, 0.036, h, 7), GOLD[1], x, 0.88 + h / 2)
    put(t, cone(0.095, 0.2, 4), GOLD[2], x, 0.88 + h + 0.08)
  }
  return g.parent
}

/** Zeus: bílé mramorové schody, za oltářem sloupy s překladem a nad mísou s ohněm zlatý blesk. */
function zeus() {
  const g = joint(new THREE.Group())
  const [MARBLE, WARM, SHADE] = [0xf4f0e6, 0xe3dccb, 0xc9c0ae]
  put(g, box(2.1, 0.12, 1.7), SHADE, 0, 0.06, -0.05)
  put(g, box(1.86, 0.12, 1.46), WARM, 0, 0.17, -0.08)
  put(g, box(1.62, 0.1, 1.2), MARBLE, 0, 0.27, -0.12)
  for (const x of [-0.66, -0.22, 0.22, 0.66]) {
    put(g, box(0.27, 0.07, 0.27), WARM, x, 0.35, -0.5)
    put(g, cylY(0.092, 0.108, 0.86, 12), MARBLE, x, 0.81, -0.5)
    for (const d of [-0.05, 0.02, 0.075]) put(g, box(0.016, 0.8, 0.02), SHADE, x + d, 0.81, -0.402)
    put(g, box(0.26, 0.08, 0.26), WARM, x, 1.27, -0.5)
  }
  put(g, box(1.72, 0.13, 0.34), MARBLE, 0, 1.37, -0.5)
  put(g, plate(0.32, -0.92, 0, 0.92, 0, 0, 0.4), MARBLE, 0, 1.43, -0.5)
  put(g, plate(0.03, -0.66, 0, 0.66, 0, 0, 0.27), 0x3f73b8, 0, 1.47, -0.33)
  put(g, plate(0.05, -0.04, 0.24, 0.1, 0.24, 0.03, 0.12, 0.12, 0.12, -0.07, -0.1, -0.01, 0.06, -0.11, 0.06), GOLD[1], 0, 1.51, -0.31)
  // oltář s mísou
  put(g, box(0.62, 0.36, 0.38), MARBLE, 0, 0.5, 0.16)
  put(g, box(0.74, 0.07, 0.48), WARM, 0, 0.7, 0.16)
  put(g, box(0.44, 0.04, 0.02), GOLD[0], 0, 0.56, 0.355)
  put(g, cylY(0.24, 0.12, 0.13, 14), GOLD[0], 0, 0.79, 0.16)
  fire(g, 0, 0.82, 0.16, 0.6)
  for (const s of [-1, 1]) {
    // vázy na schodech
    put(g, cylY(0.11, 0.06, 0.24, 10), 0xc46a32, s * 0.78, 0.42, 0.36)
    put(g, cylY(0.09, 0.06, 0.07, 10), 0x3a2013, s * 0.78, 0.57, 0.36)
  }
  return g.parent
}

/** Kukulkan: stupňovitý kámen se schody, po stranách sjíždí opeřený had a hlavu má dole. */
function kukulkan() {
  const g = joint(new THREE.Group())
  const [LIME, DIM, SKY, JADE] = [0xd8c08c, 0xb89a68, 0x1fa28c, 0x2f9e4e]
  const RED = 0xc8301a
  const steps = [[2.1, 0.28], [1.62, 0.28], [1.16, 0.28]]
  let y = 0
  for (const [i, [w, h]] of steps.entries()) {
    put(g, box(w, h, w * 0.82), i % 2 ? LIME : 0xcdb27e, 0, y + h / 2, -0.12)
    put(g, box(w + 0.05, 0.06, w * 0.82 + 0.05), DIM, 0, y + h - 0.02, -0.12)
    y += h
  }
  for (let i = 0; i < 9; i++) put(g, box(0.5, 0.095, 0.12), i % 2 ? 0xeedcae : LIME, 0, 0.05 + i * 0.094, 0.98 - i * 0.075)
  // svatyně nahoře
  put(g, box(0.62, 0.36, 0.42), LIME, 0, y + 0.18, -0.25)
  put(g, box(0.24, 0.26, 0.02), 0x2a1a10, 0, y + 0.13, -0.03)
  put(g, box(0.76, 0.09, 0.54), RED, 0, y + 0.39, -0.25)
  put(g, box(0.56, 0.1, 0.36), LIME, 0, y + 0.48, -0.25)
  // had: tělo z článků, za hlavou vějíř per
  for (const s of [-1, 1]) {
    for (let i = 0; i < 21; i++) {
      const p = i / 20
      put(g, ball(0.125 - p * 0.045, 1, 0.95, 1.1), i % 4 ? JADE : SKY, s * (0.37 + 0.05 * sin(i * 0.62)), 0.2 + p * 0.8, 1.0 - p * 0.74)
    }
    const h = joint(g, s * 0.42, 0.2, 1.12)
    h.rotation.y = s * 0.25
    for (let i = -3; i <= 3; i++) {
      const f = joint(h, 0, 0.02, -0.06)
      f.rotation.z = i * -0.42
      put(f, box(0.09, 0.44, 0.03), [RED, SKY, GOLD[1], JADE][Math.abs(i)], 0, 0.3)
      put(f, ball(0.052), [GOLD[1], RED, SKY, GOLD[1]][Math.abs(i)], 0, 0.53, 0.01)
    }
    put(h, box(0.27, 0.15, 0.36), JADE, 0, 0.07, 0.1)
    put(h, box(0.22, 0.06, 0.3), RED, 0, -0.03, 0.12)
    put(h, box(0.25, 0.07, 0.3), SKY, 0, -0.09, 0.09)
    for (const e of [-1, 1]) {
      put(h, ball(0.055), 0xfff4d0, e * 0.11, 0.15, 0.14)
      put(h, ball(0.028), 0x1c1510, e * 0.125, 0.16, 0.18)
      put(h, cone(0.028, 0.1, 5), 0xfff4d0, e * 0.08, -0.03, 0.27, PI)
    }
  }
  return g.parent
}

const GODS = { perun, poseidon, zeus, kukulkan }

export const ALTAR = {
  anims: Object.fromEntries(Object.keys(GODS).map((god) => [god, { frames: 1, time: 1 }])),
  looks: Object.keys(GODS), // každý bůh má i svůj portrét
  box: crop(170, 235, 205, 120),
  reach: 2.6,
  faces: [0],
  build: (_team, god, _t, dir) => finish((GODS[god] ?? perun)(), dir, 1 / H),
}
