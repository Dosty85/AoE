import * as THREE from 'three'
import * as G from './gear.js'
import { ball, box, clamp, coneZ, cylY, disc, finish, joint, kit, lathe, loft, max, mix, PI, plate, put, ring, rod, sin, cos, sheet, smooth } from './rig.js'
import { rng } from '../studio.js'
import { go, horse, rest, fall } from './beasts.js'
import { BOX, crop, cycle } from './unit.js'

// Obléhací stroje a vozy. Bez obsluhy, aby je nikdo na dálku nepletl s pěšáky.

const { STEEL, IRON, GOLD, CREAM, LEATHER } = G
const [OAK, DARK, PALE] = [0x8a6238, 0x5f4226, 0xa97c48]
const SPOKES = 6

export function wheel(parent, x, z, r, turn, { color = OAK, w = 0.06, rim = IRON } = {}) {
  const g = joint(parent, x, r, z)
  g.rotation.set(turn, 0, 0)
  const f = joint(g)
  f.rotation.y = PI / 2
  put(f, ring(r - 0.022, 0.024), color).scale.z = w / 0.05
  put(f, ring(r - 0.004, 0.01), rim).scale.z = w / 0.024
  for (let i = 0; i < SPOKES / 2; i++) put(f, box(0.026, r * 1.9, 0.024), color, 0, 0, 0, 0, 0, (i * PI) / (SPOKES / 2))
  put(f, disc(0.045, w * 1.7, 10), DARK)
  return g
}
/** Otočení kol za cyklus: nejbližší počet loukotí k ujeté dráze, ať smyčka navazuje. */
const roll = (stride, r) => (max(1, Math.round((stride / r / (2 * PI)) * SPOKES)) * 2 * PI) / SPOKES
/** Rozpad: díly odlétnou, spadnou a převrátí se. */
export function wreck(root, t, seed = 5) {
  const r = rng(seed)
  const s = Math.pow(clamp(t), 1.4)
  for (const c of root.children) {
    c.position.x += r.around(0.28) * s
    c.position.z += r.around(0.3) * s
    c.position.y = mix(c.position.y, 0.03 + r(0.05), s)
    c.rotation.x += r.around(0.5) * s
    c.rotation.y += r.around(0.7) * s
    c.rotation.z += r.around(1.1) * s
    c.scale.y *= mix(1, 0.62, s)
  }
}
const plank = (k, w, h, color, pw = 0.07) => k.planks(w, h, { color, pw })

/** Stroj na kolech: `model(barva, { roll, anim, t })` vrátí skupinu dílů. */
const machine = ({ model, speed, r = 0.17, time, hit, frames = 8, box = BOX.siege, reach = 2.4, anims = {}, scale = 1 }) => ({
  anims: {
    idle: { frames: 1, time: 1 },
    walk: { frames: 4, time: cycle((2 * PI * r * scale) / SPOKES, speed) },
    fight: { frames, time, hit },
    ...anims,
    die: { frames: 5, time: 0.7, once: true },
  },
  box,
  reach,
  build(team, anim, t, dir) {
    const g = model(team, { anim, t, turn: anim === 'walk' ? (t * 2 * PI) / SPOKES : 0.2 })
    if (anim === 'die') wreck(g, t)
    return finish(g, dir, scale)
  },
})

// ---- beranidla ----

