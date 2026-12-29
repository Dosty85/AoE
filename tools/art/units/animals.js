import * as THREE from 'three'
import * as G from './gear.js'
import { abs, ball, box, clamp, cone, coneZ, cylY, finish, joint, kit, limb, loft, max, mix, PI, put, ring, sin, cos, smooth } from './rig.js'
import { beast, fall, go, REST, stand } from './beasts.js'
import { rng } from '../studio.js'
import { crop, cycle } from './unit.js'

// Zvířata, hejno ryb a brněnský drak.

const SMALL = crop(85, 120, 100, 65)

const eyes = (h, x, y, z, r = 0.012) => { for (const s of [-1, 1]) put(h, ball(r), 0x14110f, s * x, y, z) }
const ears = (h, color, x, y, z, len, tilt = 0.7) => { for (const s of [-1, 1]) put(h, ball(1, len * 0.3, len / 2, len * 0.16), color, s * x, y, z, -0.2, 0, -s * tilt) }

function sheep(team) {
  const wool = 0xe9e1cd
  const face = 0x3a322b
  const q = beast({
    color: wool, faceColor: face, hoof: 0x241d18, fur: 0.12,
    body: [[0.34, -0.31, 0.05, 0.06], [0.345, -0.25, 0.125, 0.125], [0.35, -0.1, 0.155, 0.15], [0.35, 0.08, 0.15, 0.15], [0.36, 0.2, 0.115, 0.125], [0.37, 0.27, 0.04, 0.05]],
    neck: { at: [0.4, 0.2], rings: [[-0.04, -0.02, 0.085, 0.1], [0.04, 0.05, 0.075, 0.085], [0.09, 0.09, 0.05, 0.05]] },
    head: { at: [0.08, 0.1], rings: [[0.03, -0.03, 0.035, 0.035], [0.015, 0.03, 0.05, 0.052], [-0.03, 0.1, 0.036, 0.04], [-0.05, 0.135, 0.02, 0.022]] },
    legs: [{ x: 0.075, y: 0.3, z: 0.15, l: [0.14, 0.14], r: [0.035, 0.022, 0.018], hoof: 0.03, color: face }, { x: 0.08, y: 0.31, z: -0.2, l: [0.15, 0.15], r: [0.04, 0.022, 0.018], hoof: 0.03, back: true, color: face }],
  })
  const r = rng(6)
  for (let i = 0; i < 64; i++) {
    const a = r(-0.5, PI + 0.5)
    const z = r(-0.28, 0.2)
    const k = Math.sqrt(1 - Math.pow(z / 0.34, 2))
    put(q.body, ball(1), r.pick([0xf2ebd9, 0xe3d9c2, 0xd8cdb4, 0xece4d1]), cos(a) * 0.145 * k, 0.355 + sin(a) * 0.145 * k, z).scale.setScalar(r(0.032, 0.05))
  }
  for (let i = 0; i < 7; i++) put(q.head, ball(0.028), 0xece4d1, r.around(0.03), 0.055 + r(0.012), r.around(0.03) - 0.01)
  ears(q.head, face, 0.065, 0.03, 0, 0.075, 1.35)
  eyes(q.head, 0.043, 0.025, 0.045, 0.009)
  put(q.body, ball(0.035, 0.8, 1.3, 0.8), wool, 0, 0.34, -0.32)
  // obojek se zvoncem ukazuje, čí ovce je
  put(q.neck, ring(0.082, 0.021), team, 0, 0.035, 0.05, -0.75, 0, 0)
  put(q.neck, ball(0.026), G.GOLD, 0, -0.03, 0.115)
  return q
}

