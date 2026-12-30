import * as THREE from 'three'
import { ball, box, clamp, cone, coneZ, cos, cylY, finish, joint, limb, loft, mix, PI, put, reach, sheet, sin, smooth, step } from './rig.js'
import { crop } from './unit.js'

// Saň: tříhlavá dračice s blanitými křídly. Barvu hráče na sobě nemá.

const [HIDE, DARK, BELLY, WEB, HORN, CLAW] = [0x9c2f1f, 0x4c1712, 0xe0aa52, 0xc9622f, 0xe8d9b0, 0xf4ead0]
const [FIRE, FLAME, GLOW] = [0xff7a1c, 0xffb52e, 0xfff2a8]
const LINKS = 6 // článků krku
const LINK = 0.2

const UP = new THREE.Vector3(0, 1, 0)
/** Kost nebo článek mezi dvěma body. */
function bone(parent, a, b, r, color) {
  const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a))
  const o = put(parent, cylY(r * 0.75, r, 1, 7), color, ...a.map((c, i) => (c + b[i]) / 2))
  o.scale.y = d.length()
  o.quaternion.setFromUnitVectors(UP, d.normalize())
}
const between = (a, b, t) => a.map((c, i) => mix(c, b[i], t))

// křídlo na levém boku: rameno, loket, zápěstí, konce prstů a kde blána drží na těle
const OPEN = [[0, 0, 0], [0.42, 0.42, -0.05], [0.86, 0.82, 0.12], [1.62, 0.78, -0.12], [1.5, 0.36, -0.62], [1.08, 0.06, -0.95], [0.5, -0.04, -0.95], [0, -0.04, -0.62]]
const SHUT = [[0, 0, 0], [0.2, 0.34, -0.22], [0.26, 0.56, 0.16], [0.4, 0.44, -1.0], [0.4, 0.24, -1.06], [0.34, 0.06, -0.98], [0.24, -0.04, -0.86], [0, -0.04, -0.62]]
const REST = [[0, 0, 0], [0.24, 0.12, -0.26], [0.32, 0.2, 0.14], [0.5, -0.02, -1.1], [0.52, -0.1, -1.05], [0.46, -0.16, -0.98], [0.32, -0.2, -0.84], [0, -0.08, -0.62]]
const FLAT = [[0, 0, 0], [0.5, 0.06, 0.12], [0.98, 0.02, 0.36], [1.75, -0.2, 0.2], [1.66, -0.22, -0.4], [1.2, -0.22, -0.86], [0.55, -0.2, -0.95], [0, -0.12, -0.62]]

function wing(parent, points) {
  const [shoulder, elbow, wrist, ...rest] = points
  bone(parent, shoulder, elbow, 0.055, HIDE)
  bone(parent, elbow, wrist, 0.045, HIDE)
  put(parent, cone(0.03, 0.14, 5), HORN, wrist[0], wrist[1] + 0.07, wrist[2] + 0.02)
  for (const tip of rest.slice(0, 4)) bone(parent, wrist, tip, 0.024, DARK)
  const web = (hub, a, b) =>
    sheet(parent, 4, 4, (i, j) => {
      const edge = between(a, b, j / 4)
      const p = between(hub, edge, (i / 4) * (1 - 0.2 * sin((j / 4) * PI))) // mezi prsty je blána vykrojená
      p[1] -= 0.05 * sin((j / 4) * PI) * (i / 4)
      return p
    }, (i) => (i > 2 ? 0xa84a26 : WEB), { amount: 0.08 })
  for (let i = 0; i < 4; i++) web(wrist, rest[i], rest[i + 1])
  web(elbow, wrist, rest[4])
  web(elbow, rest[4], shoulder)
}

/** Hlava s rohy, `open` = jak moc má otevřenou tlamu, `shut` = zavřené oči. */
function head(parent, size, open, shut) {
  const h = joint(parent, 0, 0.01, LINK - 0.02)
  h.scale.setScalar(size)
  const up = joint(h)
  up.rotation.x = -open * 0.45
  loft(up, [[0.03, -0.08, 0.1, 0.085], [0.05, 0.05, 0.125, 0.095], [0.035, 0.18, 0.092, 0.066], [0.02, 0.34, 0.07, 0.048], [0.02, 0.42, 0.03, 0.02]], HIDE, { amount: 0.1 })
  const jaw = joint(h, 0, -0.025, 0)
  jaw.rotation.x = open * 0.6
  loft(jaw, [[-0.02, -0.06, 0.09, 0.045], [-0.025, 0.12, 0.085, 0.036], [-0.015, 0.34, 0.048, 0.024]], BELLY, { amount: 0.1 })
  if (open > 0.3) put(jaw, box(0.09, 0.014, 0.28), 0xb02418, 0, 0.012, 0.16)
  for (const s of [-1, 1]) {
    // dlouhé rohy dozadu a hřebínek na tváři
    put(up, cone(0.036, 0.34, 6), HORN, s * 0.085, 0.17, -0.16, -1.05, 0, s * -0.22)
    put(up, cone(0.028, 0.16, 5), DARK, s * 0.13, 0.02, -0.1, -1.5, 0, s * -0.7)
    put(up, box(0.05, 0.022, 0.1), DARK, s * 0.07, 0.125, 0.08, 0.35, 0, s * -0.4)
    if (!shut) put(up, ball(0.03), 0xffd83a, s * 0.088, 0.092, 0.1)
    if (open > 0.3) for (let i = 0; i < 4; i++) put(up, cone(0.014, 0.06, 4), CLAW, s * (0.085 - i * 0.008), -0.03, 0.12 + i * 0.07, PI, 0, 0)
    put(up, ball(0.018), DARK, s * 0.03, 0.055, 0.37)
  }
  return h
}