function ram(team, { anim, t, turn }, grade) {
  const g = new THREE.Group()
  const len = 1.55 + grade * 0.12
  for (const s of [-1, 1]) for (const z of [-0.5, 0, 0.5]) wheel(g, s * 0.36, z, 0.17, turn, { w: 0.08 })
  kit(g, 3, (k) => {
    for (const s of [-1, 1]) {
      k.beam(s * 0.28, 0.2, -len / 2, s * 0.28, 0.2, len / 2, 0.07, OAK)
      for (const z of [-len / 2 + 0.08, 0, len / 2 - 0.08]) {
        k.beam(s * 0.28, 0.2, z, s * 0.26, 0.62, z, 0.055, DARK)
        k.beam(s * 0.3, 0.6, z, 0, 1.0, z, 0.05, DARK)
      }
    }
    k.beam(0, 0.98, -len / 2, 0, 0.98, len / 2, 0.05, DARK)
  })
  // střecha: prkna, u lepších kůže a železo
  for (const s of [-1, 1]) {
    const side = joint(g, s * 0.4, 0.55, 0)
    side.rotation.set(0, (s * PI) / 2, 0)
    kit(side, 5 + s, (k) =>
      k.at(0, 0, 0, [-0.72, 0, 0], () => {
        plank(k, len + 0.1, 0.62, grade ? 0x6d4a2b : PALE, 0.1)
        if (grade) for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) k.add('stone', ((i + 0.5) / 5 - 0.5) * len, 0.16 + j * 0.28, 0.026, len / 5.2, 0.27, 0.035, grade > 1 ? 0x757c84 : 0x7a5236, { vary: 0.14 })
        if (grade > 1) for (let i = 0; i < 12; i++) k.add('ball', ((i + 0.5) / 12 - 0.5) * len, 0.3, 0.05, 0.035, 0.035, 0.03, 0xaab1b8)
        for (const x of [-len / 2, len / 2]) k.add('box', x, 0.31, 0.03, 0.05, 0.64, 0.035, grade > 1 ? IRON : DARK)
      }),
    )
    // plachta v barvě hráče přes střechu
    const c = joint(side)
    c.rotation.x = -0.72
    put(c, box(0.38, 0.6, 0.02), team, 0, 0.32, 0.055)
    for (const x of [-0.2, 0.2]) put(c, box(0.03, 0.6, 0.024), CREAM, x, 0.32, 0.055)
  }
  // kláda na řetězech
  const u = anim === 'fight' ? (t < 0.4 ? -0.24 * smooth(t / 0.4) : t < 0.52 ? mix(-0.24, 0.34, Math.pow((t - 0.4) / 0.12, 1.5)) : mix(0.34, 0, smooth((t - 0.52) / 0.48))) : 0
  const log = joint(g, 0, 0.42 + u * u * 0.4, u)
  put(log, rod(0.075, 0.075, len + 0.35, -len / 2 + 0.02, 10), 0x6a4b2e)
  const tip = len / 2 + 0.37
  if (grade) {
    put(log, rod(0.1, 0.09, 0.16, tip - 0.12, 10), grade > 1 ? IRON : 0x7b6a4a)
    put(log, ball(0.1, 0.9, 1, 1), grade > 1 ? 0x8d949b : IRON, 0, 0, tip + 0.03)
    // beraní rohy
    for (const s of [-1, 1]) put(log, ring(0.06, 0.022, 4.4, 12), grade > 1 ? GOLD : 0xb59a6a, s * 0.1, 0.02, tip - 0.03, 0, PI / 2, 0)
  } else put(log, rod(0.088, 0.06, 0.12, tip - 0.08, 10), IRON)
  for (const z of [-0.45, 0.45]) for (const s of [-1, 1]) put(log, cylY(0.01, 0.01, 0.42, 5), 0x3a3d41, s * 0.05, 0.25, z, 0, 0, s * -0.12)
  return g
}

// ---- mangonel ----

function mangonel(team, { anim, t, turn }, grade) {
  const g = new THREE.Group()
  const wood = grade > 1 ? 0x6d4a2b : OAK
  for (const s of [-1, 1]) for (const z of [-0.48, 0.45]) wheel(g, s * 0.36, z, 0.18, turn, { w: 0.08 })
  kit(g, 7, (k) => {
    for (const s of [-1, 1]) {
      k.beam(s * 0.25, 0.24, -0.75, s * 0.25, 0.24, 0.68, 0.09, wood)
      k.beam(s * 0.25, 0.26, 0.18, s * 0.25, 0.86, 0.18, 0.075, wood)
      k.beam(s * 0.25, 0.28, 0.6, s * 0.25, 0.8, 0.2, 0.055, DARK)
      if (grade) for (const z of [-0.6, -0.1, 0.45]) k.add('box', s * 0.25, 0.24, z, 0.105, 0.105, 0.05, IRON)
    }
    for (const z of [-0.7, -0.25, 0.62]) k.beam(-0.3, 0.24, z, 0.3, 0.24, z, 0.075, DARK)
    k.beam(-0.3, 0.86, 0.18, 0.3, 0.86, 0.18, 0.09, wood)
    k.add('cyl', 0, 0.3, -0.62, 0.09, 0.62, 0.09, DARK, { rot: [0, 0, PI / 2] })
    // zásoba kamenů
    for (const [x, z] of [[-0.12, 0.42], [0.1, 0.46], [0, 0.36]]) k.add('stone', x, 0.33, z, 0.13, 0.12, 0.13, 0x9a958a, { rot: [x, z, 1] })
  })
  put(g, rod(0.075, 0.075, 0.5, -0.25, 10), 0xc9b48a, 0, 0.3, 0.1, 0, PI / 2, 0)
  put(g, box(0.34, 0.17, 0.03), team, 0, 0.86, 0.245)
  put(g, box(0.12, 0.05, 0.034), CREAM, 0, 0.86, 0.246)
  // sukno v barvě hráče na bocích rámu a praporek na břevnu
  for (const s of [-1, 1]) {
    put(g, box(0.02, 0.2, 0.62), team, s * 0.305, 0.27, -0.13)
    put(g, box(0.024, 0.035, 0.62), CREAM, s * 0.305, 0.18, -0.13)
  }
  const flag = joint(g, 0.25, 0.88, 0.18)
  put(flag, cylY(0.012, 0.012, 0.42, 6), DARK, 0, 0.21, 0)
  put(flag, plate(0.012, 0, 0, -0.32, 0.05, -0.32, 0.17, 0, 0.2), team, 0, 0.21, 0, 0, PI / 2, 0)
  // štít z plechu na lepších
  if (grade) for (const s of [-1, 1]) put(g, box(0.03, 0.26, 0.5), grade > 1 ? 0x757c84 : 0x7a5236, s * 0.31, 0.42, 0.32)
  if (grade > 1) for (const s of [-1, 1]) put(g, box(0.034, 0.2, 0.2), team, s * 0.312, 0.42, 0.32)
  // rameno: 0 = nataženo dozadu, 1 = opřené o břevno
  const f = anim === 'fight' ? (t < 0.12 ? 0 : t < 0.25 ? Math.pow((t - 0.12) / 0.13, 1.3) : t < 0.45 ? 1 : 1 - smooth((t - 0.45) / 0.5)) : 0
  const arm = joint(g, 0, 0.3, 0.1)
  arm.rotation.x = mix(-PI + 0.2, -PI / 2 - 0.04, f)
  put(arm, rod(0.045, 0.034, 0.78 + grade * 0.05), wood)
  const cup = joint(arm, 0, 0, 0.82 + grade * 0.05)
  put(cup, lathe(0, -0.05, 0.07, -0.04, 0.105, 0.03, 0.09, 0.03, 0.05, -0.02), grade ? IRON : DARK, 0, -0.02, 0, PI, 0, 0)
  if (anim !== 'fight' || t < 0.2 || t > 0.9) put(cup, ball(0.08, 1, 0.9, 1), 0x9a958a, 0, -0.06, 0)
  return g
}