function deer() {
  const coat = 0xa06a3a
  const pale = 0xe6d3b0
  const q = beast({
    color: coat, tint: (y) => (y < 0.5 ? pale : coat), hoof: 0x2a211b,
    body: [[0.62, -0.38, 0.03, 0.04], [0.62, -0.34, 0.08, 0.1], [0.61, -0.22, 0.112, 0.135], [0.59, -0.04, 0.108, 0.13], [0.6, 0.14, 0.112, 0.145], [0.63, 0.27, 0.08, 0.11], [0.65, 0.32, 0.03, 0.04]],
    neck: { at: [0.67, 0.24], rings: [[-0.05, -0.02, 0.068, 0.12], [0.07, 0.05, 0.05, 0.085], [0.19, 0.1, 0.04, 0.06], [0.26, 0.12, 0.03, 0.04]] },
    head: { at: [0.24, 0.12], rings: [[0.03, -0.045, 0.03, 0.035], [0.022, 0.01, 0.043, 0.052], [-0.015, 0.075, 0.032, 0.038], [-0.05, 0.14, 0.023, 0.026], [-0.06, 0.16, 0.012, 0.014]] },
    legs: [{ x: 0.065, y: 0.57, z: 0.2, l: [0.27, 0.27], r: [0.045, 0.02, 0.014], hoof: 0.035, haunch: [0.04, 0.1, 0.06] }, { x: 0.07, y: 0.6, z: -0.26, l: [0.3, 0.3], r: [0.055, 0.021, 0.014], hoof: 0.035, haunch: [0.05, 0.12, 0.085], back: true }],
  })
  ears(q.head, coat, 0.06, 0.055, -0.02, 0.1, 1.1)
  eyes(q.head, 0.037, 0.025, 0.035, 0.01)
  put(q.head, ball(0.013), 0x17120f, 0, -0.05, 0.16)
  put(q.body, ball(0.035, 0.9, 1.4, 0.6), 0xf4ead4, 0, 0.64, -0.39)
  // paroží
  const horn = 0xcdb68a
  for (const s of [-1, 1]) {
    const a = joint(q.head, s * 0.025, 0.06, -0.015)
    a.rotation.set(-0.45, 0, -s * 0.42)
    put(a, cylY(0.008, 0.014, 0.2, 6), horn, 0, 0.1, 0)
    const b = joint(a, 0, 0.19, 0)
    b.rotation.set(0.35, 0, s * 0.35)
    put(b, cylY(0.005, 0.009, 0.17, 6), horn, 0, 0.08, 0)
    for (const [p, y, x] of [[a, 0.06, 1.1], [a, 0.14, 0.9], [b, 0.05, 1.0]]) put(joint(p, 0, y, 0), limb(0.009, 0.004, 0.11), horn, 0, 0, 0, PI - x, 0, 0)
  }
  return q
}

function boar() {
  const coat = 0x4a382a
  const q = beast({
    color: coat, fur: 0.25, hoof: 0x1d1714,
    body: [[0.4, -0.4, 0.04, 0.05], [0.4, -0.35, 0.1, 0.12], [0.41, -0.2, 0.135, 0.165], [0.42, 0.02, 0.15, 0.185], [0.45, 0.2, 0.15, 0.2], [0.45, 0.33, 0.1, 0.14], [0.44, 0.38, 0.04, 0.06]],
    neck: { at: [0.44, 0.3], rings: [[0.0, -0.06, 0.125, 0.165], [-0.01, 0.05, 0.1, 0.13], [-0.03, 0.12, 0.07, 0.09]] },
    head: { at: [-0.02, 0.1], rings: [[0.01, -0.05, 0.08, 0.1], [-0.01, 0.05, 0.075, 0.085], [-0.05, 0.15, 0.048, 0.05], [-0.08, 0.24, 0.04, 0.042], [-0.085, 0.27, 0.038, 0.04]] },
    legs: [{ x: 0.08, y: 0.36, z: 0.2, l: [0.17, 0.16], r: [0.055, 0.028, 0.02], hoof: 0.035 }, { x: 0.08, y: 0.36, z: -0.26, l: [0.18, 0.16], r: [0.06, 0.028, 0.02], hoof: 0.035, haunch: [0.055, 0.11, 0.09], back: true }],
  })
  put(q.head, ball(0.036, 1, 1, 0.35), 0x8a6250, 0, -0.085, 0.275)
  for (const s of [-1, 1]) {
    put(q.head, cone(0.013, 0.09, 6), 0xf2ead2, s * 0.052, -0.045, 0.22, 0.2, 0, -s * 0.5)
    put(q.head, cone(0.03, 0.09, 5), coat, s * 0.06, 0.095, -0.0, -0.3, 0, -s * 0.35)
  }
  eyes(q.head, 0.062, 0.03, 0.1, 0.01)
  // štětiny na hřbetě
  const r = rng(4)
  for (let i = 0; i < 34; i++) {
    const z = mix(-0.32, 0.36, i / 33)
    put(q.body, cone(0.014, 0.1, 4), r.pick([0x2b2019, 0x382a1f, 0x5b4634]), r.around(0.025), 0.42 + 0.18 * cos((z - 0.12) * 1.9) + 0.02, z, -0.5 + r.around(0.2), 0, r.around(0.25))
  }
  put(q.body, limb(0.012, 0.007, 0.16), coat, 0, 0.46, -0.4, 0.3, 0, 0)
  return q
}

