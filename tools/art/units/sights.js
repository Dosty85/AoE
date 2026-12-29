import * as THREE from 'three'
import { rng } from '../studio.js'
import { horse, go, rest } from './beasts.js'
import { CAVALRY, ride } from './cavalry.js'
import * as G from './gear.js'
import { ball, box, clamp, cloth, cone, cos, cylY, finish, joint, lathe, loft, mix, PI, pose, put, ring, sin, smooth } from './rig.js'
import { crop } from './unit.js'
import { froth } from './wild.js'

// Výjevy jen na pohled, kreslí je game/sightLayer.ts. Každý má jen strany, ze kterých je ho vidět.

// ---- Nessie ----

const [MOSS, SPINE, BELLY] = [0x4e6b4a, 0x34493a, 0x9aa67c]

/** Dlouhý krk s malou hlavou a tři hrby za ním. `up` 0–1 = jak moc je z vody venku. */
function nessie(up, t) {
  const g = new THREE.Group()
  const wave = (k) => sin(t * 2 * PI + k)
  const front = joint(g, 0, -(1 - up) * 2.6, 0.75)
  const sway = wave(0) * 0.05
  const neck = [[-0.5, -0.5, 0.34, 0.34], [0, -0.22, 0.3, 0.3], [0.45, 0.02, 0.23, 0.24], [0.95, 0.1 + sway, 0.18, 0.19], [1.4, 0.08 + sway, 0.15, 0.16], [1.72, 0.14 + sway * 1.5, 0.14, 0.15], [1.92, 0.32 + sway * 1.5, 0.13, 0.13]]
  loft(front, neck, MOSS, { amount: 0.09, seg: 16 })
  const head = joint(front, 0, 1.95, 0.3 + sway * 1.5)
  head.rotation.x = 0.12 + wave(1) * 0.06
  loft(head, [[0.02, -0.16, 0.05, 0.05], [0.04, -0.06, 0.15, 0.15], [0.03, 0.1, 0.17, 0.15], [-0.02, 0.28, 0.14, 0.11], [-0.05, 0.44, 0.11, 0.085], [-0.06, 0.52, 0.04, 0.03]], MOSS, { amount: 0.06, seg: 14, tint: (y) => (y < -0.05 ? BELLY : undefined) })
  for (const s of [-1, 1]) {
    put(head, ball(0.05), 0xf0e4b0, s * 0.125, 0.1, 0.12)
    put(head, ball(0.028), 0x14110d, s * 0.155, 0.105, 0.14)
    put(head, cone(0.03, 0.13, 6), SPINE, s * 0.07, 0.2, -0.02, -0.3, 0, -s * 0.2)
    put(head, ball(0.016), 0x20281e, s * 0.05, 0.03, 0.49)
  }
  // hřeben po krku
  for (let i = 0; i < 9; i++) {
    const u = i / 8
    put(front, cone(0.05, 0.15, 4), SPINE, 0, mix(0.35, 1.75, u), mix(-0.24, -0.1, u) + sway, -1.25, 0, 0)
  }
  // hrby
  for (const [i, [z, r, h]] of [[-0.55, 0.62, 0.62], [-1.75, 0.52, 0.48], [-2.75, 0.36, 0.3]].entries()) {
    const hump = joint(g, 0, h - r - (1 - up) * 1.1 + wave(i * 1.4) * 0.05, z)
    put(hump, ball(1), MOSS).scale.set(r * 0.62, r, r)
    put(hump, ball(1), SPINE, 0, r * 0.08, 0).scale.set(r * 0.36, r * 0.98, r * 0.96)
    for (const k of [-0.5, 0, 0.5]) put(hump, cone(0.07, 0.16, 4), SPINE, 0, r * cos(k) + 0.04, r * sin(k), k, 0, 0)
    if (up > 0.3) froth(g, 0, z, r * 0.8, t, 4 + i, 14)
  }
  froth(g, 0, 0.55, 0.42 + (1 - up) * 0.3, t, 9, 18)
  return g
}

// ---- Ikaros ----