// ---- škorpion ----

function scorpion(team, { anim, t, turn }, heavy) {
  const g = new THREE.Group()
  const s = heavy ? 1.15 : 1
  const draw = anim !== 'fight' || t < 0.2 ? 1 : t < 0.4 ? 0 : clamp((t - 0.4) / 0.45)
  for (const x of [-1, 1]) wheel(g, x * 0.3, -0.05, 0.24, turn, { w: 0.07 })
  kit(g, 9, (k) => {
    k.beam(-0.32, 0.24, -0.05, 0.32, 0.24, -0.05, 0.06, DARK)
    for (const x of [-1, 1]) k.beam(x * 0.2, 0.04, -0.72, x * 0.07, 0.5, 0.05, 0.055, OAK)
    k.beam(0, 0.05, 0.5, 0, 0.5, 0.05, 0.055, OAK)
    k.beam(0, 0.24, -0.05, 0, 0.56, 0, 0.09, OAK)
  })
  const top = joint(g, 0, 0.62, anim === 'fight' && t > 0.2 && t < 0.4 ? -0.05 : 0)
  top.rotation.x = -0.1
  top.scale.setScalar(s)
  put(top, box(0.1, 0.09, 1.15), PALE, 0, 0, -0.05)
  put(top, box(0.04, 0.03, 1.1), DARK, 0, 0.055, -0.05)
  // rám s provazci a štítek v barvě hráče
  for (const y of [-0.13, 0.15]) put(top, box(0.52, 0.05, 0.1), heavy ? IRON : OAK, 0, y, 0.4)
  for (const x of [-1, 1]) {
    put(top, cylY(0.045, 0.045, 0.26), 0xd8c79c, x * 0.17, 0.01, 0.4)
    put(top, box(0.035, 0.32, 0.1), heavy ? IRON : OAK, x * 0.25, 0.01, 0.4)
    put(top, box(0.13, 0.22, 0.022), team, x * 0.165, 0.01, 0.462)
    const tip = [x * mix(0.62, 0.5, draw), mix(0.42, 0.12, draw)]
    const a = joint(top, x * 0.19, 0.01, 0.4)
    a.rotation.y = Math.atan2(tip[0] - x * 0.19, tip[1] - 0.4)
    const l = Math.hypot(tip[0] - x * 0.19, tip[1] - 0.4)
    put(a, rod(0.032, 0.02, l, 0, 7), DARK)
    const nz = mix(0.3, -0.36, draw)
    const c = joint(top, tip[0], 0.03, tip[1])
    c.rotation.y = Math.atan2(-tip[0], nz - tip[1])
    put(c, rod(0.009, 0.009, Math.hypot(tip[0], nz - tip[1]), 0, 5), 0xeee6d2)
  }
  if (draw === 1 || draw > 0.95) {
    put(top, rod(0.018, 0.018, 0.86, -0.36), 0xc9a56c, 0, 0.09, 0)
    put(top, coneZ(0.045, 0.14, 4), 0xdfe5ea, 0, 0.09, 0.56)
    for (const r of [0, PI / 2]) put(top, box(0.1, 0.01, 0.13), team, 0, 0.09, -0.28, 0, 0, r)
  }
  put(top, rod(0.03, 0.03, 0.34, -0.17, 8), DARK, 0, 0.02, -0.55, 0, PI / 2, 0)
  return g
}

// ---- trebuchet ----