function wolf() {
  const coat = 0x6d6a64
  const pale = 0xb9b0a0
  const q = beast({
    color: coat, fur: 0.09, hoof: 0x4b4842, tint: (y) => (y < 0.4 ? pale : y > 0.55 ? 0x4c4a46 : coat),
    body: [[0.5, -0.36, 0.03, 0.04], [0.5, -0.31, 0.07, 0.085], [0.495, -0.18, 0.085, 0.105], [0.48, 0, 0.095, 0.125], [0.49, 0.17, 0.105, 0.145], [0.52, 0.28, 0.07, 0.09], [0.53, 0.32, 0.03, 0.04]],
    neck: { at: [0.54, 0.23], rings: [[-0.05, -0.02, 0.09, 0.13], [0.03, 0.07, 0.075, 0.1], [0.08, 0.13, 0.05, 0.06]] },
    head: { at: [0.07, 0.13], rings: [[0.02, -0.05, 0.045, 0.05], [0.015, 0.02, 0.058, 0.055], [-0.01, 0.085, 0.034, 0.036], [-0.025, 0.16, 0.025, 0.026], [-0.028, 0.18, 0.014, 0.015]] },
    legs: [{ x: 0.06, y: 0.46, z: 0.19, l: [0.21, 0.21], r: [0.042, 0.022, 0.017], hoof: 0.035, sock: pale }, { x: 0.06, y: 0.47, z: -0.24, l: [0.23, 0.22], r: [0.05, 0.022, 0.017], hoof: 0.035, sock: pale, haunch: [0.045, 0.11, 0.08], back: true }],
  })
  for (const s of [-1, 1]) put(q.head, cone(0.022, 0.07, 5), 0x4c4a46, s * 0.036, 0.085, -0.015, -0.15, 0, -s * 0.15)
  for (const s of [-1, 1]) put(q.head, ball(0.009), 0xf2c030, s * 0.037, 0.032, 0.062)
  put(q.head, ball(0.012), 0x12100f, 0, -0.018, 0.182)
  q.jaw = joint(q.head, 0, -0.02, 0.05)
  put(q.jaw, box(0.034, 0.016, 0.11), pale, 0, -0.018, 0.055)
  put(q.jaw, box(0.022, 0.012, 0.09), 0xa8402c, 0, -0.008, 0.055)
  q.tail = joint(q.body, 0, 0.53, -0.34)
  loft(q.tail, [[0.0, 0.02, 0.018, 0.018], [-0.06, -0.09, 0.036, 0.038], [-0.17, -0.17, 0.042, 0.045], [-0.28, -0.2, 0.01, 0.012]], 0x5a5751, { amount: 0.22, seg: 8 })
  return q
}