const FEATHER = [0xfaf6ea, 0xefe6cf, 0xe0d2b0]
function feather(parent, len, color, ...at) {
  const f = put(parent, ball(1), color, ...at)
  f.scale.set(0.05, 0.012, len)
  return f
}
/** Křídlo na zádech, `lift` = jak vysoko je zvednuté. `loss` = kolik per už chybí. */
function wing(b, side, lift, loss) {
  const root = joint(b.spine, side * 0.07, 0.28, -0.1)
  root.rotation.z = side * lift
  const outer = joint(root, side * 0.42, 0, 0)
  outer.rotation.z = side * lift * 0.45
  put(root, box(0.44, 0.035, 0.04), 0x9a6c3c, side * 0.21, 0, 0)
  put(outer, box(0.42, 0.03, 0.035), 0x9a6c3c, side * 0.21, 0, 0)
  const r = rng(side + 5)
  for (let i = 0; i < 18; i++) {
    const u = i / 17
    if (r() < loss) continue
    const [host, x] = u < 0.5 ? [root, u * 0.84] : [outer, (u - 0.5) * 0.84]
    const f = joint(host, side * x, 0, -0.02)
    f.rotation.y = side * mix(0.05, 1.0, u * u) // na špičce do vějíře
    const len = mix(0.2, 0.32, u)
    feather(f, len, FEATHER[i % 3], 0, -0.008, -len * 0.95)
    feather(f, len * 0.5, FEATHER[(i + 1) % 3], 0, 0.012, -len * 0.4)
  }
}
function icarus(anim, t) {
  const b = G.human({ sleeve: G.SKIN, bare: true, trousers: G.SKIN, boots: 0x8a5a34 })
  G.tunic(b, 0xf2ead6, { hem: -0.2, flare: 0.15 })
  G.belt(b, { color: 0xc9a24a })
  G.hair(b, 0xb87a34, { beard: false })
  const beat = sin(t * 2 * PI)
  if (anim === 'fly') {
    for (const s of [-1, 1]) wing(b, s, 0.15 + beat * 0.75, 0.05)
    pose(b, { RF: [-0.07, 0.05, -0.32, 1.1], LF: [0.07, 0.02, -0.42, 1.2], R: [-0.27, 0.3, 0.05], L: [0.27, 0.3, 0.05], lean: [0.55, 0, 0], head: [-0.55, 0, 0], hip: [0, beat * -0.04, 0] })
    return b.root
  }
  // padá hlavou dolů, křídla má nad sebou a sype se z nich peří
  for (const s of [-1, 1]) wing(b, s, -0.75 + sin(t * 4 * PI + s) * 0.25, 0.45)
  pose(b, { RF: [-0.2, 0.25, 0.15 + beat * 0.12, 0.6], LF: [0.22, 0.12, -0.2 - beat * 0.12, 0.6], R: [-0.24, 0.45, 0.12 + beat * 0.08], L: [0.24, 0.42, 0.12 - beat * 0.08], lean: [0.1, 0, 0], head: [0.3, 0, 0] })
  const g = new THREE.Group()
  const body = joint(g)
  body.rotation.set(2.3 + beat * 0.12, 0, beat * 0.2)
  body.add(b.root)
  b.root.position.y = -0.55
  const r = rng(12)
  for (let i = 0; i < 12; i++) {
    const [x, z, spin] = [r.around(0.55), r.around(0.55), r(6)]
    const u = (t + r()) % 1
    feather(g, 0.13, FEATHER[i % 3], x + sin(u * 6 + spin) * 0.08, 0.3 + u * 1.25, z).rotation.set(spin + u * 3, spin, u * 4)
  }
  return g
}
/** Voda vystříkne do koruny, pak zbudou kruhy a peří na hladině. */
function splash(t) {
  const g = new THREE.Group()
  const r = rng(21)
  for (let i = 0; i < 80; i++) {
    const [a, v, up, big] = [r(2 * PI), r(0.35, 1.1), r(1.2, 3.6), r(0.02, 0.055)]
    const y = up * t * 1.5 - 4.2 * t * t
    if (y > 0) put(g, ball(1), i % 3 ? 0xf2fafa : 0xc4dfe4, sin(a) * v * t * 1.4, y, cos(a) * v * t * 1.4).scale.set(big, big * 1.5, big)
  }
  if (t < 0.45) for (let i = 0; i < 9; i++) put(g, cone(0.07, 1.3 * sin((t / 0.45) * PI) * r(0.5, 1), 6), i % 2 ? 0xdceff1 : 0xf6fcfc, r.around(0.16), 0.2, r.around(0.16))
  froth(g, 0, 0, 0.25 + t * 1.05, t, 3, 30)
  if (t > 0.25) froth(g, 0, 0, 0.1 + t * 0.55, t, 8, 18)
  for (let i = 0; i < 8; i++) {
    const [a, d] = [r(2 * PI), r(0.15, 0.75)]
    if (t > 0.3) feather(g, 0.13, FEATHER[i % 3], sin(a) * d * (0.6 + t * 0.5), 0.02, cos(a) * d * (0.6 + t * 0.5)).rotation.y = a * 3
  }
  return g
}

// ---- Don Quijote ----