const TREB = { pivot: 1.5, long: 1.55, short: 0.42 }
/** `u` = rozložení 0–1, `a` = úhel ramene: 0 vodorovně dozadu, kladný = zvednutý. */
function trebuchet(team, { u, a, sling, turn, loaded }) {
  const g = new THREE.Group()
  const h = mix(0.42, TREB.pivot, u)
  const foot = mix(0.72, 0.68, u)
  if (u < 0.95) for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) wheel(g, s * 0.42, z, 0.19 * (1 - u * 0.4), turn, { w: 0.08 })
  const y0 = mix(0.22, 0.05, u)
  kit(g, 11, (k) => {
    for (const s of [-1, 1]) {
      k.beam(s * 0.3, y0, -0.85, s * 0.3, y0, 0.85, 0.09, OAK)
      for (const z of [-1, 1]) k.beam(s * 0.3, y0, z * foot, s * 0.19, h, 0, 0.075, OAK)
      k.beam(s * 0.27, mix(y0, h, 0.42), -foot * 0.58, s * 0.27, mix(y0, h, 0.42), foot * 0.58, 0.05, DARK)
    }
    for (const z of [-0.8, 0, 0.8]) k.beam(-0.34, y0, z, 0.34, y0, z, 0.08, DARK)
    k.beam(-0.28, h, 0, 0.28, h, 0, 0.09, IRON, { geo: 'cyl' })
  })
  const arm = joint(g, 0, h + 0.02, 0)
  arm.rotation.x = PI + a // +z ramene míří dozadu
  const long = mix(1.0, TREB.long, u)
  put(arm, rod(0.062, 0.034, long, 0), PALE)
  put(arm, rod(0.062, 0.07, TREB.short, -TREB.short), PALE)
  for (const z of [0.2, 0.55, 0.9]) put(arm, rod(0.064 - z * 0.012, 0.064 - z * 0.012, 0.04, z * (long / 1.55)), IRON)
  if (u < 0.6) put(arm, box(0.2, 0.17, 0.34), team, 0, 0, 0.42)
  // protizávaží visí svisle, bedna v barvě hráče
  const w = joint(g, 0, h + 0.02 + sin(-a) * TREB.short, cos(a) * TREB.short)
  put(w, box(0.03, 0.16, 0.03), IRON, 0, -0.06, 0)
  const crate = joint(w, 0, -0.32, 0)
  crate.scale.setScalar(mix(0.7, 1, u))
  put(crate, box(0.34, 0.38, 0.36), 0x6d4a2b)
  for (const y of [-0.17, 0.17]) put(crate, box(0.37, 0.05, 0.39), IRON, 0, y, 0)
  put(crate, box(0.36, 0.2, 0.37), team)
  put(crate, box(0.1, 0.1, 0.385), CREAM)
  put(crate, box(0.375, 0.1, 0.1), CREAM)
  if (u > 0.9) {
    const tip = [h + 0.02 + sin(a) * long, -cos(a) * long]
    const end = sling(tip)
    const d = joint(g, 0, tip[0], tip[1])
    const [dy, dz] = [end[0] - tip[0], end[1] - tip[1]]
    d.rotation.x = -Math.atan2(dy, dz)
    for (const s of [-1, 1]) put(d, rod(0.009, 0.009, Math.hypot(dy, dz), 0, 5), 0xd8c79c, s * 0.02, 0, 0)
    put(g, ball(0.07, 1, 0.5, 1), LEATHER, 0, end[0], end[1])
    if (loaded) put(g, ball(0.1, 1, 0.95, 1), 0x9a958a, 0, end[0] + 0.05, end[1])
  }
  // praporek na vrcholu
  if (u > 0.5) {
    const f = joint(g, 0.19, h + 0.04, 0)
    put(f, cylY(0.012, 0.012, 0.36, 6), DARK, 0, 0.18, 0)
    put(f, plate(0.01, 0, 0.0, -0.3, 0.05, -0.2, 0.11, -0.3, 0.17, 0, 0.18), team, 0, 0.18, 0, 0, PI / 2, 0)
  }
  return g
}
const COCKED = -0.98
const onGround = (tip) => [0.05, tip[1] + 0.75]
/** Úhel ramene a praku během výstřelu. */
function release(t) {
  if (t < 0.1) return { a: COCKED, sling: onGround, loaded: true }
  if (t < 0.4) {
    const k = (t - 0.1) / 0.3
    const a = mix(COCKED, 1.75, Math.pow(k, 1.7))
    // prak se opožďuje za ramenem a nakonec ho předběhne
    const s = mix(PI + 0.2, -0.6, Math.pow(k, 1.4))
    return { a, loaded: k < 0.8, sling: (tip) => [max(0.05, tip[0] + sin(PI - s) * 0.1 - cos(s + PI) * -0.6 * (1 - k) + 0.55 * k * k), tip[1] + mix(0.7, 0.45, k)] }
  }
  if (t < 0.6) return { a: 1.75 + sin((t - 0.4) * 5 * PI) * 0.14, loaded: false, sling: (tip) => [tip[0] - 0.5, tip[1] + 0.3] }
  const k = smooth((t - 0.6) / 0.38)
  return { a: mix(1.75, COCKED, k), loaded: t > 0.95, sling: (tip) => [max(0.05, tip[0] - 0.6), tip[1] + mix(0.15, 0.4, k)] }
}
const TREB_BOX = crop(200, 330, 290, 140)
const packed = { u: 0, a: 0.05, loaded: false }
const trebuchets = {
  trebuchet: {
    // idle a walk = složený, unpack = rozkládání (sbalení je totéž pozpátku), ready = rozložený
    anims: {
      idle: { frames: 1, time: 1 },
      walk: { frames: 4, time: cycle((2 * PI * 0.19 * 1.1) / SPOKES, 0.8) },
      unpack: { frames: 8, time: 1.8, once: true },
      ready: { frames: 1, time: 1 },
      fight: { frames: 12, time: 2.6, hit: 0.34 },
      die: { frames: 5, time: 0.8, once: true },
    },
    box: TREB_BOX,
    reach: 3.4,
    build(team, anim, t, dir) {
      const sling = onGround
      const state =
        anim === 'fight' ? { u: 1, ...release(t) }
        : anim === 'unpack' ? { u: smooth(t), a: t < 0.75 ? 0.05 : mix(0.05, COCKED, smooth((t - 0.75) / 0.25)), loaded: t > 0.98, sling }
        : anim === 'ready' || anim === 'die' ? { u: 1, a: COCKED, loaded: true, sling }
        : packed
      const g = trebuchet(team, { turn: anim === 'walk' ? (t * 2 * PI) / SPOKES : 0.2, ...state })
      if (anim === 'die') wreck(g, t, 8)
      return finish(g, dir, 1.1)
    },
  },
}