/** Zvíře do registru: `graze` = hlava k zemi, `bite` = výpad hlavou. */
const animal = ({ model, speed, stride, gait = 'trot', time = 0.9, graze, bite, r, h, once = 0.7, box = SMALL }) => ({
  anims: {
    idle: { frames: 4, time: 3 },
    walk: { frames: 8, time: cycle(stride, speed) },
    ...(graze && { graze: { frames: 6, time: 2.4 } }),
    ...(bite && { fight: { frames: 8, time, hit: 0.45 } }),
    die: { frames: 6, time: once, once: true },
  },
  box,
  reach: 1.5,
  build(team, anim, t, dir) {
    const q = model(team)
    const a = sin(t * 2 * PI)
    if (anim === 'walk') go(q, t, { stride, gait })
    else if (anim === 'die') fall(q, t, { r, h })
    else {
      stand(q, REST)
      q.neck.rotation.x = a * 0.04
      q.head.rotation.y = a * 0.16
      if (anim === 'graze') {
        q.neck.rotation.x = graze[0] + a * 0.06
        q.head.rotation.x = graze[1] + sin(t * 6 * PI) * 0.08
      }
      if (anim === 'fight') bite(q, t < 0.3 ? -smooth(t / 0.3) : t < 0.45 ? mix(-1, 1, Math.pow((t - 0.3) / 0.15, 1.5)) : 1 - smooth((t - 0.45) / 0.5))
    }
    return finish(q.root, dir)
  },
})

// ---- krocan ----

function turkey() {
  const q = beast({
    color: 0x3b2c22, fur: 0.3, hoof: 0xc98a4a, faceColor: 0xc8452a,
    body: [[0.26, -0.17, 0.03, 0.04], [0.25, -0.1, 0.085, 0.09], [0.24, 0.02, 0.105, 0.115], [0.26, 0.12, 0.07, 0.08], [0.27, 0.16, 0.02, 0.03]],
    neck: { at: [0.3, 0.1], rings: [[-0.02, -0.01, 0.045, 0.055], [0.06, 0.04, 0.026, 0.03], [0.14, 0.045, 0.02, 0.022]] },
    head: { at: [0.15, 0.045], rings: [[0.0, -0.025, 0.018, 0.018], [0.0, 0.01, 0.027, 0.028], [-0.01, 0.04, 0.012, 0.014]] },
    legs: [{ x: 0.045, y: 0.2, z: 0.0, l: [0.09, 0.09], r: [0.024, 0.01, 0.009], hoof: 0.02, sock: 0xc98a4a }],
  })
  put(q.head, coneZ(0.011, 0.05), 0xe0b050, 0, -0.005, 0.06)
  put(q.head, ball(0.014, 0.8, 2, 0.8), 0xc8301a, 0, -0.035, 0.04)
  G.feathers(joint(q.body, 0, 0.27, -0.12), [0x5a3c26, 0x3b2c22, 0x8a5a30], { n: 11, len: 0.24, spread: 3.3, y: 0, z: 0, tilt: -0.35, wide: 0.06 })
  for (const s of [-1, 1]) put(q.body, ball(1, 0.03, 0.07, 0.12), 0x5a3c26, s * 0.095, 0.25, -0.02, 0.2, 0, 0)
  return q
}

// ---- hejno ----