const BRASS = 0xe0b040
function quixote(anim, t) {
  const q = horse('white')
  // Rocinante: samá kost a kůže
  q.body.scale.set(0.72, 1, 1)
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(q.body, ring(0.13, 0.012, 1.5, 8), 0x9c9484, s * 0.05, 0.72, 0.16 - i * 0.085, 0, (s * PI) / 2, s > 0 ? -0.75 : -0.75)
  put(q.seat, ball(0.11, 1.1, 0.4, 1.4), 0x6b3a22, 0, 0.03, -0.04)
  put(q.seat, box(0.36, 0.22, 0.3), 0x8e3324, 0, -0.1, -0.05)
  const b = G.human({ sleeve: G.STEEL, trousers: 0x7a5a3a, greaves: G.STEEL, bulk: 0.82 })
  put(b.spine, lathe(0.13, -0.12, 0.1, 0.02, 0.106, 0.1, 0.125, 0.22, 0.12, 0.28, 0.08, 0.34, 0.04, 0.36), G.STEEL).scale.z = 0.85
  G.belt(b, { r: 0.106 })
  G.pauldrons(b, G.STEEL, 0.062)
  cloth(b.spine, lathe(0.1, 0.32, 0.085, 0.365, 0.05, 0.37), 0xf2ead6, 0.05, 6) // krejzlík
  // dlouhý obličej, šedá bradka a holičská mísa místo helmy
  put(b.head, ball(0.066, 0.85, 1.35, 0.95), G.SKIN, 0, 0.07, 0.006)
  put(b.head, cone(0.036, 0.15, 7), 0xb9b4a8, 0, -0.035, 0.068, PI - 0.3, 0, 0)
  for (const s of [-1, 1]) put(b.head, ball(1), 0xb9b4a8, s * 0.034, 0.05, 0.078, 0, 0, s * -0.5).scale.set(0.038, 0.01, 0.012)
  put(b.head, ball(0.07, 1, 0.8, 1), 0x9c968a, 0, 0.1, -0.016)
  put(b.head, lathe(0.13, 0.12, 0.126, 0.14, 0.09, 0.15, 0.082, 0.19, 0.05, 0.225, 0, 0.235), BRASS)
  G.spear(b.R.hold, { len: 1.7, back: 0.5, head: 0.14, r: 0.018, pennon: 0xb9322a, color: 0x9a6c3c })
  G.roundShield(b, 0x8e3324, { r: 0.13, mark: 'cross', boss: BRASS })
  if (anim === 'fall') ride(q, b, 'die', t, { style: 'lance', stride: 2.5 })
  else {
    ride(q, b, 'idle', t, { style: 'lance', stride: 2.5 })
    if (anim === 'charge') {
      go(q, t, { stride: 2.3, gait: 'canter' })
      const a = sin(t * 2 * PI + 0.6)
      pose(b, { RF: [-0.2, 0.12, 0.14, -0.15], LF: [0.2, 0.12, 0.14, -0.15], knees: 1.3, aim: [0.03, 0.03 + a * 0.03, 1], R: [-0.18, 0.13 + a * 0.012, 0.04], L: [0.12, 0.1, 0.2], n: [0.85, 0, 0.35], lean: [0.3, -0.05, 0], hip: [0, 0.01 - a * 0.012, 0], head: [-0.2, 0, 0] })
    } else rest(q, t)
  }
  if (q.tail) q.tail.scale.setScalar(0.8)
  return q.root
}

// ---- Blaničtí rytíři ----

const GHOST = new THREE.Color(0xc4dcff).multiplyScalar(1.7) // víc než bílá, ať ze stínu svítí
/** Jezdec v plné zbroji, vybledlý do barvy mlhy. */
function ghost(t, dir) {
  const g = CAVALRY.paladin.build(0xe8eef4, 'walk', t, dir)
  for (const { geometry } of g.children) {
    const col = geometry.attributes.color
    for (let i = 0; i < col.count; i++) col.setXYZ(i, mix(col.getX(i), GHOST.r, 0.55), mix(col.getY(i), GHOST.g, 0.55), mix(col.getZ(i), GHOST.b, 0.55))
  }
  return g
}

export const SIGHTS = {
  nessie: {
    anims: { rise: { frames: 8, time: 1.6, once: true }, swim: { frames: 8, time: 3 } },
    box: crop(255, 330, 260, 150),
    reach: 3,
    res: 1.25,
    faces: [7],
    build: (_team, anim, t, dir) => finish(nessie(anim === 'rise' ? smooth(t) : 1, anim === 'rise' ? 0 : t), dir, 1.15),
  },
  icarus: {
    anims: { fly: { frames: 8, time: 0.9 }, fall: { frames: 8, time: 0.8 }, splash: { frames: 9, time: 1.5, once: true } },
    box: crop(150, 150, 210, 110),
    reach: 2,
    ground: false,
    faces: [7],
    build: (_team, anim, t, dir) => (anim === 'splash' ? finish(splash(t), dir, 1.2) : finish(icarus(anim, t), dir, 1.15, true)),
  },
  quixote: {
    anims: { idle: { frames: 4, time: 2 }, charge: { frames: 8, time: 0.6 }, fall: { frames: 7, time: 0.9, once: true } },
    box: crop(185, 260, 225, 135),
    reach: 2.4,
    res: 1.5,
    faces: [2, 6], // jede k mlýnu zleva, nebo zprava
    build: (_team, anim, t, dir) => finish(quixote(anim, t), dir, 1.05),
  },
  knights: {
    anims: { ride: { frames: 8, time: 1.2 } },
    box: CAVALRY.paladin.box,
    reach: 2.1,
    ground: false,
    faces: [1, 7], // podél okrajů mapy
    build: (_team, _anim, t, dir) => ghost(t, dir),
  },
}