// ---- děla ----

function cannon(team, { anim, t, turn }, big) {
  const g = new THREE.Group()
  const kick = anim === 'fight' && t >= 0.1 ? -0.2 * Math.pow(1 - clamp((t - 0.1) / 0.6), 2) * (t < 0.18 ? 0.8 : 1) : 0
  const c = joint(g, 0, 0, kick)
  const r = big ? 0.3 : 0.26
  for (const s of [-1, 1]) wheel(c, s * (big ? 0.32 : 0.27), 0.05, r, turn + kick / r, { w: 0.08 })
  kit(c, 12, (k) => {
    for (const s of [-1, 1]) k.beam(s * 0.13, r + 0.06, 0.28, s * 0.09, 0.07, -0.85, 0.09, 0x7a5230, { t2: 0.07 })
    k.beam(-0.3, r, 0.05, 0.3, r, 0.05, 0.06, DARK)
    k.beam(-0.13, 0.12, -0.74, 0.13, 0.12, -0.74, 0.06, DARK)
  })
  const b = joint(c, 0, r + 0.15, 0.02)
  b.rotation.x = big ? -0.2 : -0.1
  const metal = big ? 0xb07a35 : 0x4f545b
  const bands = big ? 0xd8a852 : 0x363a3f
  const [r0, r1, len] = big ? [0.16, 0.135, 1.0] : [0.12, 0.09, 0.98]
  put(b, rod(r0, r1, len, -0.38, 14), metal)
  put(b, ball(r0, 1, 1, 0.8), metal, 0, 0, -0.38)
  put(b, ball(0.045), bands, 0, 0, -0.38 - r0 * 0.85)
  for (const z of [-0.36, -0.1, 0.2, len - 0.45]) put(b, rod(mix(r0, r1, (z + 0.38) / len) + 0.018, mix(r0, r1, (z + 0.38) / len) + 0.018, 0.05, z, 14), bands)
  put(b, rod(r1 + 0.03, r1 + 0.03, 0.07, len - 0.44, 14), bands)
  put(b, disc(r1 * 0.68, 0.02, 14), 0x0e0e10, 0, 0, len - 0.365)
  if (big) {
    // dřevěná pavéza s barvou hráče
    for (const s of [-1, 1]) {
      const p = joint(c, s * 0.36, 0.02, 0.36)
      p.rotation.y = s * 0.14
      kit(p, 13, (k) => plank(k, 0.36, 0.86, PALE, 0.09))
      put(p, box(0.26, 0.4, 0.02), team, 0, 0.5, 0.032)
      put(p, box(0.06, 0.34, 0.024), CREAM, 0, 0.5, 0.034)
      put(p, box(0.2, 0.06, 0.024), CREAM, 0, 0.55, 0.034)
    }
  } else {
    // látka přes lafetu a prapor
    put(c, box(0.29, 0.035, 0.34), team, 0, 0.24, -0.42, 0.36, 0, 0)
    for (const s of [-1, 1]) put(c, box(0.02, 0.16, 0.34), team, s * 0.145, 0.19, -0.42, 0.36, 0, 0)
    const f = joint(c, -0.13, 0.12, -0.72)
    put(f, cylY(0.012, 0.012, 0.75, 6), DARK, 0, 0.36, 0)
    put(f, plate(0.01, 0, 0, -0.32, 0.03, -0.22, 0.1, -0.32, 0.19, 0, 0.21), team, 0, 0.5, 0, 0, PI / 2, 0)
  }
  // koule u lafety
  for (const [x, y, z] of [[-0.06, 0.055, -0.98], [0.06, 0.055, -0.98], [0, 0.055, -1.08], [0, 0.15, -1.01]]) put(g, ball(0.055), 0x34373c, x + 0.32, y, z + 0.35)
  if (anim === 'fight' && t >= 0.1 && t < 0.6) G.blast(joint(b, 0, 0, len - 0.36), (t - 0.1) / 0.5, big ? 2.5 : 2.1)
  return g
}