const shoal = {
  anims: { idle: { frames: 8, time: 2.4 } },
  box: crop(75, 75, 65, 50),
  reach: 1,
  ground: false,
  build(_, __, t, dir) {
    const g = new THREE.Group()
    const r = rng(17)
    const fish = (parent, s, color, bend) => {
      const o = joint(parent)
      o.scale.setScalar(s)
      loft(o, [[0, 0.2, 0.012, 0.015], [0, 0.13, 0.04, 0.055], [0.005, 0.02, 0.05, 0.075], [0, -0.1, 0.03, 0.045], [0, -0.17, 0.01, 0.016]], color, { amount: 0.1, seg: 10, tint: (y) => (y > 0.03 ? 0x4c7482 : 0xb7cdd2) })
      const tail = joint(o, 0, 0, -0.16)
      tail.rotation.y = bend
      for (const k of [-1, 1]) put(tail, ball(1, 0.008, 0.055, 0.03), 0x5e8794, 0, k * 0.035, -0.045, k * 0.6, 0, 0)
      put(o, ball(1, 0.007, 0.045, 0.045), 0x5e8794, 0, 0.075, 0.0, -0.4, 0, 0)
      return o
    }
    // ryby krouží těsně pod hladinou, nad ní jsou vidět hřbety
    for (let i = 0; i < 6; i++) {
      const a = (i / 6 + r.around(0.05) + t / 6) * 2 * PI
      const d = 0.34 + (i % 2) * 0.17
      const o = fish(g, 0.8, 0x8fb0ba, sin(t * 4 * PI + i) * 0.5)
      o.position.set(cos(a) * d, -0.015, sin(a) * d)
      o.rotation.y = -a
    }
    // jedna vyskočí
    const k = clamp((t - 0.1) / 0.6)
    if (k > 0 && k < 1) {
      const o = fish(g, 1.1, 0x9fc0c8, sin(t * 8 * PI) * 0.6)
      o.position.set(mix(-0.28, 0.28, k), sin(k * PI) * 0.42 - 0.02, 0.05)
      o.rotation.set(0, PI / 2, 0)
      o.rotateX(mix(-1.0, 1.0, k))
    }
    // kola a stříkance
    for (const [x, age] of [[-0.28, t - 0.1], [0.28, t - 0.7]]) {
      const s = ((age % 1) + 1) % 1
      if (s < 0.45) for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 2 * PI
        put(g, ball(1), 0xe4f1f0, x + cos(a) * (0.05 + s * 0.4), s < 0.15 ? 0.03 + (i % 3) * 0.03 : 0.0, 0.05 + sin(a) * (0.05 + s * 0.4)).scale.set(0.02, 0.01, 0.02)
      }
    }
    for (let i = 0; i < 12; i++) put(g, ball(1), 0xcfe5e8, r.around(0.55), 0, r.around(0.5)).scale.set(0.06 * (0.6 + 0.4 * sin((t + r()) * 2 * PI)), 0.008, 0.014)
    return finish(g, dir)
  },
}

// ---- brněnský drak ----