/** Krk z článků, `bend(i)` = o kolik se článek ohne nahoru (−) a do strany. Vrací konec. */
function neck(parent, bend) {
  let p = parent
  for (let i = 0; i < LINKS; i++) {
    const [rx, ry] = bend(i)
    p.rotation.set(rx, ry, 0)
    const [a, b] = [0.155 - i * 0.012, 0.143 - i * 0.012]
    loft(p, [[0, -0.05, a * 0.95, a], [0, LINK * 0.5, (a + b) / 2, (a + b) / 2], [0, LINK + 0.02, b * 0.95, b]], HIDE, { amount: 0.1, tint: (y) => (y < -0.05 ? 0xe0aa52 : y > 0.07 ? 0x7c2117 : 0x9c2f1f) })
    put(p, cone(0.032, 0.13, 4), DARK, 0, a + 0.03, 0.1, -0.5, 0, 0)
    p = joint(p, 0, 0, LINK)
  }
  p.position.z = LINK - 0.02
  return p
}

function san(anim, t) {
  const root = new THREE.Group()
  const wave = (k = 0) => sin(t * 2 * PI - k)
  const [walk, sleep, die] = [anim === 'walk', anim === 'sleep', anim === 'die' ? smooth(t) : 0]
  // nádech, výdech ohně a zpátky
  const breath = anim === 'fight' ? (t < 0.35 ? -smooth(t / 0.35) : t < 0.5 ? mix(-1, 1, smooth((t - 0.35) / 0.15)) : 1 - smooth((t - 0.68) / 0.32)) : 0
  const fire = anim === 'fight' && t > 0.42 && t < 0.86
  const low = sleep ? 1 : die
  const mid = joint(root, 0, mix(0.68, 0.25, low) + (walk ? sin(t * 4 * PI) * 0.025 : 0), breath * 0.1)
  mid.rotation.set(-0.12 * (1 - low) - breath * 0.05, walk ? wave() * 0.04 : 0, die * 0.22)
  const swell = sleep ? 1 + 0.035 * wave() : 1 + (anim === 'idle' ? 0.015 * wave() : 0)
  const trunk = joint(mid)
  trunk.scale.set(swell, swell, 1)
  loft(trunk, [[-0.02, -0.72, 0.13, 0.14], [0, -0.5, 0.25, 0.25], [0, -0.15, 0.31, 0.31], [0.02, 0.2, 0.33, 0.34], [0.05, 0.45, 0.28, 0.29], [0.08, 0.6, 0.18, 0.2]], HIDE, { amount: 0.1, seg: 16, tint: (y) => (y < -0.14 ? 0xe0aa52 : y > 0.2 ? 0x7c2117 : 0x9c2f1f) })
  for (let i = 0; i < 7; i++) put(trunk, cone(0.05, 0.2, 4), DARK, 0, 0.3 + 0.05 * sin((i / 6) * PI) - (i < 2 ? 0.07 - i * 0.03 : 0), -0.56 + i * 0.16, -0.45, 0, 0)

  // ocas, ve spánku stočený kolem těla
  let p = joint(mid, 0, -0.01, -0.66)
  for (let i = 0; i < 9; i++) {
    p.rotation.y = sleep ? -0.38 : wave(1 + i * 0.5) * (walk ? 0.13 : 0.08) + die * 0.12
    p.rotation.x = sleep ? (i < 1 ? -0.1 : 0) : mix(i < 3 ? -0.2 : i < 6 ? 0.02 : 0.16, i < 1 ? -0.1 : 0, die)
    const [a, b] = [0.145 * Math.pow(0.8, i), 0.145 * Math.pow(0.8, i + 1)]
    loft(p, [[0, 0.04, a, a], [0, -0.22, b, b]], HIDE, { amount: 0.1 })
    if (i < 8) put(p, cone(0.036, 0.14 - i * 0.008, 4), DARK, 0, a + 0.03, -0.1, -0.5, 0, 0)
    p = joint(p, 0, 0, -0.21)
  }
  put(p, coneZ(0.09, 0.26, 4), DARK, 0, 0, -0.06, 0, PI, 0).scale.y = 0.35

  // tři krky: prostřední výš, krajní do stran
  for (const s of [-1, 1, 0]) {
    const base = joint(mid, s * 0.15, 0.08 + (s ? 0 : 0.07), 0.46)
    const sway = (walk ? 0.05 : 0.04) * (sleep ? 0 : wave(s * 1.4))
    const upright = (i) => [-0.62 + (i > 0 ? 0.62 : 0) + (i < 3 ? -0.2 : 0.42) + (i < 3 ? 0.13 : -0.1) * breath + sway * 0.5, (i < 2 ? s * 0.34 : -s * 0.1) + sway]
    const rest = (i) => [i === 0 ? 0.34 : i === 1 ? -0.16 : -0.02, 0.3 - s * 0.2] // všechny tři hlavy leží na zemi stočené k ocasu
    const fall = (i) => [i === 0 ? 0.3 : i === 1 ? -0.1 : -0.02, s * 0.2 + (i % 2 ? 0.08 : -0.04)]
    const bend = sleep ? rest : (i) => between(upright(i), fall(i), die)
    const open = sleep ? 0 : anim === 'fight' ? (breath < 0 ? -breath * 0.35 : 0.35 + breath * 0.65) : die ? 0.5 * die : 0.12 + 0.08 * wave(s)
    const h = head(neck(base, bend), s ? 0.95 : 1.12, open, sleep || die > 0.6)
    if (!fire) continue
    // plamen z každé tlamy
    const far = clamp((t - 0.42) / 0.12) * (1 - 0.5 * clamp((t - 0.7) / 0.16))
    const jet = joint(h, 0, -0.03, 0.3)
    jet.rotation.x = 0.5
    for (let i = 0; i < 16; i++) {
      const u = i / 15
      const [x, y] = [sin(i * 2.4 + t * 9) * 0.13 * u, cos(i * 2.4 + t * 9) * 0.1 * u]
      const color = u < 0.3 ? GLOW : i % 3 === 0 ? FLAME : i % 3 === 1 ? FIRE : 0xf0500f
      put(jet, coneZ(0.035 + 0.055 * sin(u * PI * 0.8), 0.32, 5), color, x, y, (0.06 + u * 0.72) * far, -y * 2, x * 2, i)
    }
  }

  // křídla
  for (const s of [-1, 1]) {
    const w = joint(mid, s * 0.2, 0.2, 0.22)
    w.scale.x = s
    const beat = walk ? 0.32 + 0.12 * wave() : anim === 'idle' ? 0.34 + 0.06 * wave(0.6) : anim === 'fight' ? 0.55 + 0.4 * Math.abs(breath) : 0
    wing(w, sleep ? REST : SHUT.map((a, i) => between(between(a, OPEN[i], beat || 0.34), FLAT[i], die)))
  }

  // nohy, ve spánku složené pod tělem
  for (const [z, side, phase] of [[0.34, 1, 0], [0.34, -1, 0.5], [-0.42, 1, 0.5], [-0.42, -1, 0]]) {
    const hip = joint(mid, side * 0.25, -0.02, z)
    const knee = joint(hip, 0, -0.36, 0)
    const [up, along] = walk ? step(t + phase, { travel: 0.72, lift: 0.16, ground: 0.6 }) : [0, 0]
    const foot = [side * mix(0.32, 0.55, low), 0.05 + up, z + along + (z > 0 ? mix(0.06, 0.3, low) : mix(-0.04, 0.22, low))]
    root.updateMatrixWorld(true)
    reach(hip, knee, 0.36, 0.36, root, foot, [side * mix(0.25, 1, low), 0.3 * low, z > 0 ? -1 : 1])
    put(hip, limb(0.15, 0.085, 0.37), HIDE)
    put(knee, ball(0.085), HIDE)
    put(knee, limb(0.082, 0.056, 0.36), HIDE)
    const paw = joint(root, ...foot)
    put(paw, ball(0.095, 1, 0.55, 1.35), HIDE, 0, 0, 0.04)
    for (let i = -1; i < 2; i++) put(paw, coneZ(0.024, 0.1, 5), CLAW, i * 0.055, -0.01, 0.18)
  }
  return root
}

export const SAN = {
  // spí jen v jeskyni a pořád stejně, viz LAIR.face
  anims: { idle: { frames: 3, time: 3 }, walk: { frames: 5, time: 0.6 }, fight: { frames: 5, time: 1, hit: 0.5 }, die: { frames: 4, time: 1.2, once: true }, sleep: { frames: 4, time: 4, faces: [2] } },
  box: crop(330, 420, 330, 210),
  reach: 4,
  res: 0.8, // je obrovská, jinak by se do 1,5 MB nevešla
  build: (_team, anim, t, dir) => finish(san(anim, t), dir, 1.3),
}