// ---- vozy s koňmi ----

/** Vůz s párem koní vpředu. `body(barva, { anim, t })` postaví korbu na podvozku. */
const wagon = ({ body, speed, stride, r = 0.22, time, hit, coats, gait = 'trot', charge = 0, len = 1.5 }) => ({
  anims: { idle: { frames: 4, time: 3 }, walk: { frames: 8, time: cycle(stride, speed) }, fight: { frames: 8, time, hit }, die: { frames: 6, time: 0.9, once: true } },
  box: BOX.ship,
  reach: 2.8,
  build(team, anim, t, dir) {
    const root = new THREE.Group()
    const push = charge && anim === 'fight' ? charge * (t < 0.3 ? -0.35 * smooth(t / 0.3) : t < 0.5 ? mix(-0.35, 1, Math.pow((t - 0.3) / 0.2, 1.4)) : 1 - smooth((t - 0.5) / 0.5)) : 0
    const g = joint(root, 0, 0, -0.62 + push)
    const turn = anim === 'walk' ? t * roll(stride, r) : push / r
    const cart = joint(g)
    for (const s of [-1, 1]) for (const z of [-len * 0.33, len * 0.33]) wheel(cart, s * 0.34, z, r, turn, { w: 0.07 })
    body(joint(cart, 0, anim === 'walk' ? Math.abs(sin(t * 2 * PI)) * 0.01 : 0, 0), team, { anim, t })
    kit(cart, 15, (k) => {
      k.beam(0, 0.32, len / 2 - 0.1, 0, 0.55, len / 2 + 1.15, 0.045, OAK)
      k.beam(-0.3, 0.36, len / 2 + 0.12, 0.3, 0.36, len / 2 + 0.12, 0.04, DARK)
    })
    if (anim === 'die') {
      const s = smooth(t)
      // kola odlétnou a korba se převrátí na bok
      const [wheels, rest] = [cart.children.slice(0, 4), cart.children.slice(4)]
      wheels.forEach((o, i) => {
        o.position.x *= 1 + s * 0.9
        o.position.y = mix(r, 0.04, s)
        o.position.z += s * (i % 2 ? 0.2 : -0.15)
        o.rotation.z = (i < 2 ? 1 : -1) * s * 1.4
      })
      for (const o of rest) {
        o.rotation.z = -s * 1.25
        o.position.set(-s * 0.3, s * 0.12, -s * 0.05)
      }
    }
    for (const side of [-1, 1]) {
      const q = horse(coats[side < 0 ? 0 : 1])
      // chomout a postraňky
      put(q.neck, ring(0.15, 0.028), LEATHER, 0, 0.02, 0.03, -0.55, 0, 0).scale.y = 1.35
      put(q.body, box(0.36, 0.05, 0.05), LEATHER, 0, 0.9, 0.05)
      loft(q.body, [[0.8, -0.24, 0.11, 0.13], [0.79, -0.1, 0.17, 0.15], [0.79, 0.06, 0.172, 0.15], [0.8, 0.18, 0.12, 0.13]], team, { amount: 0.05 })
      if (anim === 'walk') go(q, t + side * 0.06, { stride, gait })
      else if (anim === 'die') fall(q, t, { r: 0.16, h: 0.5 })
      else rest(q, t)
      if (charge && anim === 'fight') {
        const k = sin(clamp((t - 0.15) / 0.5) * PI)
        q.body.rotation.x = -k * 0.32
        q.body.position.y += k * 0.1
      }
      const o = joint(g, side * 0.21, 0, len / 2 + 0.68)
      o.add(q.root)
      if (anim === 'die' && side > 0) o.scale.x = -1
      o.scale.multiplyScalar(0.92)
    }
    return finish(root, dir)
  },
})