function dragon(team, anim, t) {
  const root = new THREE.Group()
  const [green, dark, belly] = [0x5d7434, 0x3d4f24, 0xc9b984]
  const o = { amount: 0.22, seg: 14, tint: (y) => (y < -0.05 ? belly : green) }
  const wave = (k) => (anim === 'walk' ? sin(t * 2 * PI - k) : anim === 'idle' ? sin(t * 2 * PI - k) * 0.25 : anim === 'fight' ? sin(t * 2 * PI - k) * 0.4 : 0)
  const lunge = anim === 'fight' ? (t < 0.32 ? -0.5 * smooth(t / 0.32) : t < 0.48 ? mix(-0.5, 1, Math.pow((t - 0.32) / 0.16, 1.4)) : 1 - smooth((t - 0.48) / 0.5)) : 0
  const mid = joint(root, 0, 0.27 + (anim === 'walk' ? sin(t * 4 * PI) * 0.012 : 0), lunge * 0.22)
  mid.rotation.y = wave(1.2) * 0.1
  loft(mid, [[0.0, -0.42, 0.13, 0.115], [0.01, -0.25, 0.2, 0.15], [0.015, 0.0, 0.225, 0.165], [0.01, 0.25, 0.195, 0.15], [0.0, 0.44, 0.13, 0.115]], green, o)
  const scute = (p, y, z, s, x) => { for (const k of [-1, 1]) put(p, cone(0.035 * s, 0.09 * s, 4), dark, k * x, y, z, -0.35, 0, -k * 0.25) }
  for (let i = 0; i < 8; i++) scute(mid, 0.12 + 0.055 * sin(((i + 0.7) / 8.4) * PI), -0.38 + i * 0.11, 1.15, 0.06)
  // ocas z článků
  let p = joint(mid, 0, 0, -0.4)
  for (let i = 0; i < 7; i++) {
    p.rotation.y = wave(2 + i * 0.55) * 0.2 + (anim === 'die' ? 0.1 : 0)
    p.rotation.x = i < 3 ? -0.075 : 0.02
    const [a, b] = [0.13 * Math.pow(0.77, i), 0.13 * Math.pow(0.77, i + 1)]
    loft(p, [[0, 0.03, a, a * 0.92], [0, -0.2, b, b * 0.95]], green, { ...o, tint: undefined })
    put(p, cone(0.03, 0.11 - i * 0.006, 4), dark, 0, a * 0.9 + 0.02, -0.06, -0.5, 0, 0)
    put(p, cone(0.026, 0.1 - i * 0.006, 4), dark, 0, a * 0.8 + 0.02, -0.16, -0.5, 0, 0)
    p = joint(p, 0, 0, -0.185)
  }
  // krk a hlava, tlama se otevírá
  const neck = joint(mid, 0, 0.02, 0.4)
  neck.rotation.set(-0.1 - lunge * 0.12, wave(0.4) * -0.16, 0)
  loft(neck, [[0, -0.04, 0.135, 0.12], [0.02, 0.1, 0.115, 0.105], [0.03, 0.2, 0.11, 0.1]], green, o)
  const head = joint(neck, 0, 0.03, 0.18)
  const open = anim === 'fight' ? (t < 0.32 ? smooth(t / 0.32) : t < 0.48 ? 1 - Math.pow((t - 0.32) / 0.16, 3) : 0.12 * (1 - t)) : anim === 'die' ? 0.35 : 0.1 + 0.05 * wave(0)
  const up = joint(head)
  up.rotation.x = -open * 0.5 + 0.02
  loft(up, [[0.03, -0.04, 0.11, 0.07], [0.045, 0.08, 0.105, 0.066], [0.02, 0.2, 0.066, 0.04], [0.01, 0.38, 0.055, 0.032], [0.015, 0.45, 0.062, 0.036], [0.01, 0.49, 0.03, 0.02]], green, { amount: 0.18 })
  const jaw = joint(head, 0, -0.02, 0)
  jaw.rotation.x = open * 0.55
  loft(jaw, [[-0.02, -0.04, 0.1, 0.045], [-0.02, 0.1, 0.085, 0.034], [-0.02, 0.3, 0.05, 0.022], [-0.02, 0.45, 0.036, 0.018]], belly, { amount: 0.1 })
  put(jaw, box(0.07, 0.012, 0.36), 0xa8402c, 0, 0.008, 0.2)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = 0.14 + i * 0.05
      put(up, cone(0.011, 0.045, 4), 0xfbf6e6, s * (0.078 - i * 0.004), -0.018, z, PI, 0, 0)
      put(jaw, cone(0.01, 0.04, 4), 0xfbf6e6, s * (0.068 - i * 0.005), 0.018, z + 0.02)
    }
    // uražené oči s přivřenými víčky
    put(up, ball(0.034), green, s * 0.058, 0.105, 0.07)
    put(up, ball(0.022), 0xffd23a, s * 0.07, 0.112, 0.088)
    put(up, box(0.006, 0.03, 0.014), 0x14110f, s * 0.078, 0.112, 0.106)
    put(up, box(0.055, 0.018, 0.05), dark, s * 0.066, 0.134, 0.082, 0.2, 0, s * -0.35)
    put(up, ball(0.016), dark, s * 0.03, 0.05, 0.45)
  }
  // šála v barvě hráče s cípem, čabraka přes hřbet
  put(neck, ring(0.13, 0.042), team, 0, 0.02, 0.07, 0.15, 0, 0)
  put(neck, box(0.09, 0.22, 0.03), team, 0.11, -0.07, 0.12, 0.35, 0.5, 0.25)
  put(neck, box(0.092, 0.03, 0.034), G.CREAM, 0.13, -0.15, 0.09, 0.35, 0.5, 0.25)
  for (const [w, c, d] of [[0.3, team, 0], [0.03, G.GOLD, 0.165], [0.03, G.GOLD, -0.165]]) loft(mid, [[0.03, d - w / 2, 0.232, 0.17], [0.03, d + w / 2, 0.232, 0.17]], c, { amount: 0.04, seg: 16 })
  // nohy do stran
  for (const [z, ph] of [[0.3, 0], [-0.28, 0.5]])
    for (const s of [-1, 1]) {
      const f = anim === 'walk' ? (t + ph + (s > 0 ? 0.5 : 0)) % 1 : 0.3
      const swing = f < 0.6 ? mix(0.42, -0.42, f / 0.6) : mix(-0.42, 0.42, smooth((f - 0.6) / 0.4))
      const lift = f < 0.6 ? 0 : sin(((f - 0.6) / 0.4) * PI)
      const hip = joint(root, s * 0.15, mid.position.y - 0.02, z + mid.position.z * (z > 0 ? 0.7 : 0.4))
      hip.rotation.set(0, -s * swing * 0.9, s * (-0.25 + lift * 0.35))
      const l = joint(hip)
      l.rotation.z = (s * PI) / 2
      put(l, limb(0.078, 0.052, 0.2), green)
      const k = joint(l, 0, -0.2, 0)
      k.rotation.z = -s * (PI / 2 - 0.3)
      put(k, ball(0.056), green)
      put(k, limb(0.052, 0.04, 0.17), green)
      const paw = joint(k, 0, -0.17, 0.02)
      put(paw, ball(0.055, 1.05, 0.55, 1.3), green)
      for (let i = -1; i < 2; i++) put(paw, coneZ(0.013, 0.05, 5), 0xf4ead0, i * 0.03, -0.01, 0.085)
    }
  if (anim === 'die') {
    // převalí se na záda, břicho nahoru
    const s = smooth(t)
    root.rotation.z = s * PI * 0.92
    root.position.set(s * 0.1, s * 0.46 + sin(s * PI) * 0.06, 0)
  }
  return root
}
const brnoDragon = {
  anims: { idle: { frames: 4, time: 3 }, walk: { frames: 8, time: cycle(0.72 * 1.12, 0.8) }, fight: { frames: 8, time: 1, hit: 0.48 }, die: { frames: 6, time: 1, once: true } },
  box: crop(150, 190, 120, 105),
  reach: 2,
  build: (team, anim, t, dir) => finish(dragon(team, anim, t), dir, 1.12),
}

/** Velryba vyplavená na břeh: tmavý hřbet, světlé vrásčité břicho, ploutve rozhozené po písku a ocas svěšený. */
const whale = {
  anims: { idle: { frames: 1, time: 1 } },
  box: crop(170, 170, 110, 90),
  reach: 2.4,
  faces: [2], // leží pořád stejně, viz WHALE.face
  build(_team, _anim, _t, dir) {
    const g = new THREE.Group()
    const [BACK, SIDE, BELLY, GROOVE] = [0x35506a, 0x456583, 0xd9dfdc, 0xa3b0b2]
    const body = joint(g, 0, 0, 0)
    body.rotation.z = 0.2 // převalená na bok, ať je vidět břicho
    const rings = [[0.16, -1.5, 0.02, 0.02], [0.18, -1.42, 0.09, 0.08], [0.23, -1.1, 0.15, 0.15], [0.32, -0.7, 0.27, 0.27], [0.4, -0.2, 0.41, 0.4], [0.42, 0.3, 0.47, 0.44], [0.41, 0.75, 0.45, 0.42], [0.37, 1.1, 0.36, 0.35], [0.32, 1.36, 0.21, 0.23], [0.3, 1.47, 0.03, 0.04]]
    const fine = []
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 4; k++) fine.push(rings[i].map((v, j) => mix(v, rings[i + 1][j], k / 4)))
    fine.push(rings.at(-1))
    loft(body, fine, SIDE, {
      amount: 0.05, seg: 34, tint: (y, z, x) => {
        const line = 0.4 - max(0, z - 0.7) * 0.12 // kde začíná světlé břicho
        if (z > -0.5 && y < line) return Math.round(Math.atan2(y - 0.42, abs(x)) * 16) % 2 ? BELLY : GROOVE
        return y > 0.62 ? BACK : SIDE
      },
    })
    // tlama, oko a dýchací otvor
    for (const s of [-1, 1]) {
      kit(body, 5, (k) => {
        const at = (u) => { const z = mix(1.44, 0.72, u); const w = z > 1.1 ? mix(0.36, 0.12, (z - 1.1) / 0.36) : mix(0.45, 0.36, (z - 0.75) / 0.35); return [s * w * 1.0, 0.35 + 0.1 * u * u, z] }
        for (let i = 0; i < 9; i++) k.beam(...at(i / 9), ...at((i + 1) / 9), 0.03, 0x1d2c3a, { vary: 0 })
      })
      put(body, ball(0.034), 0x0f151b, s * 0.436, 0.52, 0.66)
      put(body, ball(0.011), 0xf4f8fa, s * 0.462, 0.535, 0.672)
      // prsní ploutev
      const fin = joint(body, s * 0.42, 0.2, 0.42)
      fin.rotation.set(0.1, s * 0.5, s * -0.32)
      put(fin, ball(1, 0.36, 0.035, 0.13), SIDE, s * 0.28, 0, -0.06)
      put(fin, ball(1, 0.3, 0.02, 0.09), BELLY, s * 0.28, -0.022, -0.05)
      // půlka ocasu
      const fluke = joint(g, s * 0.02, 0.2, -1.42)
      fluke.rotation.set(-0.34, s * 0.62, s * 0.12)
      put(fluke, ball(1, 0.36, 0.035, 0.15), BACK, s * 0.27, 0, -0.03)
      put(fluke, ball(1, 0.14, 0.028, 0.09), BACK, s * 0.52, 0, -0.1, 0, s * 0.5, 0)
    }
    put(body, ball(0.05, 1, 0.4, 1.5), 0x1d2c3a, 0, 0.84, 0.62)
    put(body, ball(1, 0.03, 0.1, 0.16), BACK, 0, 0.71, -0.62, -0.35, 0, 0) // hřbetní ploutvička
    // chaluhy
    const r = rng(8)
    for (let i = 0; i < 9; i++) put(g, ball(1), r.pick([0x4f6b34, 0x3f5a2c]), (i % 2 ? 1 : -1) * r(0.5, 0.75), 0.01, r(-1, 1.2), 0, r(3), 0).scale.set(0.02, 0.015, r(0.08, 0.17))
    return finish(g, dir, 1.02)
  },
}