function warWagon(g, team, { anim, t }, elite) {
  const [w, l] = [0.6, 1.5]
  kit(g, 16, (k) => {
    k.add('box', 0, 0.36, 0, w, 0.06, l, DARK)
    // vysoké bočnice se střílnami, vpředu a vzadu nižší
    for (const s of [-1, 1])
      k.at((s * w) / 2, 0.36, 0, (s * PI) / 2, () => {
        plank(k, l, 0.62, elite ? 0x74492a : 0x94683c, 0.1)
        k.add('box', 0, 0.63, 0.012, l + 0.03, 0.06, 0.05, DARK)
        k.add('box', 0, 0.05, 0.014, l + 0.03, 0.06, 0.05, DARK)
        for (const x of [-0.45, 0, 0.45]) k.add('box', x, 0.4, 0.02, 0.09, 0.13, 0.02, 0x17130f, { vary: 0 })
        if (elite) for (const x of [-0.7, -0.225, 0.225, 0.7]) k.add('box', x, 0.33, 0.02, 0.05, 0.62, 0.025, IRON)
        // spuštěné prkno mezi koly
        k.at(0, -0.24, 0.02, 0, () => plank(k, 0.62, 0.2, 0x7a5433, 0.1))
      })
    for (const z of [-1, 1]) k.at(0, 0.36, (z * l) / 2, z > 0 ? 0 : PI, () => plank(k, w, 0.42, 0x7a5433, 0.09))
  })
  // plachta s kalichem v barvě hráče na bocích
  for (const s of [-1, 1]) {
    put(g, box(0.016, 0.22, 1.5), team, s * (w / 2 + 0.03), 0.62 - 0.12, 0)
    for (const z of [-0.45, 0, 0.45]) {
      put(g, box(0.02, 0.05, 0.1), GOLD, s * (w / 2 + 0.034), 0.55, z)
      put(g, box(0.02, 0.07, 0.024), GOLD, s * (w / 2 + 0.034), 0.5, z)
      put(g, box(0.02, 0.02, 0.07), GOLD, s * (w / 2 + 0.034), 0.46, z)
    }
  }
  // posádka: helmy a pušky nad bočnicí
  const shots = elite ? [[-1, -0.5], [1, -0.2], [-1, 0.1], [1, 0.42]] : [[-1, -0.35], [1, 0.0], [-1, 0.35]]
  shots.forEach(([s, z], i) => {
    const m = joint(g, s * 0.1, 0.5, z)
    m.rotation.y = anim === 'fight' ? s * 0.25 : s * 0.5
    put(m, lathe(0.14, 0.12, 0.13, 0.35, 0.06, 0.42), i % 2 ? 0x8a7650 : team)
    put(m, ball(0.07, 0.92, 1.1, 1), G.SKIN, 0, 0.48, 0.01)
    put(m, lathe(0.13, 0.5, 0.125, 0.513, 0.085, 0.53, 0.075, 0.57, 0, 0.61), STEEL)
    const gun = joint(m, -0.08, 0.4, 0.1)
    gun.rotation.x = anim === 'fight' ? 0.0 : -0.6
    put(gun, rod(0.017, 0.017, 0.4, -0.2), OAK)
    put(gun, rod(0.028, 0.032, 0.3, 0.1), 0x4b4f55)
    const at = 0.1 + i * 0.1
    if (anim === 'fight' && t >= at && t < at + 0.35) G.blast(joint(gun, 0, 0, 0.42), (t - at) / 0.35, 1.1, 4 + i)
  })
  // korouhev
  const f = joint(g, 0, 0.4, -0.68)
  put(f, cylY(0.016, 0.016, 1.35, 6), DARK, 0, 0.67, 0)
  sheet(f, 8, 1, (i, j) => [sin(i * 0.9 + (anim === 'walk' ? t * 2 * PI : 0)) * 0.03, 1.32 - j * (0.34 - i * 0.012) - i * 0.005, -i * 0.075], () => team)
  sheet(f, 2, 1, (i, j) => [sin((i + 2.5) * 0.9 + (anim === 'walk' ? t * 2 * PI : 0)) * 0.03 + 0.012, 1.22 - j * 0.13, -0.18 - i * 0.07], () => GOLD)
}