export const ANIMALS = {
  sheep: animal({ model: sheep, speed: 0.7, stride: 0.95, graze: [1.05, 0.35], r: 0.14, h: 0.3 }),
  deer: animal({ model: deer, speed: 1.4, stride: 2.2, gait: 'canter', graze: [1.75, 0.2], r: 0.1, h: 0.55 }),
  boar: animal({
    model: boar, speed: 1.1, stride: 1.4, r: 0.13, h: 0.4,
    bite(q, k) {
      q.root.position.z = k * 0.16
      q.neck.rotation.x = k < 0 ? -k * 0.4 : -k * 0.45
    },
  }),
  wolf: animal({
    model: wolf, speed: 1.3, stride: 1.75, gait: 'canter', time: 0.8, r: 0.09, h: 0.45,
    bite(q, k) {
      q.root.position.z = k * 0.22
      q.body.rotation.x = -k * 0.16
      q.neck.rotation.x = k * 0.25
      q.jaw.rotation.x = k < 0 ? -k * 0.7 : 0.35 * (1 - k)
    },
  }),
  turkey: animal({ model: turkey, speed: 0.7, stride: 0.5, gait: 'walk', graze: [1.6, 0.4], r: 0.09, h: 0.2 }),
  fish: shoal,
  whale,
  brnoDragon,
}