/** Šalina: krytý vůz s okny, plošinou, zvonkem a cedulí s číslem linky. */
function tram(g, team, { anim, t }, elite) {
  const [w, l] = [0.6, 1.5]
  const cream = 0xf0e4c0
  put(g, box(w * 0.92, 0.08, l * 1.02), DARK, 0, 0.36, 0)
  const cab = l * 0.78
  // spodek v barvě hráče, pás oken, krémové sloupky
  put(g, box(w, 0.3, cab), team, 0, 0.54, 0)
  for (const y of [0.42, 0.69]) put(g, box(w + 0.024, 0.032, cab + 0.024), elite ? GOLD : cream, 0, y, 0)
  put(g, box(w * 0.94, 0.3, cab * 0.985), 0x35505c, 0, 0.85, 0)
  const n = 5
  for (const s of [-1, 1]) {
    for (let i = 0; i <= n; i++) put(g, box(0.034, 0.32, 0.05), cream, (s * w) / 2 - s * 0.008, 0.85, (i / n - 0.5) * (cab - 0.05))
    // hlavy cestujících za sklem
    for (const z of [-0.36, -0.12, 0.12, 0.36]) put(g, ball(0.055, 0.5, 1, 1), G.SKIN, s * 0.268, 0.79, z)
    for (const z of [-0.36, 0.12]) put(g, ball(0.058, 0.5, 0.6, 1), z > 0 ? 0x4a2f1a : 0x8a5226, s * 0.268, 0.825, z)
    put(g, disc(0.075, 0.016, 16), elite ? GOLD : cream, (s * w) / 2 + 0.004, 0.55, 0, 0, PI / 2, 0)
  }
  for (const s of [-1, 1]) for (const x of [-1, 0, 1]) put(g, box(0.05, 0.32, 0.034), cream, x * (w / 2 - 0.03), 0.85, (s * cab) / 2)
  put(g, box(w + 0.03, 0.08, cab + 0.03), cream, 0, 1.03, 0)
  // oblá střecha nad plošinami, světlík
  loft(g, [[1.06, -l / 2 - 0.05, w * 0.46, 0.04], [1.075, -l / 2 + 0.02, w * 0.56, 0.085], [1.08, 0, w * 0.57, 0.1], [1.075, l / 2 - 0.02, w * 0.56, 0.085], [1.06, l / 2 + 0.05, w * 0.46, 0.04]], elite ? 0x6b7178 : 0x8d8672, { amount: 0.04, seg: 16 })
  put(g, box(w * 0.5, 0.1, cab * 0.8), cream, 0, 1.18, 0)
  put(g, box(w * 0.56, 0.03, cab * 0.86), team, 0, 1.24, 0)
  for (const z of [-1, 1]) for (const s of [-1, 1]) put(g, cylY(0.016, 0.016, 0.68, 6), GOLD, s * 0.25, 0.72, (z * l) / 2 - z * 0.01)
  for (const s of [-1, 1]) put(g, box(w * 0.92, 0.17, 0.02), team, 0, 0.5, (s * l) / 2)
  // cedule s jedničkou nad oběma čely, čitelná z obou stran
  for (const s of [-1, 1]) {
    const b = joint(g, 0, 1.24, s * (l / 2 - 0.02))
    put(b, disc(0.17, 0.03, 20), elite ? GOLD : DARK)
    put(b, disc(0.15, 0.034, 20), 0xfffbe8)
    for (const back of [0, PI]) {
      const face = joint(b, 0, 0, 0)
      face.rotation.set(0, back, 0)
      put(face, box(0.036, 0.19, 0.006), 0x1c1a18, 0, 0, 0.018)
      put(face, box(0.036, 0.09, 0.006), 0x1c1a18, -0.03, 0.055, 0.018, 0, 0, -0.75)
      if (elite) put(face, box(0.11, 0.028, 0.006), 0x1c1a18, 0, -0.09, 0.018)
    }
  }
  // zvonek se při rozjezdu houpe
  const bell = joint(g, 0.2, 1.36, l / 2 - 0.1)
  bell.rotation.z = anim === 'walk' || anim === 'fight' ? sin(t * 4 * PI) * 0.6 : 0
  put(bell, lathe(0.085, -0.13, 0.062, -0.09, 0.05, -0.03, 0, 0), 0xf0c04a)
  put(bell, ball(0.022), IRON, 0, -0.135, 0)
  put(g, cylY(0.012, 0.012, 0.26, 6), DARK, 0.2, 1.25, l / 2 - 0.1)
  // kočí
  const d = joint(g, -0.08, 0.4, l / 2 - 0.13)
  put(d, lathe(0.13, 0.1, 0.12, 0.36, 0.05, 0.45), 0x34414f)
  put(d, ball(0.066, 0.92, 1.1, 1), G.SKIN, 0, 0.52, 0.02)
  put(d, lathe(0.1, 0.55, 0.078, 0.56, 0.085, 0.62, 0, 0.63), 0x2b3540)
  if (elite) for (const s of [-1, 1]) put(g, plate(0.02, 0, 0, 0.36, 0, 0.18, 0.2), STEEL, s * 0.16 - 0.18, 0.28, l / 2 + 0.05, 1.1, 0, 0)
}

const line = (ids, make) => Object.fromEntries(ids.map((id, i) => [id, make(i)]))
export const MACHINES = {
  ...line(['batteringRam', 'cappedRam', 'siegeRam'], (n) => machine({ speed: 0.6, time: 1.8, hit: 0.5, model: (team, c) => ram(team, c, n), scale: 1 + n * 0.05 })),
  ...line(['mangonel', 'onager', 'siegeOnager'], (n) => machine({ speed: 0.6, r: 0.18, time: 2.4, hit: 0.2, model: (team, c) => mangonel(team, c, n), scale: 1 + n * 0.08 })),
  ...line(['scorpion', 'heavyScorpion'], (n) => machine({ speed: 0.65, r: 0.24, time: 1.6, hit: 0.2, model: (team, c) => scorpion(team, c, n) })),
  ...line(['bombardCannon', 'houfnice'], (n) => machine({ speed: 0.7, r: n ? 0.3 : 0.26, time: 2.2, hit: 0.1, model: (team, c) => cannon(team, c, n) })),
  ...trebuchets,
  ...line(['hussiteWagon', 'eliteHussiteWagon'], (n) => wagon({ speed: 0.8, stride: 1.5, gait: 'walk', time: 1.73, hit: 0.15, coats: ['bay', 'dun'], body: (g, team, c) => warWagon(g, team, c, n) })),
  ...line(['salina', 'eliteSalina'], (n) => wagon({ speed: 1.2 + n * 0.05, stride: 2.0, time: 1, hit: 0.5, charge: 0.3, coats: n ? ['white', 'white'] : ['chestnut', 'bay'], body: (g, team, c) => tram(g, team, c, n) })),
}
